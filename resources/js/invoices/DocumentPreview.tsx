import { useLanguage } from '@/i18n/language';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const documentWidth = 720;

export function DocumentPreview({ children }: { children: ReactNode }) {
    const { t } = useLanguage();
    const frame = useRef<HTMLDivElement>(null);
    const [zoom, setZoom] = useState<number>();

    useEffect(() => {
        const element = frame.current;
        if (!element) return;

        const fit = () => setZoom(Math.min(1, element.clientWidth / documentWidth));
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return (
        <div ref={frame} className="mx-auto w-full max-w-[720px] overflow-hidden rounded-md border bg-white shadow-sm">
            {zoom ? (
                <div className="mx-auto" style={{ width: documentWidth, zoom }}>
                    {children}
                </div>
            ) : (
                <div
                    role="status"
                    aria-label={t('Menyiapkan dokumen')}
                    className="grid aspect-[210/297] content-start gap-4 p-6"
                >
                    <Skeleton className="h-8 w-2/5" />
                    <Skeleton className="h-4 w-3/5" />
                    <Skeleton className="mt-4 h-28 w-full" />
                </div>
            )}
        </div>
    );
}
