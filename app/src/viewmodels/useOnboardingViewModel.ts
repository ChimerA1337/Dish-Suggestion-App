import { useCallback, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { toggleTransportMode } from '../models/transport';
import { Preference, TransportMode } from '../models/types';

export const CUISINES = ['Svenskt', 'Italienskt', 'Asiatiskt', 'Mexikanskt', 'Indiskt', 'Mellanöstern'];
export const DISLIKES = ['Koriander', 'Chili', 'Fisk', 'Svamp', 'Lök', 'Paprika'];
export const ALLERGIES = ['Gluten', 'Laktos', 'Nötter', 'Ägg', 'Skaldjur'];
export const NO_DIET = 'Inget särskilt';
export const DIETARY = ['Vegetariskt', 'Veganskt', 'Glutenfritt', 'Laktosfritt', NO_DIET];
export const BUDGETS = [30, 50, 75, 100, 150];

export const ONBOARDING_QUESTIONS = [
  'Vilka kök gillar du? (välj flera)',
  'Vad ogillar du? (valfritt)',
  'Har du några allergier?',
  'Har du någon kosthållning?',
  'Vad får en middag kosta per person?',
  'Hur många är ni i hushållet?',
  'Hur tar du dig till butiken? (välj flera)',
] as const;

export const NO_TRANSPORT_MESSAGE = 'Välj minst ett färdsätt';

export const STEP_COUNT = ONBOARDING_QUESTIONS.length;

const toggleIn = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export type FinishResult = { ok: true } | { ok: false; message: string };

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
    if (cuisines.length === 0) return { ok: false, message: 'Välj minst ett kök' };
    if (transportModes.length === 0) return { ok: false, message: NO_TRANSPORT_MESSAGE };
    setSaving(true);
    const preferences: Preference = { cuisines, dislikes, allergies, dietary, budgetPerMealSek: budget };
    await profile.completeOnboarding({ preferences, householdSize, transportModes });
    setSaving(false);
    onDone();
    return { ok: true };
  }, [profile, cuisines, dislikes, allergies, dietary, budget, householdSize, transportModes, onDone]);

  return {
    step,
    question: ONBOARDING_QUESTIONS[step],
    isLastStep,
    canNext,
    next,
    back,
    cuisines,
    toggleCuisine: (v: string) => setCuisines((l) => toggleIn(l, v)),
    dislikes,
    toggleDislike: (v: string) => setDislikes((l) => toggleIn(l, v)),
    allergies,
    toggleAllergy: (v: string) => setAllergies((l) => toggleIn(l, v)),
    dietary,
    toggleDietary: (v: string) => setDietary((l) => toggleIn(l, v)),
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
