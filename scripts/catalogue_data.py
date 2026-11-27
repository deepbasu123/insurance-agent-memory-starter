"""Synthetic comparison catalogue for the Insurance Memory agent memory demo.

Every provider, product and price here is fictional. One row is generated per
product and excess tier, so the search tool can match an exact excess.
"""
from __future__ import annotations

EXCESS_TIERS = {500: 1.08, 750: 1.00, 1000: 0.94, 1500: 0.88}

# id, provider, product, cover_type, base monthly premium at $750 excess, states,
# roadside, hire_car, agreed_value, choice_of_repairer, ev_cover, new_for_old_years, rating, summary
CAR = [
    ("CAR-KNG-CP", "Kanga Cover", "Comprehensive Plus", "Comprehensive", 104.50, "QLD,NSW,VIC",
     True, True, True, True, False, 2, 4.5,
     "Roadside assistance and a hire car after an accident are included. Agreed value and your choice of repairer."),
    ("CAR-RDB-DC", "Redback", "Drive Complete", "Comprehensive", 98.20, "QLD,NSW,VIC,SA",
     True, False, True, False, False, 2, 4.2,
     "Roadside assistance included and agreed value. Repairs go through the Redback repair network."),
    ("CAR-WTL-CE", "Wattle", "Comprehensive Essentials", "Comprehensive", 91.80, "QLD,NSW",
     True, False, False, False, False, 1, 4.0,
     "A lean comprehensive policy with roadside assistance. Market value cover, no hire car."),
    ("CAR-CST-CG", "Coastline", "Comprehensive Gold", "Comprehensive", 118.40, "QLD,NSW,VIC",
     True, True, True, True, True, 3, 4.7,
     "Top-tier cover: roadside, hire car, agreed value, choice of repairer and EV battery cover."),
    ("CAR-TDW-MC", "Tidewater Mutual", "Motor Comprehensive", "Comprehensive", 89.90, "QLD,NSW,VIC,TAS",
     False, False, True, True, False, 2, 4.3,
     "Member-owned insurer with agreed value and choice of repairer. Roadside assistance is not included."),
    ("CAR-BMR-CS", "Boomerang Insure", "Comprehensive Saver", "Comprehensive", 94.10, "QLD,VIC",
     True, False, False, False, False, 1, 3.9,
     "Budget comprehensive cover with roadside assistance. Market value only."),
    ("CAR-KKB-CC", "Kookaburra", "Comprehensive Care", "Comprehensive", 107.30, "QLD,NSW,VIC,WA",
     True, True, True, True, False, 2, 4.4,
     "Roadside assistance, hire car, agreed value and choice of repairer in one policy."),
    ("CAR-GDI-OC", "Great Dividing Insure", "Outback Comprehensive", "Comprehensive", 112.60, "QLD,NSW,NT",
     True, True, True, False, False, 2, 4.1,
     "Built for long regional drives: extended roadside towing and a hire car after an accident."),
    ("CAR-RNR-CM", "Reef & Range", "Comprehensive", "Comprehensive", 101.75, "QLD",
     False, True, True, True, True, 2, 4.2,
     "Queensland-only insurer. Hire car, agreed value and EV battery cover. No roadside assistance."),
    ("CAR-SBP-CB", "Sunburnt Plains", "Comprehensive Basic", "Comprehensive", 86.40, "QLD,NSW,SA,WA",
     False, False, False, False, False, 1, 3.7,
     "The lowest-priced comprehensive option. Market value cover with no extras."),
    ("CAR-CST-EV", "Coastline", "EV Comprehensive", "Comprehensive", 124.90, "QLD,NSW,VIC",
     True, True, True, True, True, 3, 4.6,
     "Designed for electric vehicles: battery, charging cable and wall charger cover, plus roadside and hire car."),
    ("CAR-KNG-EV", "Kanga Cover", "Electric Drive Cover", "Comprehensive", 116.20, "QLD,NSW,VIC",
     True, False, True, True, True, 2, 4.4,
     "EV battery and charging cable cover with roadside assistance and agreed value."),
    ("CAR-RDB-TP", "Redback", "Third Party Property", "Third Party Property", 31.40, "QLD,NSW,VIC,SA",
     False, False, False, False, False, 0, 4.0,
     "Covers damage you cause to other people's property. Your own car is not covered."),
    ("CAR-WTL-TF", "Wattle", "Third Party Fire & Theft", "Third Party Fire and Theft", 44.80, "QLD,NSW",
     False, False, False, False, False, 0, 3.9,
     "Third party property cover plus fire and theft cover for your own car."),
    ("CAR-SBP-TP", "Sunburnt Plains", "Third Party Property", "Third Party Property", 27.90, "QLD,NSW,SA,WA",
     False, False, False, False, False, 0, 3.6,
     "The lowest-priced way to cover damage to other people's property."),
    ("CAR-TDW-TF", "Tidewater Mutual", "Third Party Fire & Theft", "Third Party Fire and Theft", 47.20, "QLD,NSW,VIC,TAS",
     False, False, False, True, False, 0, 4.1,
     "Member-owned third party, fire and theft cover with your choice of repairer."),
]

