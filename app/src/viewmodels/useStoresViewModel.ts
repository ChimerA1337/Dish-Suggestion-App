import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { Store, TransportMode } from '../models/types';

export function useStoresViewModel() {
  const { stores: storeService } = useServices();
  const [stores, setStores] = useState<Store[]>([]);
  const [transportMode, setTransportMode] = useState<TransportMode>('kollektivtrafik');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const result = await storeService.listByTravelTime();
    setStores(result.stores);
    setTransportMode(result.transportMode);
    setLoading(false);
    setRefreshing(false);
  }, [storeService]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  return { stores, transportMode, loading, refreshing, refresh };
}
