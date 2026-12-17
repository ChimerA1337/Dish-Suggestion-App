import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';

export function useAppViewModel() {
  const { profile } = useServices();
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    profile.isOnboarded().then((done) => {
      setOnboarded(done);
      setReady(true);
    });
  }, [profile]);

  const markOnboarded = useCallback(() => setOnboarded(true), []);

  return { ready, onboarded, markOnboarded };
}
