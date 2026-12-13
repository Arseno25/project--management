import { LanguagePicker } from '@/i18n/LanguagePicker';
import { useLanguage } from '@/i18n/language';
import { Head, useForm } from '@inertiajs/react';
import { CreditCard, Download, Printer } from 'lucide-react';

import { BrandMark } from '@/components/brand-mark';
import { StatCard } from '@/components/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { InvoiceBalance } from '../../invoices/InvoiceActivity';
import { paymentStatus, type InvoicePayment } from '../../invoices/invoice';
import { formatRupiah } from '../../subscriptions/subscription';

type Details = {
    number: string;
    title: string;
    client: string;
    sender: string;
    due_on: string | null;
    total: number;
    payment_methods: InvoicePayment[] | null;
    payment_note: string | null;
};
type Receipt = { id: number; amount: number; recorded_on: string; method: string };

export default function Portal({
    details,
    balance,
    receipts,
    token,
    can_pay: canPay,
}: {
    details: Details;
    balance: InvoiceBalance;
    receipts: Receipt[];
    token: string;
    can_pay: boolean;
}) {
    const { date, t } = useLanguage();
    const checkout = useForm<{ payment: string }>({ payment: '' });
    return (
        <main className="mx-auto grid min-h-svh w-full max-w-4xl content-start gap-5 px-4 py-8 sm:px-8 print:max-w-none print:p-0">
            <Head title={t('{0} · Tagihan', String(details.number))}>
                <meta name="referrer" content="no-referrer" />
                <meta name="robots" content="noindex,nofollow" />
            </Head>
            <header className="flex items-center gap-3">
                <BrandMark />
                <div>
                    <p className="font-semibold wrap-anywhere">{details.sender}</p>
                    <p className="text-sm text-muted-foreground">{t('Tagihan klien')}</p>
                </div>
                <div className="ml-auto print:hidden">
                    <LanguagePicker compact />
                </div>
            </header>
            <Card>
                <CardHeader>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-2xl font-semibold tracking-tight">{details.number}</h1>
                        <Badge variant="secondary">{t(paymentStatus(balance.remaining, balance.cash_paid))}</Badge>
                    </div>
                    <CardDescription>
                        {details.title} · {details.client}
                    </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                    {details.due_on && (
                        <p className="text-sm">
                            {t('Jatuh tempo')}{' '}
                            <time dateTime={details.due_on} className="font-medium">
                                {date(details.due_on)}
                            </time>
                        </p>
                    )}
                    <div className="grid gap-3 sm:grid-cols-3">
                        <StatCard icon={CreditCard} title={t('Total invoice')} value={formatRupiah(details.total)} />
                        <StatCard icon={CreditCard} title={t('Pembayaran')} value={formatRupiah(balance.paid)} />
                        <StatCard icon={CreditCard} title={t('Sisa tagihan')} value={formatRupiah(balance.remaining)} />
                    </div>
                    <div className="flex flex-wrap gap-2 print:hidden">
                        <Button variant="outline" asChild>
                            <a href={`/tagihan/${token}/pdf`}>
                                <Download /> {t('Unduh PDF invoice')}
                            </a>
                        </Button>
                        {canPay && (
                            <Button
                                disabled={checkout.processing}
                                onClick={() => checkout.post(`/tagihan/${token}/checkout`)}
                            >
                                <CreditCard /> {checkout.processing ? t('Menyiapkan pembayaran…') : t('Bayar online')}
                            </Button>
                        )}
                    </div>
                    {checkout.errors.payment && (
                        <p aria-live="polite" className="text-sm text-destructive">
                            {t(checkout.errors.payment)}
                        </p>
                    )}
                </CardContent>
            </Card>
            {balance.remaining > 0 && ((details.payment_methods?.length ?? 0) > 0 || details.payment_note) && (
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Instruksi pembayaran')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {details.payment_methods?.map((method, index) => (
                            <div className="text-sm wrap-anywhere" key={index}>
                                <p className="font-medium">
                                    {[method.method, method.provider].filter(Boolean).join(' · ')}
                                </p>
                                <p>{[method.account, method.holder].filter(Boolean).join(' · ')}</p>
                            </div>
                        ))}
                        {details.payment_note && (
                            <p className="text-sm whitespace-pre-wrap wrap-anywhere text-muted-foreground">
                                {details.payment_note}
                            </p>
                        )}
                    </CardContent>
                </Card>
            )}
            <Card>
                <CardHeader>
                    <CardTitle>{t('Kuitansi pembayaran')}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                    {receipts.length ? (
                        <>
                            <ul className="divide-y">
                                {receipts.map((receipt) => (
                                    <li
                                        key={receipt.id}
                                        className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0"
                                    >
                                        <div>
                                            <p className="text-sm font-medium">KWT-{receipt.id}</p>
                                            <p className="text-xs text-muted-foreground">{date(receipt.recorded_on)}</p>
                                        </div>
                                        <p className="font-semibold tabular-nums">{formatRupiah(receipt.amount)}</p>
                                    </li>
                                ))}
                            </ul>
                            <Button
                                variant="outline"
                                className="justify-self-start print:hidden"
                                onClick={() => window.print()}
                            >
                                <Printer /> {t('Cetak riwayat pembayaran')}
                            </Button>
                        </>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t('Belum ada pembayaran tercatat.')}</p>
                    )}
                </CardContent>
            </Card>
        </main>
    );
}
