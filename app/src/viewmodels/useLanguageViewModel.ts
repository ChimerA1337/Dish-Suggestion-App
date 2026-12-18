import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { LanguagePreference } from '../models/types';

export function useLanguageViewModel() {
  const { language } = useServices();
  const [preference, setState] = useState<LanguagePreference>('system');
  // A choice made while the stored one is still loading must win.
  const chosen = useRef(false);

  useEffect(() => {
    language.getPreference().then((stored) => {
      if (!chosen.current) setState(stored);
    });
  }, [language]);

  const setPreference = useCallback(
    (next: LanguagePreference) => {
      chosen.current = true;
      setState(next);
      language.setPreference(next);
    },
    [language],
  );

  return { preference, setPreference };
}
