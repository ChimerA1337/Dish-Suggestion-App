import { useCallback, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { SMART_DEFAULT_DAYS } from '../models/pantry';
import { pantryCategoryOf } from '../models/pantryCategory';
import { PantryCategory } from '../models/types';
import { uuidV4 } from '../models/uuid';
import { daysFromNow, daysUntil, isoDate, parseDate } from '../utils';

/** `busy`: a save is already running; this call did nothing and the first one will answer. */
export type SaveResult = { ok: true } | { ok: false; busy: true } | { ok: false; title: TextKey; message: TextKey };

export function useAddPantryItemViewModel() {
  const { pantry } = useServices();
  const [name, setNameState] = useState('');
  // The name the last scan filled in: it may be replaced, unlike what the user typed.
  const scannedName = useRef('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('st');
  // No category until the user picks one: a preset would give typed or scanned meat its date.
  const [category, setCategory] = useState<PantryCategory | null>(null);
  const [expiresAt, setExpiresState] = useState<string | null>(null);
  const dateRef = useRef<string | null>(null);
  const setExpiresAt = (value: string | null) => {
    dateRef.current = value;
    setExpiresState(value);
  };
  // Read off the package: a change of category must not replace it with a suggestion.
  const [ownDate, setOwnDate] = useState(false);
  const ownDateRef = useRef(false);
  // Days the buttons moved the suggestion by: kept when the category, and so the suggestion, changes.
  const offset = useRef(0);
  // True when the date was just recalculated because the category changed.
  const [dateFollowedCategory, setDateFollowedCategory] = useState(false);
  const suggestedDate = (category: PantryCategory) => daysFromNow(SMART_DEFAULT_DAYS[category] + offset.current);
  // Where the category came from: only one that was suggested from the name may be replaced.
  const [categoryFrom, setCategoryFrom] = useState<'name' | 'user' | null>(null);
  const from = useRef<'name' | 'user' | null>(null);
  const setFrom = (value: 'name' | 'user' | null) => {
    from.current = value;
    setCategoryFrom(value);
  };
  const [saving, setSaving] = useState(false);
  // Taken synchronously, so that two taps in the same moment cannot both start a save.
  const savingNow = useRef(false);
  // One id for this form: a save that is tried again after a lost answer is the same item.
  const formId = useRef(uuidV4());

  /** Byter kategori och sätter smart förvalt utgångsdatum. */
  /** A new suggestion: when it replaces a date already there, the person is told. */
  const replaceDate = (next: string) => {
    if (dateRef.current && dateRef.current !== next) setDateFollowedCategory(true);
    setExpiresAt(next);
  };

  /** A category and date that follow from the name, unless the user has chosen. */
  const suggestFor = useCallback((nextName: string) => {
    if (from.current === 'user') return;
    const found = pantryCategoryOf(nextName.trim());
    if (found) {
      setCategory(found);
      setFrom('name');
      if (!ownDateRef.current) replaceDate(suggestedDate(found));
    } else if (from.current === 'name') {
      // The name changed to something unknown: what it suggested no longer applies.
      setCategory(null);
      setFrom(null);
      if (!ownDateRef.current) {
        offset.current = 0;
        setExpiresAt(null);
      }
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
      // Only a date read off the package stays. One moved with the buttons follows the category.
      if (!ownDateRef.current) replaceDate(suggestedDate(c));
    },
    [],
  );

  const pickDate = useCallback((date: Date) => {
    ownDateRef.current = true;
    setDateFollowedCategory(false);
    setExpiresAt(isoDate(date));
    setOwnDate(true);
  }, []);

  const shiftDays = useCallback((d: number) => {
    setDateFollowedCategory(false);
    if (!dateRef.current) return;
    if (!ownDateRef.current) offset.current += d;
    const base = parseDate(dateRef.current);
    base.setDate(base.getDate() + d);
    setExpiresAt(isoDate(base));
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
      ownDateRef.current = false;
      offset.current = 0;
      setDateFollowedCategory(false);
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
    if (savingNow.current) return { ok: false, busy: true };
    savingNow.current = true;
    setSaving(true);
    try {
      await pantry.add({ id: formId.current, name: name.trim(), quantity: qty, unit, category, expiresAt });
      formId.current = uuidV4();
      return { ok: true };
    } catch {
      return { ok: false, title: 'saveFailedTitle', message: 'saveFailed' };
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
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
    /** The date was recalculated when the category changed: say so. */
    dateFollowedCategory,
    /** Fresh meat or fish with a date far ahead: it may be a typo or frozen. Still saves. */
    dateFarAhead:
      expiresAt !== null &&
      (category === 'kött' || category === 'fisk') &&
      daysUntil(expiresAt) > SMART_DEFAULT_DAYS[category] + 14,
    datePassed: expiresAt !== null && daysUntil(expiresAt) < 0,
    smartDefaultDays: category && SMART_DEFAULT_DAYS[category],
    saving,
    applyBarcode,
    unknownBarcode,
    save,
  };
}
