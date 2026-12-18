import { useCallback, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { SMART_DEFAULT_DAYS } from '../models/pantry';
import { PantryCategory } from '../models/types';
import { daysFromNow } from '../utils';

export type SaveResult = { ok: true } | { ok: false; title: TextKey; message: TextKey };

export function useAddPantryItemViewModel() {
  const { pantry } = useServices();
  const [name, setName] = useState('');
  // The name the last scan filled in: it may be replaced, unlike what the user typed.
  const scannedName = useRef('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('st');
  // No category until the user picks one: a preset would give typed or scanned meat its date.
  const [category, setCategory] = useState<PantryCategory | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** Byter kategori och sätter smart förvalt utgångsdatum. */
  const changeCategory = useCallback((c: PantryCategory) => {
    setCategory(c);
    setExpiresAt(daysFromNow(SMART_DEFAULT_DAYS[c]));
  }, []);

  const shiftDays = useCallback((d: number) => {
    setExpiresAt((current) => {
      if (!current) return current;
      const base = new Date(`${current}T12:00:00`);
      base.setDate(base.getDate() + d);
      return base.toISOString().slice(0, 10);
    });
  }, []);

  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);

  /** Fills in the name of a scanned product. An unknown one is left for the user to name. */
  const applyBarcode = useCallback(
    async (barcode: string) => {
      const product = await pantry.findProductByBarcode(barcode);
      const previous = scannedName.current;
      scannedName.current = product?.name ?? '';
      setName((current) => product?.name ?? (current === previous ? '' : current));
      setUnknownBarcode(product ? null : barcode);
      // What was chosen for the previous item says nothing about this one.
      setCategory(null);
      setExpiresAt(null);
    },
    [pantry],
  );

  const save = useCallback(async (): Promise<SaveResult> => {
    if (!name.trim()) {
      return { ok: false, title: 'nameMissingTitle', message: 'nameMissing' };
    }
    const qty = parseFloat(quantity.replace(',', '.'));
    if (isNaN(qty) || qty <= 0) {
      return { ok: false, title: 'badAmountTitle', message: 'badAmount' };
    }
    if (!category || !expiresAt) {
      return { ok: false, title: 'noCategoryTitle', message: 'noCategory' };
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
    smartDefaultDays: category && SMART_DEFAULT_DAYS[category],
    saving,
    applyBarcode,
    unknownBarcode,
    save,
  };
}
