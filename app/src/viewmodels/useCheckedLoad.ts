import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';

/**
 * Loads something that is judged against the allergies and diets. `data` is null until it
 * has been checked against the stored preferences: while loading, while a change to them is
 * being saved, and when the check fails.
 */
export function useCheckedLoad<T>(load: () => Promise<T>) {
  const { profile } = useServices();
  const [data, setData] = useState<T | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    setCheckFailed(false);
    // What is shown was checked against preferences that are about to change.
    if (profile.isSaving()) return setData(null);
    try {
      const next = await load();
      if (request === latest.current) setData(() => next);
    } catch {
      if (request !== latest.current) return;
      setData(null);
      setCheckFailed(true);
    }
  }, [load, profile]);

  useEffect(() => {
    reload();
    return profile.subscribe(reload);
  }, [reload, profile]);

  return { data, checkFailed, loading: !data && !checkFailed, reload };
}
