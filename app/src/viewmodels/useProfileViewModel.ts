import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { toggleTransportMode } from '../models/transport';
import { Preference, TransportMode, User } from '../models/types';
import { NO_TRANSPORT_MESSAGE } from './useOnboardingViewModel';

export interface ProfileSaveResult {
  ok: boolean;
  title: string;
  message: string;
}

export function useProfileViewModel() {
  const { profile } = useServices();
  const [user, setUser] = useState<User | null>(null);
  const [prefs, setPrefs] = useState<Preference | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    profile.getProfile().then(({ user: u, preferences: p }) => {
      setUser(u);
      setPrefs(p);
      setLoading(false);
    });
  }, [profile]);

  const setBudget = useCallback((v: number) => setPrefs((p) => (p ? { ...p, budgetPerMealSek: v } : p)), []);
  const setHouseholdSize = useCallback((v: number) => setUser((u) => (u ? { ...u, householdSize: v } : u)), []);
  const toggleTransport = useCallback(
    (t: TransportMode) => setUser((u) => (u ? { ...u, transportModes: toggleTransportMode(u.transportModes, t) } : u)),
    [],
  );

  const save = useCallback(async (): Promise<ProfileSaveResult> => {
    if (!user || !prefs) return { ok: false, title: 'Inte sparat', message: 'Profilen laddas fortfarande.' };
    if (user.transportModes.length === 0) {
      return { ok: false, title: 'Inte sparat', message: NO_TRANSPORT_MESSAGE };
    }
    await profile.saveProfile({
      budgetPerMealSek: prefs.budgetPerMealSek,
      householdSize: user.householdSize,
      transportModes: user.transportModes,
    });
    return { ok: true, title: 'Sparat', message: 'Dina inställningar har sparats.' };
  }, [profile, user, prefs]);

  return { user, prefs, loading, setBudget, setHouseholdSize, toggleTransport, save };
}
