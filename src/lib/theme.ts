/**
 * The app's look: a background (black, grey or white) and an accent colour, chosen on the Theme page.
 *
 * The screens are written in the original black + green colours. `tc()` turns any of those colours into
 * the chosen look, so a screen only has to wrap its colours: `color: tc('#3ddc68')`.
 *  - Green (#3ddc68 and every green tint) becomes the chosen accent.
 *  - Grey: near-black surfaces become soft dark greys. White stays white.
 *  - White: black and white swap (white page, dark pills and text), bright colours get a little deeper.
 *  - Other colours (water blue, meals orange, steps yellow, red) keep their meaning.
 *
 * The look is read once, synchronously, when the app starts. Changing it saves and restarts the app,
 * so every screen (and every colour worked out when a file loads) picks it up.
 */
import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { Platform } from 'react-native';
import { Uniwind } from 'uniwind';

export type ThemeMode = 'dark' | 'grey' | 'light';
export type ThemeAccent = 'green' | 'orange' | 'purple' | 'indigo' | 'teal' | 'rose' | 'lime';
export type Look = { mode: ThemeMode; accent: ThemeAccent };

export const THEME_MODES: ThemeMode[] = ['dark', 'grey', 'light'];
export const THEME_ACCENTS: ThemeAccent[] = ['green', 'orange', 'purple', 'indigo', 'teal', 'rose', 'lime'];
export const DEFAULT_LOOK: Look = { mode: 'dark', accent: 'orange' };

const KEY = 'l5.look';
/** Set just before the restart that applies a new look, so the app comes back quietly (see JUST_SWITCHED). */
const SWITCH_KEY = 'l5.lookSwitched';

/** Accent on a black or grey page: [brand, brand dark]. Text on a filled accent button is dark. */
const BRAND_DARK: Record<ThemeAccent, [string, string]> = {
  green: ['#3ddc68', '#24b24c'],
  orange: ['#ff8a3d', '#e5692a'],
  purple: ['#b48cff', '#8f63f0'],
  indigo: ['#7c8cff', '#5865f2'],
  teal: ['#2dd4bf', '#14b8a6'],
  rose: ['#ff6b9a', '#e94c80'],
  lime: ['#b5f23d', '#8fd11f'],
};
/** Accent on a white page: deep enough for white button text (contrast 4+). Text on a filled accent button is white. */
const BRAND_LIGHT: Record<ThemeAccent, [string, string]> = {
  green: ['#15803d', '#166534'],
  orange: ['#dc4a0c', '#c2410c'],
  purple: ['#7c3aed', '#6d28d9'],
  indigo: ['#4f46e5', '#4338ca'],
  teal: ['#0f766e', '#115e59'],
  rose: ['#db2777', '#be185d'],
  lime: ['#4d7c0f', '#3f6212'],
};
/** Page colour for the grey background, with a hint of the accent. */
const GREY_PAGE: Record<ThemeAccent, string> = {
  green: '#1d211f', orange: '#211f1d', purple: '#1f1e22', indigo: '#1d1f22', teal: '#1c2120', rose: '#221e1f', lime: '#1f211c',
};
/** Page colour for the white background. */
const WHITE_PAGE: Record<ThemeAccent, string> = {
  green: '#f1f3f2', orange: '#f3f2f1', purple: '#f2f2f4', indigo: '#f1f2f5', teal: '#f1f3f3', rose: '#f4f2f3', lime: '#f2f3f0',
};

function isMode(v: unknown): v is ThemeMode {
  return typeof v === 'string' && (THEME_MODES as string[]).includes(v);
}
function isAccent(v: unknown): v is ThemeAccent {
  return typeof v === 'string' && (THEME_ACCENTS as string[]).includes(v);
}

function readLook(): Look {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : SecureStore.getItem(KEY);
    if (!raw) return DEFAULT_LOOK;
    const v = JSON.parse(raw) as Partial<Look>;
    return { mode: isMode(v.mode) ? v.mode : DEFAULT_LOOK.mode, accent: isAccent(v.accent) ? v.accent : DEFAULT_LOOK.accent };
  } catch {
    return DEFAULT_LOOK;
  }
}

/** The look this run of the app uses. Fixed until the app restarts. */
export const LOOK: Look = readLook();

/**
 * True when this start is the restart right after the member applied a new look: the app then skips its
 * intro, fades in from the new page colour and goes back to the Theme page, so it feels like a quick blip.
 */
