import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type GvUiTheme = 'light-civic' | 'dark-cinematic';

export interface V3ThemeContextValue {
  theme: GvUiTheme;
  setTheme: (next: GvUiTheme) => void;
  toggleTheme: () => void;
  isDark: boolean;
}

const STORAGE_KEY = 'gv_ui_theme';

const V3ThemeContext = createContext<V3ThemeContextValue>({
  theme: 'light-civic',
  setTheme: () => {},
  toggleTheme: () => {},
  isDark: false,
});

function readInitialTheme(): GvUiTheme {
  if (typeof window === 'undefined') return 'light-civic';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'dark-cinematic' ? 'dark-cinematic' : 'light-civic';
  } catch {
    return 'light-civic';
  }
}

function applyThemeToDom(theme: GvUiTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-gv-theme', theme);
  root.classList.toggle('dark', theme === 'dark-cinematic');
  if (document.body) {
    document.body.setAttribute('data-gv-theme', theme);
  }
}

export function V3ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<GvUiTheme>(() => {
    const initial = readInitialTheme();
    applyThemeToDom(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeToDom(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota / sandbox restrictions
    }
  }, [theme]);

  const setTheme = useCallback((next: GvUiTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light-civic' ? 'dark-cinematic' : 'light-civic'));
  }, []);

  const value = useMemo<V3ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      toggleTheme,
      isDark: theme === 'dark-cinematic',
    }),
    [theme, setTheme, toggleTheme]
  );

  return <V3ThemeContext.Provider value={value}>{children}</V3ThemeContext.Provider>;
}

export function useV3Theme(): V3ThemeContextValue {
  return useContext(V3ThemeContext);
}
