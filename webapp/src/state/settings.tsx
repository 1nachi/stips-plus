import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { argbFromHex, hexFromArgb, themeFromSourceColor } from '@material/material-color-utilities';
import type { Lang } from '../domain/time';
import { translate, type StringKey } from '../i18n/strings';
import { isDemo as demoIsOn, setDemo } from '../api/mode';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Motion = 'less' | 'full' | 'none';

export interface Settings {
  lang: Lang;
  theme: ThemeMode;
  pureBlack: boolean;
  accent: string;
  motion: Motion;
  countSeconds: boolean;
  autoLoad: boolean;
  startTab: 'home' | 'feeds' | 'chats' | 'profile';
  demo: boolean;
}

const KEY = 'stipsplus.settings';
const defaults: Settings = {
  lang: typeof navigator !== 'undefined' && /^he\b/i.test(navigator.language) ? 'he' : 'en',
  theme: 'system',
  pureBlack: false,
  accent: '#6750A4',
  motion: 'less',
  countSeconds: false,
  autoLoad: true,
  startTab: 'home',
  demo: demoIsOn(),
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...defaults, ...(JSON.parse(raw) as Partial<Settings>) } : defaults;
  } catch {
    return defaults;
  }
}

const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'background', 'onBackground', 'surface', 'onSurface', 'surfaceVariant', 'onSurfaceVariant',
  'surfaceDim', 'surfaceBright', 'surfaceContainerLowest', 'surfaceContainerLow',
  'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest',
  'outline', 'outlineVariant', 'inversePrimary', 'inverseSurface', 'inverseOnSurface', 'scrim',
] as const;

function kebab(value: string): string {
  return value.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

interface SettingsContextValue {
  settings: Settings;
  set: (patch: Partial<Settings>) => void;
  t: (key: StringKey) => string;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setState] = useState<Settings>(load);

  const set = useCallback((patch: Partial<Settings>) => {
    setState((current) => {
      const next = { ...current, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage may be unavailable; the settings still apply for this visit.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setDemo(settings.demo);
  }, [settings.demo]);

  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'he' ? 'rtl' : 'ltr';
  }, [settings.lang]);

  useEffect(() => {
    const dark = settings.theme === 'dark' ||
      (settings.theme === 'system' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.motion = settings.motion;

    const theme = themeFromSourceColor(argbFromHex(settings.accent));
    const scheme = (dark ? theme.schemes.dark : theme.schemes.light) as unknown as Record<string, number>;
    const root = document.documentElement.style;
    for (const role of ROLES) {
      const argb = scheme[role];
      if (argb !== undefined) root.setProperty(`--md-sys-color-${kebab(role)}`, hexFromArgb(argb));
    }
    if (dark && settings.pureBlack) {
      root.setProperty('--md-sys-color-background', '#000000');
      root.setProperty('--md-sys-color-surface', '#000000');
      root.setProperty('--md-sys-color-surface-dim', '#000000');
      root.setProperty('--md-sys-color-surface-container-lowest', '#000000');
      root.setProperty('--md-sys-color-surface-container-low', '#0a0a0c');
      root.setProperty('--md-sys-color-surface-container', '#111114');
      root.setProperty('--md-sys-color-surface-container-high', '#18181b');
      root.setProperty('--md-sys-color-surface-container-highest', '#1f1f23');
    }
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', root.getPropertyValue('--md-sys-color-surface').trim() || '#ffffff');
  }, [settings.theme, settings.pureBlack, settings.accent, settings.motion]);

  const t = useCallback((key: StringKey) => translate(settings.lang, key), [settings.lang]);
  const value = useMemo(() => ({ settings, set, t }), [settings, set, t]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('SettingsProvider is missing');
  return context;
}
