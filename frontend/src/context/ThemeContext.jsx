import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const THEME_KEY = 'resolvenow_theme';
const ThemeContext = createContext(null);

function resolveInitialTheme() {
  if (typeof document !== 'undefined' && document.documentElement.dataset.theme) {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch (_err) {
    // ignore storage access issues
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function applyThemeToDom(theme, isExplicitOverride) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.content = isExplicitOverride ? theme : 'light dark';
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(resolveInitialTheme);
  const switchTimerRef = useRef(null);
  const activeTransitionRef = useRef(null);

  useEffect(() => {
    let hasOverride = false;
    try {
      const saved = localStorage.getItem(THEME_KEY);
      hasOverride = saved === 'dark' || saved === 'light';
    } catch (_err) {
      // ignore
    }
    applyThemeToDom(theme, hasOverride);
  }, [theme]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;

    function handleSystemChange(e) {
      try {
        const saved = localStorage.getItem(THEME_KEY);
        if (saved === 'dark' || saved === 'light') return;
      } catch (_err) {
        // ignore
      }
      setThemeState(e.matches ? 'dark' : 'light');
    }

    function handleStorageChange(e) {
      if (e.key !== THEME_KEY) return;
      if (e.newValue === 'dark' || e.newValue === 'light') {
        setThemeState(e.newValue);
      } else {
        setThemeState(mq.matches ? 'dark' : 'light');
      }
    }

    mq.addEventListener('change', handleSystemChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      mq.removeEventListener('change', handleSystemChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
      activeTransitionRef.current?.skipTransition?.();
    };
  }, []);

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const root = document.documentElement;

    try {
      localStorage.setItem(THEME_KEY, nextTheme);
    } catch (_err) {
      // ignore storage failures in restricted contexts
    }

    if (reducedMotion || typeof document.startViewTransition !== 'function') {
      if (!reducedMotion) {
        if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
        root.classList.add('theme-switching');
        switchTimerRef.current = setTimeout(() => {
          root.classList.remove('theme-switching');
        }, 400);
      }
      applyThemeToDom(nextTheme, true);
      setThemeState(nextTheme);
      return;
    }

    activeTransitionRef.current?.skipTransition?.();
    const transition = document.startViewTransition(() => {
      flushSync(() => {
        applyThemeToDom(nextTheme, true);
        setThemeState(nextTheme);
      });
    });
    activeTransitionRef.current = transition;
    transition.finished.finally(() => {
      if (activeTransitionRef.current === transition) {
        activeTransitionRef.current = null;
      }
    });
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
