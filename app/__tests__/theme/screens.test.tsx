import { sv } from '../../src/i18n/sv';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Appearance, ColorSchemeName, StyleSheet } from 'react-native';
import App from '../../App';
import { createTestServices } from '../../src/testing/testServices';
import { PALETTES } from '../../src/theme/colors';

let mockScheme: ColorSchemeName = 'dark';
const mockListeners = new Set<() => void>();
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () =>
    jest.requireActual('react').useSyncExternalStore(
      (listener: () => void) => {
        mockListeners.add(listener);
        return () => mockListeners.delete(listener);
      },
      () => mockScheme,
    ),
}));

const mockStatusBar = jest.fn();
jest.mock('expo-status-bar', () => ({
  StatusBar: ({ style }: { style: string }) => {
    mockStatusBar(style);
    return null;
  },
}));

jest.setTimeout(20000);

beforeEach(() => {
  mockScheme = 'dark';
});

// White text on store badges is the same in both themes by design.
// The time chip over a recipe image is allowed too.
const ALLOWED = ['#00000066', '#e30613', '#009a44', '#00a0dc', '#7ab800', '#0050aa'];

type Node = { type: string; props: Record<string, any>; children: (Node | string)[] | null };
type Rgb = number[];

function parse(color: string): [Rgb, number] {
  if (color === 'transparent') return [[0, 0, 0], 0];
  const rgba = /^rgba?\(([^)]+)\)$/.exec(color);
  if (rgba) {
    const [r, g, b, alpha = 1] = rgba[1].split(',').map(Number);
    return [[r, g, b], alpha];
  }
  // Fail loudly: a NaN ratio would otherwise count as readable.
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) throw new Error(`Unknown colour ${color}`);
  let hex = color.slice(1);
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return [rgb, hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : 1];
}

const over = (color: string, below: Rgb): Rgb => {
  const [rgb, alpha] = parse(color);
  return rgb.map((v, i) => below[i] + (v - below[i]) * alpha);
};

function contrast(a: Rgb, b: Rgb): number {
  const luminance = (rgb: Rgb) => {
    const [r, g, bl] = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every text and placeholder on screen that is below 4.5:1 against what is drawn behind it. */
function unreadable(): string[] {
  const failures: string[] = [];
  let checked = 0;
  const walk = (node: Node, background: Rgb, allowed: boolean, color?: string) => {
    const style = StyleSheet.flatten([node.props.style, node.props.contentContainerStyle]) ?? {};
    const bg = typeof style.backgroundColor === 'string' ? style.backgroundColor : undefined;
    const behind = bg ? over(bg, background) : background;
    const isAllowed = allowed || (bg !== undefined && ALLOWED.includes(bg));
    const fg = node.type === 'Text' ? ((style.color as string | undefined) ?? color) : undefined;
    const check = (value: string | undefined, label: string) => {
      checked++;
      // Text without a colour is drawn black by React Native.
      const ratio = contrast(over(value ?? '#000000', behind), behind);
      if (ratio < 4.5) failures.push(`${label}: ${value ?? 'no colour'} ${ratio.toFixed(2)}`);
    };
    if (node.type === 'TextInput') {
      check(style.color as string, 'input');
      check(node.props.placeholderTextColor, `placeholder ${node.props.placeholder}`);
    }
    for (const child of node.children ?? []) {
      if (typeof child !== 'string') walk(child, behind, isAllowed, fg);
      else if (!isAllowed) check(fg, child);
    }
  };
  const tree = screen.toJSON() as unknown as Node | Node[];
  for (const node of Array.isArray(tree) ? tree : [tree]) {
    walk(node, parse(PALETTES.dark.background)[0], false);
  }
  expect(checked).toBeGreaterThan(0);
  return failures;
}

async function renderApp(seed = {}) {
  await render(<App services={createTestServices(seed).services} />);
}

it('keeps every onboarding step readable in dark mode', async () => {
  await renderApp({ onboarded: false });
  await screen.findByText('Steg 1 av 7');
  expect(unreadable()).toEqual([]);
  await fireEvent.press(screen.getByText('Indiskt'));
  for (let i = 0; i < 6; i++) {
    await fireEvent.press(screen.getByText('Nästa'));
    expect(unreadable()).toEqual([]);
  }
});

it('keeps every tab and pushed screen readable in dark mode', async () => {
  await renderApp({ onboarded: true });
  await screen.findAllByText('Visa recept');
  expect(unreadable()).toEqual([]);

  await fireEvent.press(screen.getByText('Butiker'));
  await screen.findByText(/Sorterat efter restid/);
  expect(unreadable()).toEqual([]);

  await fireEvent.press(screen.getByText('Profil'));
  await screen.findByText('Tema');
  expect(unreadable()).toEqual([]);

  await fireEvent.press(screen.getByText('Skafferi'));
  await screen.findByText(sv.pantrySorted);
  expect(unreadable()).toEqual([]);
  await fireEvent.press(screen.getByLabelText('Lägg till vara'));
  await screen.findByText('Spara vara');
  expect(unreadable()).toEqual([]);
});

it('keeps the recipe list and recipe detail readable in dark mode', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press((await screen.findAllByText('Visa recept'))[0]);
  await screen.findByText('Ingredienser');
  expect(unreadable()).toEqual([]);
});

it('keeps the recipe tab readable in dark mode', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Recept'));
  await screen.findByText('Alla recept i katalogen');
  expect(unreadable()).toEqual([]);
});

