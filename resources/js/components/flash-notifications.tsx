import { useLanguage } from '@/i18n/language';
import { usePage } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';

export function FlashNotifications({ children }: { children: ReactNode }) {
    const { t } = useLanguage();
    const { flash } = usePage();
    const previous = useRef<typeof flash>(null);

    useEffect(() => {
        if (previous.current === flash) return;
        previous.current = flash;

        if (typeof flash.message === 'string') toast.success(t(flash.message));
        if (typeof flash.warning === 'string') toast.warning(t(flash.warning), { duration: Infinity });
    }, [flash, t]);

    return children;
}
