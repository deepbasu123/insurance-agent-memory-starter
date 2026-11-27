"""Offline safety checks for the deployer's public interface."""
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("starter_setup", ROOT / "scripts/setup.py")
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)

BASE = ["--profile", "test", "--catalog", "demo_catalog", "--schema", "demo_schema",
        "--warehouse-id", "example_warehouse", "--chat-model", "models.demo.chat",
        "--dreamer-model", "models.demo.dreamer"]


class SetupTests(unittest.TestCase):
    def test_default_is_offline_and_does_not_check_workspace(self):
        with patch.object(setup, "check", side_effect=AssertionError("network access")), \
             patch.object(setup, "apply", side_effect=AssertionError("mutation")), \
             contextlib.redirect_stdout(io.StringIO()) as output:
            setup.main(BASE)
        self.assertIn("Offline plan only", output.getvalue())

    def test_check_never_calls_apply(self):
        with patch.object(setup, "check", return_value=(None, None, None)), \
             patch.object(setup, "apply", side_effect=AssertionError("mutation")), \
             contextlib.redirect_stdout(io.StringIO()):
            setup.main(BASE + ["--check"])

    def test_explicit_apply_passes_preflight_result(self):
        with patch.object(setup, "check", return_value=("workspace", "app", "table")), \
             patch.object(setup, "apply") as apply, contextlib.redirect_stdout(io.StringIO()):
            setup.main(BASE + ["--apply"])
        self.assertEqual(apply.call_args.args[1:], ("workspace", "app", "table"))

    def test_sql_identifier_injection_rejected(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            setup.arguments(BASE + ["--schema", "demo;DROP TABLE products"])

    def test_workspace_traversal_rejected(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            setup.arguments(BASE + ["--workspace-dir", "/Workspace/Shared/../other"])

    def test_eval_requires_experiment(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            setup.arguments(BASE + ["--enable-evaluation"])

    def test_manifest_contains_configured_models_and_no_local_profile(self):
        args = setup.arguments(BASE + ["--extra-chat-model", "models.demo.small"])
        text = setup.manifest(args)
        self.assertIn("models.demo.small", text)
        self.assertIn("DEMO_MEMORY_STORE", text)
        self.assertIn('value: "au"', text)
        self.assertIn('value: "0"', text)
        self.assertNotIn("DATABRICKS_CONFIG_PROFILE", text)

    def test_model_services_need_fully_qualified_names(self):
        with self.assertRaises(Exception):
            setup.model_name("a-serving-endpoint")

    def test_synthetic_catalogue_is_consistent(self):
        rows = setup.build_rows()
        bundled = json.loads((ROOT / "app/data/products.json").read_text())
        self.assertEqual(rows, bundled)
        self.assertGreater(len(rows), 0)


if __name__ == "__main__":
    unittest.main()