const elements = (type: string): Node[] => {
  const found: Node[] = [];
  const walk = (node: Node | string) => {
    if (typeof node === 'string') return;
    if (node.type === type) found.push(node);
    node.children?.forEach(walk);
  };
  [screen.toJSON() as unknown as Node | Node[]].flat().forEach(walk);
  return found;
};

it('themes the native headers and the tab bar', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Skafferi'));
  await fireEvent.press(screen.getByLabelText('Lägg till vara'));
  await screen.findByText('Spara vara');

  const dark = PALETTES.dark;
  const header = elements('RNSScreenStackHeaderConfig').find((n) => n.props.title === 'Lägg till vara');
  expect(header?.props).toMatchObject({
    backgroundColor: dark.surface,
    titleColor: dark.text,
    color: dark.accent,
  });
  const tabBar = elements('View').filter((n) => {
    const style = StyleSheet.flatten(n.props.style);
    return style?.backgroundColor === dark.surface && style.borderColor === dark.borderSubtle;
  });
  expect(tabBar).not.toHaveLength(0);
});

it.each([
  ['dark', 'light'],
  ['light', 'dark'],
] as const)('themes the loading screen and status bar in %s mode', async (scheme, barStyle) => {
  mockScheme = scheme;
  const { services } = createTestServices({ onboarded: true });
  let finish: (done: boolean) => void = () => {};
  jest.spyOn(services.profile, 'isOnboarded').mockReturnValue(new Promise((r) => (finish = r)));
  await render(<App services={services} />);

  const [loading] = elements('View').filter((n) => StyleSheet.flatten(n.props.style)?.flex === 1);
  expect(StyleSheet.flatten(loading.props.style).backgroundColor).toBe(PALETTES[scheme].background);
  expect(mockStatusBar).toHaveBeenLastCalledWith(barStyle);

  mockStatusBar.mockClear();
  await act(() => finish(true));
  expect(mockStatusBar).toHaveBeenLastCalledWith(barStyle);
});

it('follows the phone switching theme while the app is open', async () => {
  mockScheme = 'light';
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Profil'));
  const color = () => StyleSheet.flatten(screen.getByText('Tema').props.style).color;
  await screen.findByText('Tema');
  expect(color()).toBe(PALETTES.light.text);

  await act(() => {
    mockScheme = 'dark';
    mockListeners.forEach((listener) => listener());
  });
  expect(color()).toBe(PALETTES.dark.text);
});

it('overrides the native appearance for Ljust and Mörkt and releases it for Som telefonen', async () => {
  mockScheme = 'light';
  const phone = 'light';
  const notify = () => mockListeners.forEach((listener) => listener());
  // Like the device: an override is what useColorScheme reports, and releasing it
  // only reveals the phone's setting once the native change event arrives.
  const override = jest.spyOn(Appearance, 'setColorScheme').mockImplementation((value) => {
    if (value === 'light' || value === 'dark') mockScheme = value;
  });
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Profil'));
  await screen.findByText('Tema');
  const color = () => StyleSheet.flatten(screen.getByText('Tema').props.style).color;
  expect(override).toHaveBeenLastCalledWith('auto');

  await fireEvent.press(screen.getByText('Mörkt'));
  expect(override).toHaveBeenLastCalledWith('dark');
  expect(color()).toBe(PALETTES.dark.text);

  await fireEvent.press(screen.getAllByText('Som telefonen')[0]);
  expect(override).toHaveBeenLastCalledWith('auto');
  await act(() => {
    mockScheme = phone;
    notify();
  });
  expect(color()).toBe(PALETTES.light.text);
  override.mockRestore();
});
