'use client';

import { Flower2, Moon, Sun } from 'lucide-react';
import { useThemeMode, getThemeLabel, type ThemeMode } from '@/lib/theme/theme-utils';

const themeOrder: ThemeMode[] = ['light', 'pink', 'dark'];
const themeIcon = { light: Sun, pink: Flower2, dark: Moon };

export function ThemeSwitcher() {
  const { theme, setTheme, mounted } = useThemeMode();
  const currentIndex = themeOrder.indexOf(theme);
  const nextTheme = themeOrder[(currentIndex + 1) % themeOrder.length];
  const Icon = themeIcon[theme];

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      disabled={!mounted}
      aria-label={`Current theme: ${getThemeLabel(theme)}. Switch to ${getThemeLabel(nextTheme)} theme.`}
      title={`${getThemeLabel(theme)} theme · switch to ${getThemeLabel(nextTheme)}`}
      className="border-border bg-card/75 text-foreground hover:border-primary/40 hover:bg-card focus-visible:ring-ring group inline-flex h-10 items-center gap-2 rounded-full border px-3 shadow-sm backdrop-blur transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 disabled:cursor-wait"
    >
      <span className="bg-primary/10 text-primary relative flex h-5 w-5 items-center justify-center overflow-hidden rounded-full">
        <Icon
          key={mounted ? theme : 'loading'}
          className="h-3.5 w-3.5 animate-[theme-arrive_260ms_ease-out]"
          aria-hidden="true"
        />
      </span>
      <span className="hidden text-xs font-semibold sm:inline">
        {mounted ? getThemeLabel(theme) : 'Theme'}
      </span>
      <span className="sr-only">Click to cycle White, Pink, and Dark themes</span>
    </button>
  );
}

export function ThemeSelect() {
  const { theme, setTheme, mounted } = useThemeMode();

  if (!mounted) return null;

  return (
    <select
      value={theme}
      onChange={(event) => setTheme(event.target.value as ThemeMode)}
      className="border-input bg-background focus:ring-ring rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2"
      aria-label="Select theme"
    >
      <option value="light">White</option>
      <option value="pink">Pink</option>
      <option value="dark">Dark</option>
    </select>
  );
}
