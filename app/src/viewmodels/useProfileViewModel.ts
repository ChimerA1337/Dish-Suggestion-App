import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { toggleChoice, toggleDiet } from '../models/preferences';
import { toggleTransportMode } from '../models/transport';
import { Preference, TransportMode, User } from '../models/types';
import type { ProfileUpdate } from '../services/types';

export type ProfileSaveResult = { ok: true } | { ok: false; title: TextKey; message: TextKey };

type ListKey = 'cuisines' | 'dislikes' | 'allergies' | 'dietary';

const saved: ProfileSaveResult = { ok: true };
const notSaved = (message: TextKey): ProfileSaveResult => ({ ok: false, title: 'notSavedTitle', message });

/** Every change is stored at once; there is no save button. */
export function useProfileViewModel() {
  const { profile } = useServices();
  const [user, setUser] = useState<User | null>(null);
  const [values, setValues] = useState<ProfileUpdate | null>(null);
  // What the user has chosen, and what is known to be stored. Taps build on `chosen`,
  // not on rendered state, so that quick ones cannot overwrite each other.
  const chosen = useRef<ProfileUpdate | null>(null);
  const stored = useRef<ProfileUpdate | null>(null);
  const pending = useRef<Partial<Record<keyof ProfileUpdate, number>>>({});
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    profile.getProfile().then(({ user: u, preferences }) => {
      const all = { ...preferences, householdSize: u.householdSize, transportModes: u.transportModes };
      chosen.current = all;
      stored.current = all;
      setUser(u);
      setValues(all);
    });
  }, [profile]);

  const set = useCallback(
    <K extends keyof ProfileUpdate>(key: K, value: ProfileUpdate[K]): Promise<ProfileSaveResult> => {
      chosen.current = { ...chosen.current!, [key]: value };
      setValues((v) => ({ ...v!, [key]: value }));
      pending.current[key] = (pending.current[key] ?? 0) + 1;

      const result = queue.current.then(async () => {
        let outcome = saved;
        try {
          await profile.saveProfile({ [key]: value });
          stored.current = { ...stored.current!, [key]: value };
        } catch {
          outcome = notSaved('saveFailed');
        }
        // Once nothing more is waiting, show what is stored: the old value after a failure.
        if (--pending.current[key]! === 0) {
          const kept = stored.current![key];
          chosen.current = { ...chosen.current!, [key]: kept };
          setValues((v) => ({ ...v!, [key]: kept }));
        }
        return outcome;
      });
      queue.current = result.then(() => {});
      return result;
    },
    [profile],
  );

  const toggle = (key: ListKey, value: string): Promise<ProfileSaveResult> => {
    const list = chosen.current![key];
    const next = (key === 'dietary' ? toggleDiet : toggleChoice)(list, value);
    if (key === 'cuisines' && list.length > 0 && next.length === 0) {
      return Promise.resolve(notSaved('chooseCuisine'));
    }
    return set(key, next);
  };

  const toggleTransport = (mode: TransportMode): Promise<ProfileSaveResult> => {
    const next = toggleTransportMode(chosen.current!.transportModes, mode);
    if (next.length === 0) return Promise.resolve(notSaved('chooseTransport'));
    return set('transportModes', next);
  };

  return {
    user: user && values && { ...user, householdSize: values.householdSize, transportModes: values.transportModes },
    prefs: values,
    loading: !values,
    toggleCuisine: (v: string) => toggle('cuisines', v),
    toggleDislike: (v: string) => toggle('dislikes', v),
    toggleAllergy: (v: string) => toggle('allergies', v),
    toggleDietary: (v: string) => toggle('dietary', v),
    toggleTransport,
    // While dragging only the shown value changes; releasing stores it.
    previewBudget: (v: number) => setValues((p) => p && { ...p, budgetPerMealSek: v }),
    saveBudget: (v: number) => set('budgetPerMealSek', v),
    previewHouseholdSize: (v: number) => setValues((p) => p && { ...p, householdSize: v }),
    saveHouseholdSize: (v: number) => set('householdSize', v),
  };
}
