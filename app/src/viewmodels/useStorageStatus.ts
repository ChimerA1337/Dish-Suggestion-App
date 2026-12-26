import { useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { StorageStatus } from '../services/types';

/** Whether saving on the phone works: the app says so when it does not. */
export function useStorageStatus(): StorageStatus {
  const { storageStatus } = useServices();
  const [status, setStatus] = useState<StorageStatus>(() => storageStatus?.get() ?? 'ok');
  useEffect(() => {
    if (!storageStatus) return;
    setStatus(storageStatus.get());
    return storageStatus.subscribe(() => setStatus(storageStatus.get()));
  }, [storageStatus]);
  return status;
}
