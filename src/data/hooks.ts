import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useData } from './DataProvider';
import type { LocalStore } from './local';
import type { TableName } from './tables';

/**
 * Lit la base locale et relit automatiquement quand une des tables change
 * (modification locale, synchro ou temps réel).
 */
export function useLiveQuery<T>(tables: TableName[], query: (store: LocalStore) => Promise<T>, deps: unknown[], initial: T): T {
  const { store } = useData();
  const [value, setValue] = useState<T>(initial);
  const queryRef = useRef(query);
  useLayoutEffect(() => {
    queryRef.current = query;
  });
  const key = tables.join(',');

  useEffect(() => {
    let alive = true;
    let version = 0;
    const run = () => {
      const mine = ++version;
      queryRef
        .current(store)
        .then((v) => {
          if (alive && mine === version) setValue(v);
        })
        .catch(() => {});
    };
    run();
    const watched = new Set(key.split(',') as TableName[]);
    const unsub = store.subscribe((changed) => {
      for (const t of changed) if (watched.has(t)) return run();
    });
    return () => {
      alive = false;
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key, ...deps]);

  return value;
}
