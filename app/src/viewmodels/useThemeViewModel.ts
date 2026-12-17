import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { ThemePreference } from '../models/types';

export function useThemeViewModel() {
  const { theme } = useServices();
  const [preference, setState] = useState<ThemePreference>('system');
  // A choice made while the stored one is still loading must win.
  const chosen = useRef(false);

  useEffect(() => {
    theme.getPreference().then((stored) => {
      if (!chosen.current) setState(stored);
    });
  }, [theme]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      chosen.current = true;
      setState(next);
      theme.setPreference(next);
    },
    [theme],
  );

  return { preference, setPreference };
}
