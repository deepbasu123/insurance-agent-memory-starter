import { ExternalLink } from 'lucide-react';
import type { ArchResource } from '../../types';
import styles from './architecture.module.css';

const GROUP_ORDER = ['Experience', 'Reasoning', 'Memory', 'Data', 'Quality'];

function groupRank(group: string): number {
  const index = GROUP_ORDER.indexOf(group);
  return index === -1 ? GROUP_ORDER.length : index;
}

interface DeployedListProps {
  resources: ArchResource[];
  workspaceHost: string;
}

/** Every deployed resource, grouped, with a link to its page in the workspace. */
export function DeployedList({ resources, workspaceHost }: DeployedListProps) {
  const host = workspaceHost && !/^https?:\/\//.test(workspaceHost) ? `https://${workspaceHost}` : workspaceHost;

  const grouped = new Map<string, ArchResource[]>();
  for (const resource of resources) {
    grouped.set(resource.group, [...(grouped.get(resource.group) ?? []), resource]);
  }
  const groups = [...grouped.entries()].sort(([a], [b]) => groupRank(a) - groupRank(b));

  return (
    <div className={styles.deployed}>
      {host ? (
        <p className={styles.host}>
          Workspace{' '}
          <a href={host} target="_blank" rel="noopener noreferrer">
            {host}
          </a>
        </p>
      ) : null}
      {groups.map(([group, items]) => (
        <div key={group} className={styles.group}>
          <h3 className={styles.groupTitle}>{group}</h3>
          <ul className={styles.resourceList}>
            {items.map((resource) => (
              <li key={resource.id} className={styles.resource}>
                <p className={styles.resourceKind}>{resource.kind}</p>
                <p className={styles.resourceName}>{resource.name}</p>
                <p className={styles.resourceWhat}>{resource.what}</p>
                {resource.facts.length > 0 ? (
                  <ul className={styles.facts}>
                    {resource.facts.map((fact, index) => (
                      <li key={index}>{fact}</li>
                    ))}
                  </ul>
                ) : null}
                {resource.api ? <p className={styles.api}>{resource.api}</p> : null}
                {resource.url ? (
                  <a
                    className={`btn btn-secondary btn-sm ${styles.sourceLink}`}
                    href={resource.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {resource.link_label}
                    <ExternalLink size={14} aria-hidden="true" />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
