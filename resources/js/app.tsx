import '../css/app.css';
import { createInertiaApp, router } from '@inertiajs/react';
import { FlashNotifications } from '@/components/flash-notifications';
import { NavigationLoading } from '@/components/loading-skeletons';
import { Toaster } from '@/components/ui/sonner';
import { LanguageProvider } from '@/i18n/language';
import type { ReactNode } from 'react';
import { ThemeProvider } from '@/components/theme-provider';

function ApplicationLayout({ children }: { children: ReactNode }) {
    return (
        <LanguageProvider>
            <Toaster />
            <NavigationLoading>
                <FlashNotifications>{children}</FlashNotifications>
            </NavigationLoading>
        </LanguageProvider>
    );
}

void createInertiaApp({
    serverHead: true,
    layout: () => ApplicationLayout,
    withApp: (app) => <ThemeProvider>{app}</ThemeProvider>,
    progress: {
        color: 'var(--primary)',
    },
});

if (import.meta.env.DEV && typeof document !== 'undefined') {
    document.addEventListener('laravel:restarted', (event) => {
        event.preventDefault();
        router.reload();
    });
}
