import { useEffect, useState } from 'react';

export type WebThemeMode = 'light' | 'dark';

/**
 * Keeps the web background clean white ('light') by default;
 * users can still toggle Dark Mode manually via the Header switch.
 */
export function useThemeMode() {
  const [theme, setTheme] = useState<WebThemeMode>('light');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return { theme, setTheme, toggleTheme };
}
