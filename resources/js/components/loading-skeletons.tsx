import { useLanguage } from '@/i18n/language';
import { router } from '@inertiajs/react';
import { useEffect, useState, type ReactNode } from 'react';

import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function EmailEditorSkeleton() {
    const { t } = useLanguage();
    return (
        <div role="status" aria-label={t('Memuat editor email')} className="overflow-hidden rounded-md border">
            <div className="flex items-center gap-2 border-b bg-muted/45 px-2 py-2.5">
                {Array.from({ length: 7 }, (_, index) => (
                    <Skeleton key={index} className="size-6" />
                ))}
            </div>
            <div className="grid min-h-48 content-start gap-3 p-3">
                <Skeleton className="h-3 w-[88%]" />
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="mt-3 h-3 w-1/2" />
            </div>
        </div>
    );
}

export function InvoicePreviewSkeleton() {
    const { t } = useLanguage();
    return (
        <div role="status" aria-label={t('Memuat pratinjau invoice')} className="grid gap-2 rounded-md border p-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-44 max-w-full" />
        </div>
    );
}

export function PendingIndicator() {
    return (
        <Skeleton asChild className="inline-block size-3.5 shrink-0 bg-current opacity-25">
            <span />
        </Skeleton>
    );
}

export function NavigationLoading({ children }: { children: ReactNode }) {
    const [loading, setLoading] = useState(false);
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const stop = () => {
            clearTimeout(timer);
            setLoading(false);
        };
        const unsubscribeStart = router.on('start', ({ detail: { visit } }) => {
            if (visit.method !== 'get' || visit.async || visit.only.length || visit.showProgress === false) return;
            clearTimeout(timer);
            timer = setTimeout(() => setLoading(true), 180);
        });
        const unsubscribeFinish = router.on('finish', ({ detail: { visit } }) => {
            if (visit.method === 'get' && !visit.async) stop();
        });
        return () => {
            clearTimeout(timer);
            unsubscribeStart();
            unsubscribeFinish();
        };
    }, []);

    return (
        <>
            <div className="contents" inert={loading}>
                {children}
            </div>
            {loading && <PageSkeleton />}
        </>
    );
}

function PageSkeleton() {
    const { t } = useLanguage();
    return (
        <div role="status" aria-label={t('Memuat halaman')} className="fixed inset-0 z-50 flex min-w-0 bg-background">
            <aside aria-hidden="true" className="hidden w-56 shrink-0 space-y-4 border-r bg-sidebar px-4 py-5 md:block">
                <Skeleton className="mb-9 h-9 w-36" />
                {Array.from({ length: 7 }, (_, index) => (
                    <Skeleton key={index} className="h-7 w-full" />
                ))}
            </aside>
            <div aria-hidden="true" className="min-w-0 flex-1">
                <div className="flex h-14 items-center gap-3 border-b px-4 sm:px-7">
                    <Skeleton className="size-7" />
                    <Skeleton className="h-4 w-28" />
                </div>
                <div className="mx-auto grid max-w-[100rem] gap-5 px-4 py-6 sm:px-7">
                    <div className="grid gap-2">
                        <Skeleton className="h-8 w-52 max-w-full" />
                        <Skeleton className="h-4 w-72 max-w-full" />
                    </div>
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {Array.from({ length: 4 }, (_, index) => (
                            <Skeleton key={index} className="h-24" />
                        ))}
                    </div>
                    <Card>
                        <CardHeader>
                            <Skeleton className="h-5 w-40 max-w-full" />
                        </CardHeader>
                        <CardContent className="grid gap-4">
                            {Array.from({ length: 4 }, (_, index) => (
                                <Skeleton key={index} className="h-8 w-full" />
                            ))}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
