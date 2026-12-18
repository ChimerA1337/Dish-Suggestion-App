const sekFormatter = new Intl.NumberFormat('sv-SE', {
  style: 'currency',
  currency: 'SEK',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formaterar ett belopp som "45,00 kr". */
export function formatSek(amount: number): string {
  return sekFormatter.format(amount);
}

/** Formaterar ett datum som svensk datumsträng, t.ex. "15 december 2025". */
export function formatDateSv(iso: string): string {
  return new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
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

/** "1 dag kvar", "2 dagar kvar", "Går ut i dag", "Utgången". */
export function expiryText(daysLeft: number): string {
  if (daysLeft < 0) return 'Utgången';
  if (daysLeft === 0) return 'Går ut i dag';
  if (daysLeft === 1) return '1 dag kvar';
  return `${daysLeft} dagar kvar`;
}

/** Palettnyckel för utgångsdatum: röd <2 dagar, gul <5 dagar, grön annars. */
export function expiryColor(daysLeft: number): 'danger' | 'warning' | 'accent' {
  if (daysLeft < 2) return 'danger';
  if (daysLeft < 5) return 'warning';
  return 'accent';
}

/** "Innehåller gluten", "Inte vegetariskt"; hedged when we only suspect it. */
export function violationText({
  kind,
  restriction,
  uncertain,
}: {
  kind: 'allergy' | 'diet';
  restriction: string;
  uncertain: boolean;
}): string {
  const verb = kind === 'allergy' ? (uncertain ? 'Kan innehålla' : 'Innehåller') : uncertain ? 'Kanske inte' : 'Inte';
  return `${verb} ${restriction.toLowerCase()}`;
}
