'use client';

import * as React from 'react';
import { messageOf, useFeedback } from './parts';
import { useSession } from './session';

interface LoadState<T> {
  path: string | null;
  data: T | null;
  error: string | null;
}

/** Loads `path` and keeps the last good data on screen while reloading. Null = do not load yet. */
export function useLoad<T>(path: string | null) {
  const { api } = useSession();
  const [state, setState] = React.useState<LoadState<T>>({ path, data: null, error: null });
  const latest = React.useRef(0);

  const reload = React.useCallback(async () => {
    if (!path) return;
    const turn = ++latest.current;
    try {
      const data = await api.get<T>(path);
      if (turn === latest.current) setState({ path, data, error: null });
    } catch (error) {
      if (turn !== latest.current) return;
      setState((old) => ({
        path,
        data: old.path === path ? old.data : null,
        error: messageOf(error),
      }));
    }
  }, [api, path]);

  React.useEffect(() => {
    void reload();
    return () => {
      latest.current += 1; // a slow answer for the previous page must not land on this one
    };
  }, [reload]);

  return { data: state.data, error: state.error, reload };
}

/** Runs a button's work and reports how it went. Resolves to true if it worked. */
export function useAction() {
  const { toast } = useFeedback();
  const [busy, setBusy] = React.useState(false);
  const run = React.useCallback(
    async (action: () => Promise<unknown>, done?: string): Promise<boolean> => {
      setBusy(true);
      try {
        await action();
        if (done) toast(done);
        return true;
      } catch (error) {
        toast(messageOf(error), 'bad');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, busy };
}
