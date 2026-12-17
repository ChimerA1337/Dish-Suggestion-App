import { useCallback, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { SMART_DEFAULT_DAYS } from '../models/pantry';
import { PantryCategory } from '../models/types';
import { daysFromNow } from '../utils';

export type SaveResult = { ok: true } | { ok: false; title: string; message: string };

export function useAddPantryItemViewModel() {
  const { pantry } = useServices();
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('st');
  const [category, setCategory] = useState<PantryCategory>('skafferi');
  const [expiresAt, setExpiresAt] = useState(daysFromNow(SMART_DEFAULT_DAYS.skafferi));
  const [saving, setSaving] = useState(false);

  /** Byter kategori och sätter smart förvalt utgångsdatum. */
  const changeCategory = useCallback((c: PantryCategory) => {
    setCategory(c);
    setExpiresAt(daysFromNow(SMART_DEFAULT_DAYS[c]));
  }, []);

  const shiftDays = useCallback((d: number) => {
    setExpiresAt((current) => {
      const base = new Date(`${current}T12:00:00`);
      base.setDate(base.getDate() + d);
      return base.toISOString().slice(0, 10);
    });
  }, []);

  /** Fyller i namnet från en skannad streckkod. */
  const applyBarcode = useCallback(
    async (barcode: string) => {
      const product = await pantry.findProductByBarcode(barcode);
      setName(product ? product.name : `Okänd produkt (${barcode})`);
    },
    [pantry],
  );

  const save = useCallback(async (): Promise<SaveResult> => {
    if (!name.trim()) {
      return { ok: false, title: 'Namn saknas', message: 'Ange ett namn på varan.' };
    }
    const qty = parseFloat(quantity.replace(',', '.'));
    if (isNaN(qty) || qty <= 0) {
      return { ok: false, title: 'Ogiltig mängd', message: 'Ange en mängd större än 0.' };
    }
    setSaving(true);
    await pantry.add({ name: name.trim(), quantity: qty, unit, category, expiresAt });
    setSaving(false);
    return { ok: true };
  }, [pantry, name, quantity, unit, category, expiresAt]);

  return {
    name,
    setName,
    quantity,
    setQuantity,
    unit,
    setUnit,
    category,
    changeCategory,
    expiresAt,
    shiftDays,
    smartDefaultDays: SMART_DEFAULT_DAYS[category],
    saving,
    applyBarcode,
    save,
  };
}