export const JUST_SWITCHED: boolean = (() => {
  try {
    const at = Number(Platform.OS === 'web' ? globalThis.localStorage?.getItem(SWITCH_KEY) : SecureStore.getItem(SWITCH_KEY));
    if (!at) return false;
    if (Platform.OS === 'web') globalThis.localStorage?.removeItem(SWITCH_KEY);
    else void SecureStore.deleteItemAsync(SWITCH_KEY);
    return Date.now() - at < 60_000;
  } catch {
    return false;
  }
})();

/** Save a new look and restart the app so every screen uses it. */
export async function setLook(look: Look): Promise<void> {
  const raw = JSON.stringify(look);
  const at = String(Date.now());
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(KEY, raw);
    globalThis.localStorage?.setItem(SWITCH_KEY, at);
  } else {
    await SecureStore.setItemAsync(KEY, raw);
    await SecureStore.setItemAsync(SWITCH_KEY, at);
    // The window behind the app in the new page colour, so the restart shows no black flash.
    await SystemUI.setBackgroundColorAsync(lookColours(look).page).catch(() => {});
  }
  if (Platform.OS === 'web') globalThis.location?.reload();
  else await reloadAppAsync('theme'); // i18n-ignore: a log reason, never shown
}

/** The accent's main colour in a given look (for the Theme page's swatches). */
export function accentColour(accent: ThemeAccent, mode: ThemeMode = LOOK.mode): string {
  return (mode === 'light' ? BRAND_LIGHT : BRAND_DARK)[accent][0];
}

/** The main colours of any look, for previewing one before it is applied (the Theme page). */
export function lookColours(look: Look) {
  const light = look.mode === 'light';
  return {
    page: look.mode === 'dark' ? '#050a07' : look.mode === 'grey' ? GREY_PAGE[look.accent] : WHITE_PAGE[look.accent],
    card: look.mode === 'dark' ? '#000000' : look.mode === 'grey' ? '#2a2c2b' : '#ffffff',
    text: light ? '#0b0f0d' : '#ffffff',
    muted: light ? '#57534f' : '#8f9a94',
    line: light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.1)',
    brand: accentColour(look.accent, look.mode),
    onBrand: light ? '#ffffff' : '#050a07',
  };
}

/** The white background is on. A few floating pieces (tab bar, meal bar, week arrows) use their own white look then. */
export const IS_LIGHT = LOOK.mode === 'light';

/** Status bar icons: dark on the white background, light otherwise. */
export const STATUS_BAR: 'light' | 'dark' = LOOK.mode === 'light' ? 'dark' : 'light';

