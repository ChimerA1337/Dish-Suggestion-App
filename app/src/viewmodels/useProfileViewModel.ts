import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { toggleChoice, toggleDiet } from '../models/preferences';
import { toggleTransportMode } from '../models/transport';
import { Preference, TransportMode, User } from '../models/types';

export interface ProfileSaveResult {
  ok: boolean;
  title: TextKey;
  message: TextKey;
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

  const edit = useCallback(
    (key: 'cuisines' | 'dislikes' | 'allergies' | 'dietary', value: string) =>
      setPrefs((p) => (p ? { ...p, [key]: (key === 'dietary' ? toggleDiet : toggleChoice)(p[key], value) } : p)),
    [],
  );

  const save = useCallback(async (): Promise<ProfileSaveResult> => {
    if (!user || !prefs) return { ok: false, title: 'notSavedTitle', message: 'stillLoading' };
    if (prefs.cuisines.length === 0) return { ok: false, title: 'notSavedTitle', message: 'chooseCuisine' };
    if (user.transportModes.length === 0) {
      return { ok: false, title: 'notSavedTitle', message: 'chooseTransport' };
    }
    await profile.saveProfile({
      ...prefs,
      householdSize: user.householdSize,
      transportModes: user.transportModes,
    });
    return { ok: true, title: 'savedTitle', message: 'saved' };
  }, [profile, user, prefs]);

  return {
    user,
    prefs,
    loading,
    toggleCuisine: (v: string) => edit('cuisines', v),
    toggleDislike: (v: string) => edit('dislikes', v),
    toggleAllergy: (v: string) => edit('allergies', v),
    toggleDietary: (v: string) => edit('dietary', v),
    setBudget,
    setHouseholdSize,
    toggleTransport,
    save,
  };
}
