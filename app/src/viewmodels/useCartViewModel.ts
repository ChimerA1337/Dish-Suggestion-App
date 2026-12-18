import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';

/** How many items are left to buy, for the cart button. */
export function useCartViewModel() {
  const { shoppingList } = useServices();
  const [count, setCount] = useState(0);

  const reload = useCallback(async () => {
    const { items } = await shoppingList.get();
    setCount(items.filter((i) => !i.checked).length);
  }, [shoppingList]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { count, reload };
}
