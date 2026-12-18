import { useCallback, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { toggleChoice, toggleDiet } from '../models/preferences';
import { toggleTransportMode } from '../models/transport';
import { Preference, TransportMode } from '../models/types';

export const BUDGETS = [30, 50, 75, 100, 150];

/** One question per step; the texts are `t.questions`. */
export const STEP_COUNT = 7;

export type FinishResult = { ok: true } | { ok: false; message: TextKey };

export function useOnboardingViewModel(onDone: () => void) {
  const { profile } = useServices();
  const [step, setStep] = useState(0);
  const [cuisines, setCuisines] = useState<string[]>(['Svenskt']);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [dietary, setDietary] = useState<string[]>([]);
  const [budget, setBudget] = useState(75);
  const [householdSize, setHouseholdSizeState] = useState(2);
  const [transportModes, setTransportModes] = useState<TransportMode[]>(['kollektivtrafik']);
  const [saving, setSaving] = useState(false);

  const isLastStep = step === STEP_COUNT - 1;
  const canNext = step < STEP_COUNT - 1 && (step !== 0 || cuisines.length > 0);

  const next = useCallback(() => setStep((s) => Math.min(STEP_COUNT - 1, s + 1)), []);
  const back = useCallback(() => setStep((s) => Math.max(0, s - 1)), []);

  const setHouseholdSize = useCallback((n: number) => setHouseholdSizeState(Math.min(8, Math.max(1, n))), []);

  const finish = useCallback(async (): Promise<FinishResult> => {
    if (cuisines.length === 0) return { ok: false, message: 'chooseCuisine' };
    if (transportModes.length === 0) return { ok: false, message: 'chooseTransport' };
    setSaving(true);
    const preferences: Preference = { cuisines, dislikes, allergies, dietary, budgetPerMealSek: budget };
    await profile.completeOnboarding({ preferences, householdSize, transportModes });
    setSaving(false);
    onDone();
    return { ok: true };
  }, [profile, cuisines, dislikes, allergies, dietary, budget, householdSize, transportModes, onDone]);

  return {
    step,
    isLastStep,
    canNext,
    next,
    back,
    cuisines,
    toggleCuisine: (v: string) => setCuisines((l) => toggleChoice(l, v)),
    dislikes,
    toggleDislike: (v: string) => setDislikes((l) => toggleChoice(l, v)),
    allergies,
    toggleAllergy: (v: string) => setAllergies((l) => toggleChoice(l, v)),
    dietary,
    toggleDietary: (v: string) => setDietary((l) => toggleDiet(l, v)),
    budget,
    setBudget,
    householdSize,
    setHouseholdSize,
    transportModes,
    toggleTransport: (m: TransportMode) => setTransportModes((l) => toggleTransportMode(l, m)),
    saving,
    finish,
  };
}
