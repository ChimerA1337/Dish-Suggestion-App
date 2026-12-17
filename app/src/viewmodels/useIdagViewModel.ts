import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { Suggestion } from '../models/types';

export function useIdagViewModel(now: Date = new Date()) {
  const { suggestions: suggestionService, shoppingList } = useServices();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const data = await suggestionService.getSuggestions();
    setSuggestions(data);
    setLoading(false);
    setRefreshing(false);
  }, [suggestionService]);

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

  return { suggestions, loading, refreshing, refresh, reload: load, addMissingToShoppingList, todayLabel };
}