// ── colour maths ──────────────────────────────────────────────────────────────────────────────

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const v = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)) as RGB;
}
function toHex2(n: number) {
  return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
}
function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb(h: number, s: number, l: number): RGB {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

const INK: RGB = [5, 10, 7];

/**
 * Colours with a meaning that would look like the accent: they move to another colour in that look.
 * Orange accent: meals (orange) and calories burned (coral) become pink, and alerts (orange-red) become red. Purple accent: weight
 * (violet) becomes pink.
 */
const CLASH: Partial<Record<ThemeAccent, [RGB, RGB][]>> = {
  orange: [[[251, 146, 60], [244, 114, 182]], [[255, 122, 89], [244, 114, 182]], [[255, 107, 53], [255, 90, 79]]],
  purple: [[[167, 139, 250], [244, 114, 182]]],
};

/** Relative luminance (WCAG) and the contrast of two colours. */
function luminance(rgb: RGB) {
  const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: RGB, b: RGB) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const same = (a: RGB, b: RGB) => a.every((v, i) => Math.round(v) === b[i]);

/** Swap green for the accent; leave other hues alone. */
function swapAccent(rgb: RGB): { rgb: RGB; isBrand: boolean } {
  const pal = (LOOK.mode === 'light' ? BRAND_LIGHT : BRAND_DARK)[LOOK.accent];
  if (same(rgb, [61, 220, 104])) return { rgb: hexToRgb(pal[0]), isBrand: true };
  if (same(rgb, [36, 178, 76])) return { rgb: hexToRgb(pal[1]), isBrand: true };
  const [h, s, l] = rgbToHsl(rgb);
  if (LOOK.accent === 'green' || h < 100 || h > 170 || s <= 0.04) return { rgb, isBrand: false };
  // The original design's greys and dark cards have a faint green tint. With another accent they become
  // plain neutral greys, never tinted with the accent (an orange-tinted grey reads as brown/orange text).
  if (s <= 0.3 || l < 0.2) return { rgb: hslToRgb(0, 0, l), isBrand: false };
  const [bh, bs] = rgbToHsl(hexToRgb(BRAND_DARK[LOOK.accent][0]));
  const s2 = s > 0.25 ? Math.min(1, s * (bs / 0.7)) : s; // vivid greens take the accent's strength, greys keep theirs
  // Deep greens (the dark end of button gradients) stay a rich shade of the accent: a very dark orange,
  // rose or lime reads as brown or olive.
  const l2 = l < 0.35 ? 0.3 + l * 0.4 : l;
  return { rgb: hslToRgb(bh, s2, l2), isBrand: false };
}

/**
 * White background: dark surfaces become clean white cards (a touch lighter than the page), light text
 * and greys become dark, neutral greys strong enough to read on white; bright colours get a little deeper.
 */
function toLight(rgb: RGB, hasAlpha: boolean): RGB {
  if (same(rgb, INK)) return hexToRgb(WHITE_PAGE[LOOK.accent]);
  if (hasAlpha && same(rgb, [0, 0, 0])) return rgb; // shadows and dimming stay dark
  const [h, s, l] = rgbToHsl(rgb);
  if (s < 0.22 || l < 0.12 || (l > 0.9 && s < 0.6)) {
    // Surfaces (cards, sheets, tiles): white, so they stand out from the light grey page.
    if (l < 0.2 && !hasAlpha) return hslToRgb(h, Math.min(s, 0.08), 1 - l * 0.25);
    // Text, icons and lines: white → near black; the dark app's grey text → a readable mid grey.
    // Kept neutral (no accent tint), which reads cleaner on white.
    const l2 = Math.max(0.05, 0.06 + (1 - l) * 0.62);
    return hslToRgb(h, Math.min(s, 0.05), l2);
  }
  // A colour (water blue, meals, steps yellow, red…): deep enough to read on the white page (contrast 4).
  // See-through tints are backgrounds: only toned down a little.
  if (hasAlpha) {
    const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    return lum > 140 ? (rgb.map((v) => v * (140 / lum)) as RGB) : rgb;
  }
  const page = hexToRgb(WHITE_PAGE[LOOK.accent]);
  let out = rgb;
  const [h2, s2, l2] = rgbToHsl(rgb);
  // Orange, amber and yellow turn brown or mustard when made dark: they keep full colour and stop at a
  // rich mid tone (like a printed amber), which still reads on white for numbers and icons.
  const warm = h2 >= 15 && h2 <= 65;
  for (let k = 1; k > 0.3 && contrast(out, page) < (warm ? 3 : 4); k -= 0.03) {
    if (warm && l2 * k < (h2 > 38 ? 0.3 : 0.42)) break; // yellow needs to go deeper than orange to read
    out = warm ? hslToRgb(h2, Math.min(1, s2 * 1.05), l2 * k) : hslToRgb(h2, s2 * (0.7 + 0.3 * k), l2 * k); // others: less vivid as they deepen, so they stay soft
  }
  return out;
}

/**
 * White background: see-through white (soft fills, lines, faded text) turns into see-through black,
 * which shows much less on white than white does on black, so it gets stronger.
 */
function lightAlpha(rgb: RGB, alpha: number): number {
  if (LOOK.mode !== 'light') return alpha;
  const [, s, l] = rgbToHsl(rgb);
  if (!(l > 0.9 && s < 0.6)) return alpha;
  return alpha <= 0.3 ? Math.min(0.36, alpha * 1.5 + 0.01) : Math.min(1, alpha + 0.15);
}

/** Grey background: the page becomes dark grey, near-black cards a little lighter. */
function toGrey(rgb: RGB, hasAlpha: boolean): RGB {
  if (same(rgb, INK)) return hexToRgb(GREY_PAGE[LOOK.accent]);
  if (hasAlpha) return rgb;
  const [h, s, l] = rgbToHsl(rgb);
  // Grey text on the grey page and its cards: a little lighter so it still reads.
  if (s < 0.22 && l >= 0.3 && l <= 0.75) return hslToRgb(h, s, l + 0.08);
  if (l >= 0.16) return rgb;
  return hslToRgb(h, Math.min(s, 0.2), 0.165 + l * 0.6); // keep a hint of a tinted card's colour
}

function convert(rgb: RGB, hasAlpha: boolean): RGB {
  // The page colour (ink) first: it has a faint green tint that must not be swapped for the accent.
  if (same(rgb, INK)) {
    if (hasAlpha) return rgb; // see-through ink dims what is behind a sheet: keep it dark
    if (LOOK.mode === 'grey') return hexToRgb(GREY_PAGE[LOOK.accent]);
    if (LOOK.mode === 'light') return hexToRgb(WHITE_PAGE[LOOK.accent]);
    return rgb;
  }
  const moved = CLASH[LOOK.accent]?.find(([from]) => same(rgb, from));
  if (moved) rgb = moved[1];
  const swapped = swapAccent(rgb);
  if (swapped.isBrand) return swapped.rgb;
  if (LOOK.mode === 'light') return toLight(swapped.rgb, hasAlpha);
  if (LOOK.mode === 'grey') return toGrey(swapped.rgb, hasAlpha);
  return swapped.rgb;
}

/**
 * Black at 90% or more is a surface (the strip behind the status bar, a bar behind bottom buttons), not a
 * shadow or a dimmed backdrop: it takes the look's colour like solid black does.
 */
const solidBlack = (rgb: RGB, alpha: number) => alpha >= 0.9 && same(rgb, [0, 0, 0]);

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000' };
const cache = new Map<string, string>();

/**
 * Theme colour: give the colour as it looks in the original black + green app; get it back in the
 * chosen look. Keeps the format (#rgb/#rrggbb stay 6-digit hex so `${c}26` still works, rgba stays rgba).
 */
export function tc(colour: string): string {
  const hit = cache.get(colour);
  if (hit !== undefined) return hit;
  let out = colour;
  const c = (NAMED[colour] ?? colour).trim();
  let m: RegExpMatchArray | null;
  if ((m = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i))) {
    let v = m[1];
    if (v.length === 3) v = v.split('').map((x) => x + x).join('');
    const src = hexToRgb(v.slice(0, 6));
    let alpha = v.length === 8 ? v.slice(6) : '';
    const [r, g, b] = convert(src, alpha !== '' && !solidBlack(src, parseInt(alpha, 16) / 255));
    if (alpha) alpha = toHex2(lightAlpha(src, parseInt(alpha, 16) / 255) * 255);
    out = `#${toHex2(r)}${toHex2(g)}${toHex2(b)}${alpha}`;
  } else if ((m = c.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)$/i))) {
    const src: RGB = [+m[1], +m[2], +m[3]];
    const a = m[4] === undefined ? '' : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    const [r, g, b] = convert(src, a !== '' && !solidBlack(src, a));
    out = a !== ''
      ? `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Math.round(lightAlpha(src, a) * 1000) / 1000})`
      : `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
  }
  cache.set(colour, out);
  return out;
}

// ── Tailwind colour classes ───────────────────────────────────────────────────────────────────
// Classes like bg-brand / text-white read CSS variables at runtime, so we set those to the look.
// Classes with opacity (bg-white/10) are fixed when the app is built, so the code uses named tokens
// instead (bg-white-a10), declared in global.css and filled here.

const BASE: Record<string, string> = {
  brand: '#3ddc68',
  'brand-dark': '#24b24c',
  'brand-deep': '#1a8f40',
  'brand-light': '#78ffa0',
  ink: '#050a07',
  card: '#0b1a11',
  'card-2': '#12251a',
  muted: '#8fa396',
  accent: '#ff6b35',
  white: '#ffffff',
  black: '#000000',
};
/** Opacity tokens used in class names, e.g. 'white-a10' = white at 10%. Keep in step with global.css. */
export const ALPHA_TOKENS = [
  'white-a5', 'white-a10', 'white-a15', 'white-a20', 'white-a25', 'white-a45', 'white-a50', 'white-a55', 'white-a60',
  'white-a70', 'white-a80', 'white-a85', 'black-a70', 'black-a75', 'black-a80', 'brand-a10', 'brand-a15', 'brand-a20',
  'brand-a30', 'brand-a50', 'brand-a60', 'accent-a10', 'accent-a40', 'ink-a80',
];

function rgbaOf(hex: string, pct: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${pct / 100})`;
}

export function themeCssVariables(): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [name, hex] of Object.entries(BASE)) vars[`--color-${name}`] = tc(hex);
  for (const token of ALPHA_TOKENS) {
    const [, name, pct] = token.match(/^(.*)-a(\d+)$/)!;
    vars[`--color-${token}`] = tc(rgbaOf(BASE[name], Number(pct)));
  }
  return vars;
}

/** Call once, right after global.css is loaded. */
export function applyThemeToStyles() {
  const vars = themeCssVariables();
  for (const theme of ['light', 'dark'] as const) Uniwind.updateCSSVariables(theme, vars);
}
