import { useApp } from '../../app/AppContext';
import { Sheet } from '../ui/Sheet';
import { SqlPanel } from './SqlPanel';

/** The "Behind the scenes" sheet. Opened from any page with openSql(queryId). */
export function SqlSheet() {
  const { sqlSheet, closeSql, sqlQueries, persona, personas } = useApp();
  const shopper = personas.find((item) => item.id === persona);
  return (
    <Sheet open={sqlSheet !== null} onClose={closeSql} side="bottom" title="Behind the scenes" theme="dbx-dark">
      {sqlSheet ? (
        <SqlPanel
          key={`${persona}-${sqlSheet.queryId ?? 'default'}`}
          queries={sqlQueries}
          persona={persona}
          personaLabel={shopper?.name ?? persona}
          initialQueryId={sqlSheet.queryId}
          variant="sheet"
        />
      ) : null}
    </Sheet>
  );
}
