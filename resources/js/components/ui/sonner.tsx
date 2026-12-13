import { useLanguage } from '@/i18n/language';
import { CircleCheck, Info, OctagonX, TriangleAlert, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

import { useTheme } from '@/components/theme-provider';
import { Skeleton } from '@/components/ui/skeleton';

export function Toaster() {
    const { t } = useLanguage();
    const { theme } = useTheme();

    return (
        <Sonner
            theme={theme}
            className="toaster group font-sans!"
            containerAriaLabel={t('Notifikasi')}
            position="bottom-right"
            offset={24}
            mobileOffset={12}
            visibleToasts={3}
            duration={5000}
            closeButton
            icons={{
                success: <CircleCheck aria-hidden="true" className="size-4 text-success" />,
                info: <Info aria-hidden="true" className="size-4 text-primary" />,
                warning: <TriangleAlert aria-hidden="true" className="size-4 text-warning" />,
                error: <OctagonX aria-hidden="true" className="size-4 text-destructive" />,
                loading: (
                    <Skeleton asChild className="size-4 bg-primary/25">
                        <span />
                    </Skeleton>
                ),
                close: <X aria-hidden="true" className="size-3.5" />,
            }}
            style={
                {
                    '--normal-bg': 'var(--popover)',
                    '--normal-text': 'var(--popover-foreground)',
                    '--normal-border': 'var(--border)',
                    '--border-radius': 'var(--radius)',
                } as CSSProperties
            }
            toastOptions={{
                closeButtonAriaLabel: t('Tutup notifikasi'),
                classNames: {
                    toast: 'gap-3! pr-11! shadow-md!',
                    title: 'text-sm! leading-snug! font-semibold! wrap-anywhere',
                    description: 'text-xs! leading-relaxed! wrap-anywhere text-muted-foreground!',
                    closeButton:
                        'inset-y-0! right-2! left-auto! my-auto size-7! transform-none! rounded-md! border-0! text-muted-foreground! hover:bg-muted! focus-visible:ring-2! focus-visible:ring-ring!',
                },
            }}
        />
    );
}
