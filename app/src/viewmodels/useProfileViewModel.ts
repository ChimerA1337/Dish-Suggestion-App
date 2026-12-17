import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { Preference, TransportMode, User } from '../models/types';

export const TRANSPORT_MODES: TransportMode[] = ['gang', 'cykel', 'kollektivtrafik', 'bil'];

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
  const setTransportMode = useCallback(
    (t: TransportMode) => setUser((u) => (u ? { ...u, transportMode: t } : u)),
    [],
  );

  const save = useCallback(async () => {
    if (!user || !prefs) return;
    await profile.saveProfile({
      budgetPerMealSek: prefs.budgetPerMealSek,
      householdSize: user.householdSize,
      transportMode: user.transportMode,
    });
  }, [profile, user, prefs]);

  return { user, prefs, loading, setBudget, setHouseholdSize, setTransportMode, save };
}
