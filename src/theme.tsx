import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Moon, Sun } from 'lucide-react';

export type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  isDark: boolean;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readInitialTheme(): Theme {
  try {
    const saved = localStorage.getItem('srms_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {}
  return 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('srms_theme', theme);
    } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0b1215' : '#faf9f6');
    }
  }, [theme]);

  const setTheme = useCallback((t: Theme) => setThemeState(t), []);
  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({
  variant = 'surface',
  showLabel = false,
  className = '',
}: {
  variant?: 'surface' | 'onDark' | 'pill';
  showLabel?: boolean;
  className?: string;
}) {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';

  const variantClasses =
    variant === 'onDark'
      ? 'bg-white/10 hover:bg-white/20 text-amber-200 border border-white/20'
      : variant === 'pill'
      ? 'bg-white hover:bg-stone-50 text-stone-700 border border-stone-200 shadow-sm'
      : 'bg-white hover:bg-stone-50 text-stone-600 hover:text-[#0f4c5c] border border-stone-200';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center gap-1.5 h-9 ${
        showLabel ? 'px-3' : 'w-9'
      } rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${variantClasses} ${className}`}
    >
      {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
      {showLabel && <span>{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}
