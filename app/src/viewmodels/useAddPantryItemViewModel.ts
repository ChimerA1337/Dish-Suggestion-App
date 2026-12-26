import { useCallback, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { SMART_DEFAULT_DAYS } from '../models/pantry';
import { pantryCategoryOf } from '../models/pantryCategory';
import { PantryCategory } from '../models/types';
import { daysFromNow, daysUntil, isoDate, parseDate } from '../utils';

export type SaveResult = { ok: true } | { ok: false; title: TextKey; message: TextKey };

export function useAddPantryItemViewModel() {
  const { pantry } = useServices();
  const [name, setNameState] = useState('');
  // The name the last scan filled in: it may be replaced, unlike what the user typed.
  const scannedName = useRef('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('st');
  // No category until the user picks one: a preset would give typed or scanned meat its date.
  const [category, setCategory] = useState<PantryCategory | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  // Read off the package: a change of category must not replace it with a suggestion.
  const [ownDate, setOwnDate] = useState(false);
  // A date moved by hand, with the buttons or the calendar, is never replaced by a suggestion.
  const dateEdited = useRef(false);
  // Where the category came from: only one that was suggested from the name may be replaced.
  const [categoryFrom, setCategoryFrom] = useState<'name' | 'user' | null>(null);
  const from = useRef<'name' | 'user' | null>(null);
  const setFrom = (value: 'name' | 'user' | null) => {
    from.current = value;
    setCategoryFrom(value);
  };
  const [saving, setSaving] = useState(false);

  /** Byter kategori och sätter smart förvalt utgångsdatum. */
  /** A category and date that follow from the name, unless the user has chosen. */
  const suggestFor = useCallback((nextName: string) => {
    if (from.current === 'user') return;
    const found = pantryCategoryOf(nextName.trim());
    if (found) {
      setCategory(found);
      setFrom('name');
      if (!dateEdited.current) setExpiresAt(daysFromNow(SMART_DEFAULT_DAYS[found]));
    } else if (from.current === 'name') {
      // The name changed to something unknown: what it suggested no longer applies.
      setCategory(null);
      setFrom(null);
      if (!dateEdited.current) setExpiresAt(null);
    }
  }, []);

  const setName = useCallback(
    (next: string) => {
      setNameState(next);
      suggestFor(next);
    },
    [suggestFor],
  );

  const changeCategory = useCallback(
    (c: PantryCategory) => {
      setFrom('user');
      setCategory(c);
      if (!dateEdited.current) setExpiresAt(daysFromNow(SMART_DEFAULT_DAYS[c]));
    },
    [],
  );

  const pickDate = useCallback((date: Date) => {
    dateEdited.current = true;
    setExpiresAt(isoDate(date));
    setOwnDate(true);
  }, []);

  const shiftDays = useCallback((d: number) => {
    dateEdited.current = true;
    setExpiresAt((current) => {
      if (!current) return current;
      const base = parseDate(current);
      base.setDate(base.getDate() + d);
      return isoDate(base);
    });
  }, []);

  const [unknownBarcode, setUnknownBarcode] = useState<string | null>(null);

  /** Fills in the name of a scanned product. An unknown one is left for the user to name. */
  const applyBarcode = useCallback(
    async (barcode: string) => {
      const product = await pantry.findProductByBarcode(barcode);
      const previous = scannedName.current;
      scannedName.current = product?.name ?? '';
      const nextName = product?.name ?? (name === previous ? '' : name);
      setNameState(nextName);
      setUnknownBarcode(product ? null : barcode);
      // What was chosen for the previous item says nothing about this one.
      setCategory(null);
      setExpiresAt(null);
      setOwnDate(false);
      dateEdited.current = false;
      setFrom(null);
      suggestFor(nextName);
    },
    [pantry, name, suggestFor],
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
    /** True while the category is a suggestion from the name. */
    categorySuggested: categoryFrom === 'name',
    changeCategory,
    expiresAt,
    shiftDays,
    pickDate,
    ownDate,
    datePassed: expiresAt !== null && daysUntil(expiresAt) < 0,
    smartDefaultDays: category && SMART_DEFAULT_DAYS[category],
    saving,
    applyBarcode,
    unknownBarcode,
    save,
  };
}
