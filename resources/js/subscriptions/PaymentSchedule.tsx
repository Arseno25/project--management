import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { CalendarClock, CheckCircle2, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

import { PaymentBadge } from './PaymentBadge';
import { DangerConfirmation } from '@/components/danger-confirmation';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatRupiah, subscriptionsUrl } from './subscription';
import type { Subscription } from './subscription';

export function PaymentSchedule({ subscription }: { subscription: Subscription }) {
    const { date, period, t } = useLanguage();
    const form = useForm({
        previous_periods: subscription.paid_periods,
        paid_periods: subscription.paid_periods,
        period_months: subscription.period_months,
    });
    const { status, next_payment_on, renewal_on, next_payment_amount } = subscription.payment;
    const url = `${subscriptionsUrl}/${subscription.id}`;

    function recordChange(paidPeriods: number) {
        form.transform(() => ({
            previous_periods: subscription.paid_periods,
            paid_periods: paidPeriods,
            period_months: subscription.period_months,
        }));
        form.patch(`${url}/payment`, {
            preserveScroll: true,
            onError: (errors) => {
                toast.error(t('Pembayaran gagal diperbarui.'), {
                    id: `subscription-payment-${subscription.id}`,
                    description: errors.paid_periods ?? errors.previous_periods ?? errors.period_months,
                    duration: Infinity,
                });
            },
        });
    }

    return (
        <Card className="@container">
            <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{t('Pembayaran proyek')}</CardTitle>
                    <PaymentBadge status={status} />
                </div>
                <CardDescription>
                    {subscription.paid_periods} {t('periode sudah lunas')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
                {subscription.live_on && (
                    <ol aria-label={t('Linimasa pembayaran')} className="space-y-2.5">
                        <li className="flex items-center gap-3 rounded-lg border p-3">
                            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-subtle text-primary">
                                <CheckCircle2 aria-hidden="true" className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-medium">{t('Website mulai live')}</p>
                                <p className="text-xs text-muted-foreground">{date(subscription.live_on)}</p>
                            </div>
                        </li>
                        <li className="flex items-center gap-3 rounded-lg border p-3">
                            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                                <CalendarClock aria-hidden="true" className="size-4" />
                            </span>
                            <div>
                                <p className="text-sm font-medium">
                                    {subscription.paid_periods ? t('Pembayaran berikutnya') : t('Pembayaran pertama')}
                                </p>
                                <p className="text-xs text-muted-foreground">{date(next_payment_on)}</p>
                            </div>
                            <span className="ml-auto min-w-0 text-right text-sm font-semibold wrap-anywhere tabular-nums">
                                {formatRupiah(next_payment_amount)}
                            </span>
                        </li>
                    </ol>
                )}
                <dl className="grid gap-4 rounded-lg bg-muted/60 p-3 text-sm @min-[23rem]:grid-cols-3">
                    <div>
                        <dt className="text-muted-foreground">{t('Durasi langganan')}</dt>
                        <dd className="mt-1 font-medium">{period(subscription.period_months)}</dd>
                    </div>
                    <div>
                        <dt className="text-muted-foreground">{t('Nominal per periode')}</dt>
                        <dd className="mt-1 font-semibold wrap-anywhere tabular-nums">
                            {formatRupiah(next_payment_amount)}
                        </dd>
                    </div>
                    {renewal_on && renewal_on !== next_payment_on && (
                        <div>
                            <dt className="text-muted-foreground">{t('Perpanjangan pertama')}</dt>
                            <dd className="mt-1 font-medium">{date(renewal_on)}</dd>
                        </div>
                    )}
                </dl>
                {!subscription.live_on && (
                    <p className="text-sm text-muted-foreground">
                        <Link href={`${url}/edit`} className="font-medium text-primary underline underline-offset-4">
                            {t('Isi tanggal mulai live')}
                        </Link>{' '}
                        {t('untuk menghitung jadwal.')}
                    </p>
                )}
                <div className="flex flex-wrap gap-2 border-t pt-4">
                    <Button
                        type="button"
                        size="sm"
                        disabled={form.processing || subscription.paid_periods >= 100}
                        onClick={() => recordChange(subscription.paid_periods + 1)}
                    >
                        {form.processing ? <PendingIndicator /> : <CheckCircle2 aria-hidden="true" />}
                        {subscription.paid_periods ? t('Catat pembayaran berikutnya') : t('Tandai lunas')}
                    </Button>
                    {subscription.paid_periods > 0 && (
                        <DangerConfirmation
                            title={t('Batalkan pembayaran terakhir?')}
                            description={t(
                                'Satu pembayaran akan dikurangi. Jadwal berikutnya dan laporan laba rugi akan menyesuaikan.',
                            )}
                            confirmLabel={t('Batalkan pembayaran')}
                            onConfirm={() => recordChange(subscription.paid_periods - 1)}
                            trigger={
                                <Button type="button" size="sm" variant="destructive" disabled={form.processing}>
                                    {form.processing ? <PendingIndicator /> : <RotateCcw aria-hidden="true" />}{' '}
                                    {t('Koreksi pembayaran terakhir')}
                                </Button>
                            }
                        />
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
