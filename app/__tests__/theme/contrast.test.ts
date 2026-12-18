import { Colors, PALETTES } from '../../src/theme/colors';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const dark = PALETTES.dark;

it('keeps every dark-mode text colour at 4.5:1 or better', () => {
  const pairs: [keyof Colors, (keyof Colors)[]][] = [
    ['text', ['background', 'surface', 'subtle']],
    ['textSecondary', ['background', 'surface', 'subtle']],
    ['textMuted', ['background', 'surface', 'subtle']],
    ['accent', ['background', 'surface', 'primaryTint']],
    ['onPrimaryTint', ['background', 'surface', 'primaryTint']],
    ['danger', ['background', 'surface', 'dangerTint']],
    ['warning', ['background', 'surface']],
    ['onPrimary', ['primary']],
  ];
  const failures = pairs.flatMap(([fg, bgs]) =>
    bgs
      .filter((bg) => contrast(channels(dark[fg]), channels(dark[bg])) < 4.5)
      .map((bg) => `${fg} on ${bg}`),
  );
  expect(failures).toEqual([]);
});

// ExpiryBadge lays its text over the same colour at alpha 0x22.
it.each(['danger', 'warning', 'accent'] as const)('keeps the dark %s expiry badge readable', (key) => {
  const fg = channels(dark[key]);
  const tint = channels(dark.surface).map((v, i) => v + (fg[i] - v) * (0x22 / 255));
  expect(contrast(fg, tint)).toBeGreaterThanOrEqual(4.5);
});

it.each(['danger', 'warning', 'accent'] as const)('keeps the light %s expiry badge readable', (key) => {
  const { surface } = PALETTES.light;
  const fg = channels(PALETTES.light[key]);
  const tint = channels(surface).map((v, i) => v + (fg[i] - v) * (0x22 / 255));
  expect(contrast(fg, tint)).toBeGreaterThanOrEqual(4.5);
});

it('keeps the light warning tag readable', () => {
  const { danger, dangerTint } = PALETTES.light;
  expect(contrast(channels(danger), channels(dangerTint))).toBeGreaterThanOrEqual(4.5);
});
