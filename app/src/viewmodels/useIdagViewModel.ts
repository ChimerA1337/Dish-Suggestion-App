import { useCallback, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { NO_DIET } from '../models/preferences';
import { Suggestion } from '../models/types';
import { useCheckedLoad } from './useCheckedLoad';

export function useIdagViewModel(today: Date = new Date()) {
  const { suggestions: suggestionService, shoppingList, profile } = useServices();
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [suggestions, { preferences }] = await Promise.all([
      suggestionService.getSuggestions(),
      profile.getProfile(),
    ]);
    const restrictions = [
      ...new Set([...preferences.allergies, ...preferences.dietary.filter((d) => d !== NO_DIET)]),
    ];
    return { suggestions, restrictions };
  }, [suggestionService, profile]);
  const { data, checkFailed, loading, reload } = useCheckedLoad(load);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  const addMissingToShoppingList = useCallback(
    async (suggestion: Suggestion) => {
      await shoppingList.addMissingFromSuggestion(suggestion);
    },
    [shoppingList],
  );

    return {
    suggestions: data?.suggestions ?? [],
    restrictions: data?.restrictions ?? [],
    loading,
    checkFailed,
    refreshing,
    refresh,
    reload,
    addMissingToShoppingList,
    today,
  };
}
