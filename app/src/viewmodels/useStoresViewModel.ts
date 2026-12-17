import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { Store, TransportMode } from '../models/types';

export function useStoresViewModel() {
  const { stores: storeService } = useServices();
  const [stores, setStores] = useState<Store[]>([]);
  const [transportModes, setTransportModes] = useState<TransportMode[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const result = await storeService.listByTravelTime();
    setStores(result.stores);
    setTransportModes(result.transportModes);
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

  return { stores, transportModes, loading, refreshing, refresh, reload: load };
}
