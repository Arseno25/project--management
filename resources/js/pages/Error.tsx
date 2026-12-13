import { useLanguage } from '@/i18n/language';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';

import { BrandMark } from '@/components/brand-mark';
import { Button } from '@/components/ui/button';

export default function Error({ error }: { error: { status: number; message: string } }) {
    const { t } = useLanguage();
    const missing = error.status === 404;

    return (
        <main className="grid min-h-svh place-items-center bg-background px-4 py-10 text-center">
            <Head title={t('{0} · Ruang Situs', String(error.status))} />
            <div className="grid max-w-md justify-items-center gap-4">
                <div className="flex items-center gap-2 font-semibold">
                    <BrandMark /> Ruang Situs
                </div>
                <span
                    aria-hidden="true"
                    className="mt-1 text-7xl leading-none font-semibold tracking-tight text-primary tabular-nums"
                >
                    {error.status}
                </span>
                <h1 className="text-2xl font-semibold tracking-tight">
                    {missing ? t('Halaman tidak ditemukan') : t(error.message)}
                </h1>
                {missing && (
                    <p className="text-sm text-muted-foreground">
                        {t('Halaman yang kamu cari mungkin telah dipindahkan atau tidak tersedia.')}
                    </p>
                )}
                <Button asChild className="mt-2">
                    <Link href="/">
                        <ArrowLeft aria-hidden="true" /> {t('Kembali ke ringkasan')}
                    </Link>
                </Button>
            </div>
        </main>
    );
}
