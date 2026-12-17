import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { Suggestion } from '../models/types';
import { NO_DIET } from './useOnboardingViewModel';

export function useIdagViewModel(now: Date = new Date()) {
  const { suggestions: suggestionService, shoppingList, profile } = useServices();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [restrictions, setRestrictions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [data, { preferences }] = await Promise.all([
      suggestionService.getSuggestions(),
      profile.getProfile(),
    ]);
    setRestrictions([
      ...new Set([...preferences.allergies, ...preferences.dietary.filter((d) => d !== NO_DIET)]),
    ]);
    setSuggestions(data);
    setLoading(false);
    setRefreshing(false);
  }, [suggestionService, profile]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  const addMissingToShoppingList = useCallback(
    async (suggestion: Suggestion) => {
      await shoppingList.addMissingFromSuggestion(suggestion);
    },
    [shoppingList],
  );

  const todayLabel = new Intl.DateTimeFormat('sv-SE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);

  return { suggestions, restrictions, loading, refreshing, refresh, reload: load, addMissingToShoppingList, todayLabel };
}
