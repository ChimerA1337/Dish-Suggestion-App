import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';

/** A tip that is shown until the user dismisses it. Hidden until it is known not to be seen. */
export function useFirstRunTip(id: string) {
  const { tips } = useServices();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let current = true;
    tips
      .isSeen(id)
      .then((seen) => current && setVisible(!seen))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [tips, id]);

  const dismiss = useCallback(() => {
    setVisible(false);
    tips.markSeen(id).catch(() => {});
  }, [tips, id]);

  return { visible, dismiss };
}
