import type { Language } from './models/types';

/** "45,90 kr" in Swedish, "45.90 kr" in English. */
export function formatSek(amount: number, language: Language = 'sv'): string {
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return language === 'sv'
    ? new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK', ...digits }).format(amount)
    : `${new Intl.NumberFormat('en-GB', digits).format(amount)}\u00a0kr`;
}

const dateLocale = (language: Language) => (language === 'sv' ? 'sv-SE' : 'en-GB');

/** "15 december 2025" / "15 December 2025". */
export function formatDate(iso: string, language: Language = 'sv'): string {
  return new Intl.DateTimeFormat(dateLocale(language), { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(iso),
  );
}

/** "Torsdag 17 december" / "Thursday 17 December". */
export function formatDay(date: Date, language: Language = 'sv'): string {
  const text = new Intl.DateTimeFormat(dateLocale(language), { weekday: 'long', day: 'numeric', month: 'long' })
    .format(date)
    .replace(',', '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Helt antal dagar från idag till angivet ISO-datum (kan vara negativt). */
export function daysUntil(iso: string, now: Date = new Date()): number {
  const target = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((startOfTarget.getTime() - startOfToday.getTime()) / 86400000);
}

/** ISO-datum (lokalt, YYYY-MM-DD) n dagar från idag. */
export function daysFromNow(days: number, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Palettnyckel för utgångsdatum: röd <2 dagar, gul <5 dagar, grön annars. */
export function expiryColor(daysLeft: number): 'danger' | 'warning' | 'accent' {
  if (daysLeft < 2) return 'danger';
  if (daysLeft < 5) return 'warning';
  return 'accent';
}
