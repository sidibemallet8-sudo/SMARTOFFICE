import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type AccentColorId =
  | 'blue'
  | 'emerald'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'rose';
export type FontFamilyOption =
  | 'Inter'
  | 'Roboto'
  | 'Open Sans'
  | 'Lato'
  | 'Noto Sans';
export type FontSizeOption = 'sm' | 'md' | 'lg';
export type DisplayDensityOption = 'compact' | 'comfortable' | 'spacious';

export interface AppearancePreferences {
  themeMode: ThemePreference;
  accentColor: AccentColorId;
  fontFamily: FontFamilyOption;
  fontSize: FontSizeOption;
  density: DisplayDensityOption;
}

export const ACCENT_PALETTE: Record<
  AccentColorId,
  { label: string; hex: string; hoverHex: string; softRgba: string }
> = {
  blue: {
    label: 'Bleu Cobalt',
    hex: '#1d4ed8',
    hoverHex: '#1e40af',
    softRgba: 'rgba(29, 78, 216, 0.12)',
  },
  emerald: {
    label: 'Émeraude',
    hex: '#059669',
    hoverHex: '#047857',
    softRgba: 'rgba(5, 150, 105, 0.12)',
  },
  indigo: {
    label: 'Indigo',
    hex: '#4338ca',
    hoverHex: '#3730a3',
    softRgba: 'rgba(67, 56, 202, 0.12)',
  },
  violet: {
    label: 'Violet',
    hex: '#7c3aed',
    hoverHex: '#6d28d9',
    softRgba: 'rgba(124, 58, 237, 0.12)',
  },
  amber: {
    label: 'Ambre',
    hex: '#d97706',
    hoverHex: '#b45309',
    softRgba: 'rgba(217, 119, 6, 0.12)',
  },
  rose: {
    label: 'Rubis',
    hex: '#e11d48',
    hoverHex: '#be123c',
    softRgba: 'rgba(225, 29, 72, 0.12)',
  },
};

export const FONT_FAMILY_OPTIONS: readonly FontFamilyOption[] = [
  'Inter',
  'Roboto',
  'Open Sans',
  'Lato',
  'Noto Sans',
];

const FONT_SCALE_MAP: Record<FontSizeOption, string> = {
  sm: '0.92',
  md: '1',
  lg: '1.08',
};

interface ThemeContextValue {
  /** Thème résolu effectif ('light' | 'dark') pour compatibilité composants */
  theme: ResolvedTheme;
  /** Préférence utilisateur ('light' | 'dark' | 'system') */
  themeMode: ThemePreference;
  appearance: AppearancePreferences;
  setTheme: (mode: ThemePreference) => void;
  toggleTheme: () => void;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
}

const APPEARANCE_STORAGE_KEY = 'smartoffice_appearance_v2';
const LEGACY_THEME_KEY = 'smartoffice_theme_v1';

const DEFAULT_APPEARANCE: AppearancePreferences = {
  themeMode: 'system',
  accentColor: 'blue',
  fontFamily: 'Inter',
  fontSize: 'md',
  density: 'comfortable',
};

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function getInitialAppearance(): AppearancePreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_APPEARANCE;
  }

  try {
    const raw = window.localStorage.getItem(APPEARANCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppearancePreferences>;
      return {
        themeMode:
          parsed.themeMode === 'light' ||
          parsed.themeMode === 'dark' ||
          parsed.themeMode === 'system'
            ? parsed.themeMode
            : DEFAULT_APPEARANCE.themeMode,
        accentColor:
          parsed.accentColor && parsed.accentColor in ACCENT_PALETTE
            ? parsed.accentColor
            : DEFAULT_APPEARANCE.accentColor,
        fontFamily:
          parsed.fontFamily && FONT_FAMILY_OPTIONS.includes(parsed.fontFamily)
            ? parsed.fontFamily
            : DEFAULT_APPEARANCE.fontFamily,
        fontSize:
          parsed.fontSize === 'sm' ||
          parsed.fontSize === 'md' ||
          parsed.fontSize === 'lg'
            ? parsed.fontSize
            : DEFAULT_APPEARANCE.fontSize,
        density:
          parsed.density === 'compact' ||
          parsed.density === 'comfortable' ||
          parsed.density === 'spacious'
            ? parsed.density
            : DEFAULT_APPEARANCE.density,
      };
    }

    const legacy = window.localStorage.getItem(LEGACY_THEME_KEY);
    if (legacy === 'light' || legacy === 'dark') {
      return { ...DEFAULT_APPEARANCE, themeMode: legacy };
    }
  } catch {
    // ignore storage read error
  }

  return DEFAULT_APPEARANCE;
}

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<AppearancePreferences>(
    getInitialAppearance
  );
  const [systemDark, setSystemDark] = useState<boolean>(getSystemPrefersDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: ResolvedTheme =
    appearance.themeMode === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : appearance.themeMode;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;

    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const accent = ACCENT_PALETTE[appearance.accentColor];
    root.style.setProperty('--smartoffice-accent', accent.hex);
    root.style.setProperty('--smartoffice-accent-hover', accent.hoverHex);
    root.style.setProperty('--smartoffice-accent-soft', accent.softRgba);
    root.style.setProperty(
      '--smartoffice-font-scale',
      FONT_SCALE_MAP[appearance.fontSize]
    );

    const fontStack = `"${appearance.fontFamily}", "Noto Sans", "Noto Sans Arabic", "Noto Sans SC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    root.style.setProperty('--font-sans', fontStack);
    root.style.setProperty(
      '--font-display',
      appearance.fontFamily === 'Inter'
        ? `"Plus Jakarta Sans", ${fontStack}`
        : fontStack
    );
    root.setAttribute('data-density', appearance.density);

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(
        APPEARANCE_STORAGE_KEY,
        JSON.stringify(appearance)
      );
      window.localStorage.setItem(LEGACY_THEME_KEY, resolvedTheme);
    }
  }, [appearance, resolvedTheme]);

  const setTheme = useCallback((mode: ThemePreference) => {
    setAppearance((prev) => ({ ...prev, themeMode: mode }));
  }, []);

  const toggleTheme = useCallback(() => {
    setAppearance((prev) => {
      const currentResolved =
        prev.themeMode === 'system'
          ? getSystemPrefersDark()
            ? 'dark'
            : 'light'
          : prev.themeMode;
      return {
        ...prev,
        themeMode: currentResolved === 'light' ? 'dark' : 'light',
      };
    });
  }, []);

  const updateAppearance = useCallback(
    (patch: Partial<AppearancePreferences>) => {
      setAppearance((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: resolvedTheme,
      themeMode: appearance.themeMode,
      appearance,
      setTheme,
      toggleTheme,
      updateAppearance,
    }),
    [resolvedTheme, appearance, setTheme, toggleTheme, updateAppearance]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme doit être utilisé à l’intérieur de ThemeProvider.');
  }
  return ctx;
}
