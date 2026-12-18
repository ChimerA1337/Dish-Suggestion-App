import { useCallback, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { authErrorText } from './authErrors';

export type DeleteStep = 'closed' | 'explain' | 'code';

/** The signed-in user's account actions. */
export function useAccountViewModel() {
  const { auth } = useServices();
  const [deleteStep, setDeleteStep] = useState<DeleteStep>('closed');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);

  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(null);
    try {
      return await action();
    } catch (e) {
      setError(authErrorText(e));
    } finally {
      setBusy(false);
    }
  }, []);

  /** A fresh code first: deleting needs a login made just now. */
  const sendDeleteCode = useCallback(
    () =>
      run(async () => {
        await auth!.requestCode(auth!.state().email!);
        setCode('');
        setDeleteStep('code');
      }),
    [auth, run],
  );

  const cancelDelete = useCallback(() => {
    setDeleteStep('closed');
    setError(null);
  }, []);

  return {
    deleteStep,
    askDelete: () => setDeleteStep('explain'),
    cancelDelete,
    sendDeleteCode,
    code,
    setCode,
    confirmDelete: () => run(() => auth!.deleteAccount(code)),
    /** The data as text, or undefined after a failure. */
    exportData: () => run(() => auth!.exportData()),
    signOut: () => run(() => auth!.signOut()),
    busy,
    error,
  };
}
