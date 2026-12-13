import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

const themeStorageKey = 'ruang-situs-theme';
const schemes = 'meta[name="color-scheme"]';
export type Theme = 'light' | 'dark' | 'system';

const ThemeContext = createContext<{ theme: Theme; setTheme: (theme: Theme) => void } | null>(null);

function themePreference(value?: string | null): Theme {
    return value === 'light' || value === 'dark' ? value : 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setThemeState] = useState(() =>
        themePreference(
            typeof document === 'undefined' ? null : document.querySelector<HTMLMetaElement>(schemes)?.content,
        ),
    );

    useEffect(() => {
        const root = document.documentElement;
        const scheme = document.querySelector<HTMLMetaElement>(schemes);
        const system = window.matchMedia('(prefers-color-scheme: dark)');

        function applyTheme() {
            if (scheme) scheme.content = theme === 'system' ? 'light dark' : theme;
            root.classList.toggle('light', theme === 'light');
            root.classList.toggle('dark', theme === 'dark' || (theme === 'system' && system.matches));
        }

        function syncTheme(event: StorageEvent) {
            if (event.key === themeStorageKey || event.key === null) setThemeState(themePreference(event.newValue));
        }

        applyTheme();
        system.addEventListener('change', applyTheme);
        window.addEventListener('storage', syncTheme);
        return () => {
            system.removeEventListener('change', applyTheme);
            window.removeEventListener('storage', syncTheme);
        };
    }, [theme]);

    function setTheme(next: Theme) {
        setThemeState(next);
        try {
            if (next === 'system') localStorage.removeItem(themeStorageKey);
            else localStorage.setItem(themeStorageKey, next);
        } catch {
            // The selected mode still works if browser storage is disabled.
        }
    }

    return <ThemeContext value={{ theme, setTheme }}>{children}</ThemeContext>;
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (!context) throw new Error('useTheme requires ThemeProvider.');
    return context;
}