# id, provider, product, cover_type, base monthly premium at $750 excess, states,
# flood_cover, accidental_damage, portable_contents, new_for_old_years, rating, summary
HOME = [
    ("HOM-CST-HC", "Coastline", "Home & Contents Complete", "Home and Contents", 142.00, "QLD,NSW,VIC",
     True, True, True, 99, 4.6,
     "Flood, storm and accidental damage cover, with portable contents covered away from home."),
    ("HOM-WTL-HE", "Wattle", "Home & Contents Essentials", "Home and Contents", 118.50, "QLD,NSW",
     True, False, False, 99, 4.0,
     "Flood and storm cover at a lower price. Accidental damage is not included."),
    ("HOM-KNG-HS", "Kanga Cover", "Home Shield", "Home and Contents", 126.90, "QLD,NSW,VIC",
     True, True, False, 99, 4.4,
     "Flood, storm and accidental damage cover. Portable contents are an optional extra."),
    ("HOM-RDB-HB", "Redback", "Home & Contents Basic", "Home and Contents", 104.20, "QLD,NSW,VIC,SA",
     False, False, False, 99, 3.9,
     "Storm, fire and theft cover. Flood is excluded, so check your flood risk first."),
    ("HOM-TDW-HM", "Tidewater Mutual", "Home Mutual Cover", "Home and Contents", 131.40, "QLD,NSW,VIC,TAS",
     True, False, True, 99, 4.5,
     "Member-owned cover with flood included and portable contents covered anywhere in Australia."),
    ("HOM-RNR-CH", "Reef & Range", "Coastal Home", "Home and Contents", 149.80, "QLD",
     True, True, True, 99, 4.3,
     "Queensland specialist: flood, storm surge and cyclone cover with accidental damage."),
    ("HOM-BMR-HS", "Boomerang Insure", "Home Saver", "Home and Contents", 98.70, "QLD,VIC",
     False, False, False, 99, 3.8,
     "The lowest-priced home and contents option. Flood is excluded."),
    ("HOM-KKB-CO", "Kookaburra", "Contents Only", "Contents Only", 48.60, "QLD,NSW,VIC,WA",
     True, True, True, 99, 4.2,
     "Contents cover for renters and apartment owners, with flood and accidental damage included."),
    ("HOM-GDI-HO", "Great Dividing Insure", "Home Only", "Home Only", 88.30, "QLD,NSW,NT",
     True, False, False, 99, 4.0,
     "Building-only cover with flood included. Contents are not covered."),
    ("HOM-SBP-CO", "Sunburnt Plains", "Contents Basic", "Contents Only", 36.90, "QLD,NSW,SA,WA",
     False, False, False, 99, 3.6,
     "Basic contents cover for fire, storm and theft. Flood is excluded."),
]


def build_rows() -> list[dict]:
    rows: list[dict] = []
    for (pid, provider, name, cover, base, states, roadside, hire, agreed, repairer, ev, nfo, rating, summary) in CAR:
        for excess, factor in EXCESS_TIERS.items():
            rows.append({
                "product_id": f"{pid}-{excess}", "vertical": "car", "provider": provider,
                "product_name": name, "cover_type": cover, "states": states, "excess": excess,
                "monthly_premium": round(base * factor, 2),
                "roadside": roadside, "hire_car": hire, "agreed_value": agreed,
                "choice_of_repairer": repairer, "ev_cover": ev,
                "flood_cover": False, "accidental_damage": False, "portable_contents": False,
                "new_for_old_years": nfo, "rating": rating, "summary": summary,
            })
    for (pid, provider, name, cover, base, states, flood, accidental, portable, nfo, rating, summary) in HOME:
        for excess, factor in EXCESS_TIERS.items():
            rows.append({
                "product_id": f"{pid}-{excess}", "vertical": "home", "provider": provider,
                "product_name": name, "cover_type": cover, "states": states, "excess": excess,
                "monthly_premium": round(base * factor, 2),
                "roadside": False, "hire_car": False, "agreed_value": False,
                "choice_of_repairer": False, "ev_cover": False,
                "flood_cover": flood, "accidental_damage": accidental, "portable_contents": portable,
                "new_for_old_years": nfo, "rating": rating, "summary": summary,
            })
    return rows


COLUMNS = [
    ("product_id", "STRING", "Product and excess tier identifier"),
    ("vertical", "STRING", "Comparison vertical: car or home"),
    ("provider", "STRING", "Fictional insurer name"),
    ("product_name", "STRING", "Fictional product name"),
    ("cover_type", "STRING", "Level of cover"),
    ("states", "STRING", "Comma-separated Australian states where the product is sold"),
    ("excess", "INT", "Basic excess in AUD"),
    ("monthly_premium", "DOUBLE", "Illustrative monthly premium in AUD for this excess tier"),
    ("roadside", "BOOLEAN", "Roadside assistance included (car)"),
    ("hire_car", "BOOLEAN", "Hire car after an accident included (car)"),
    ("agreed_value", "BOOLEAN", "Agreed value cover available (car)"),
    ("choice_of_repairer", "BOOLEAN", "Choice of repairer included (car)"),
    ("ev_cover", "BOOLEAN", "EV battery and charging equipment cover (car)"),
    ("flood_cover", "BOOLEAN", "Flood cover included (home)"),
    ("accidental_damage", "BOOLEAN", "Accidental damage cover included (home)"),
    ("portable_contents", "BOOLEAN", "Portable contents covered away from home (home)"),
    ("new_for_old_years", "INT", "Years of new-for-old replacement"),
    ("rating", "DOUBLE", "Illustrative customer rating out of 5"),
    ("summary", "STRING", "Plain-language product summary"),
]

if __name__ == "__main__":
    import json
    import pathlib

    out = pathlib.Path(__file__).resolve().parents[1] / "app" / "data" / "products.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    rows = build_rows()
    out.write_text(json.dumps(rows, indent=1))
    print(f"wrote {len(rows)} rows to {out}")
