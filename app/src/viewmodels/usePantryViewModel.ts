import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { PantryItem } from '../models/types';

export function usePantryViewModel() {
  const { pantry } = useServices();
  const [items, setItems] = useState<PantryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    const data = await pantry.list();
    setItems(data);
    setLoading(false);
    setRefreshing(false);
  }, [pantry]);

  useEffect(() => {
    reload();
  }, [reload]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    reload();
  }, [reload]);

  return { items, loading, refreshing, reload, refresh };
}
