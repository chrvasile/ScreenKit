import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { colorRoles, darkModeColorRoles, tokens } from '../tokens';
import type { ColorRoles } from '../tokens';

export type ThemeName = 'light' | 'dark';
export type ThemeMode = 'auto' | 'light' | 'dark';

type ThemeContextValue = {
  theme: ThemeName;
  mode: ThemeMode;
  setTheme: (theme: ThemeName) => void;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  tokens: typeof tokens;
  colorRoles: ColorRoles;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const SUNRISE_HOUR = 7;
const SUNSET_HOUR = 19;

const getThemeForTime = (): ThemeName => {
  const hour = new Date().getHours();
  return hour >= SUNSET_HOUR || hour < SUNRISE_HOUR ? 'dark' : 'light';
};

// Build the full set of `--bg-* / --content-* / --border-*` CSS custom properties for a theme.
const buildThemeVars = (theme: ThemeName): Record<string, string> => {
  const roles = theme === 'dark' ? darkModeColorRoles : colorRoles;
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(roles.background)) vars[`--bg-${key}`] = value;
  for (const [key, value] of Object.entries(roles.content)) vars[`--content-${key}`] = value;
  for (const [key, value] of Object.entries(roles.border)) vars[`--border-${key}`] = value;
  return vars;
};

// The light theme's colour-role variables as a style object. Apply this to a subtree to pin it to
// light regardless of the surrounding (dark/light) theme. By default the prototype screen content and
// the design-system gallery are pinned to light: only the area *around* the phone (and the device
// frame) follows the light/dark toggle. Remove the pin in IPhoneFrame if your app supports dark mode.
export const lightThemeVars = buildThemeVars('light') as React.CSSProperties;

const applyThemeVars = (theme: ThemeName) => {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(buildThemeVars(theme))) {
    root.style.setProperty(key, value);
  }
  root.setAttribute('data-theme', theme);
};

const resolveTheme = (mode: ThemeMode): ThemeName =>
  mode === 'auto' ? getThemeForTime() : mode;

export const ThemeProvider: React.FC<{ initialTheme?: ThemeMode; children: React.ReactNode }> = ({
  initialTheme = 'light',
  children,
}) => {
  const [mode, setMode] = useState<ThemeMode>(initialTheme);
  const [theme, setThemeRaw] = useState<ThemeName>(() => resolveTheme(initialTheme));

  useEffect(() => {
    const resolved = resolveTheme(mode);
    setThemeRaw(resolved);
    applyThemeVars(resolved);
  }, [mode]);

  useEffect(() => {
    if (mode !== 'auto') return;

    const check = () => {
      const resolved = getThemeForTime();
      setThemeRaw((prev) => {
        if (prev !== resolved) applyThemeVars(resolved);
        return resolved;
      });
    };

    const interval = setInterval(check, 60_000);
    return () => clearInterval(interval);
  }, [mode]);

  const toggleTheme = useCallback(() => {
    setMode((prev) => {
      const current = resolveTheme(prev);
      return current === 'light' ? 'dark' : 'light';
    });
  }, []);

  const setTheme = useCallback((t: ThemeName) => setMode(t), []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      mode,
      setTheme,
      setMode,
      toggleTheme,
      tokens,
      colorRoles: theme === 'dark' ? darkModeColorRoles : colorRoles,
    }),
    [theme, mode, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
};
