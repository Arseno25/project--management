import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import { Calculator, ExternalLink, FilePlus, Pencil } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { StickySummary } from '@/components/sticky-summary';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DeleteSubscription } from '../../subscriptions/DeleteSubscription';
import { CostSummary } from '../../subscriptions/CostSummary';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { PaymentSchedule } from '../../subscriptions/PaymentSchedule';
import { RecurringInvoiceSchedule } from '../../subscriptions/RecurringInvoiceSchedule';
import { PaymentBadge } from '../../subscriptions/PaymentBadge';
import { formatRupiah, subscriptionsUrl } from '../../subscriptions/subscription';
import { clientsUrl, financeUrl } from '../../business/data';
import type { Subscription } from '../../subscriptions/subscription';

export default function Show({
    subscription,
    manages_payment: managesPayment,
    invoice_path: invoicePath,
    canEdit,
}: {
    subscription: Subscription;
    manages_payment: boolean;
    invoice_path: string | null;
    canEdit: boolean;
}) {
    const { date, period, t } = useLanguage();
    const url = `${subscriptionsUrl}/${subscription.id}`;
    const { live_on: liveOn, payment, operating_cost: cost } = subscription;
    const margin = cost === null ? null : subscription.total - cost;
    const domain = /^[a-z0-9.-]+\.[a-z0-9-]+$/i.test(subscription.domain) ? (
        <a
            href={`https://${subscription.domain}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-primary hover:underline"
        >
            <span className="wrap-anywhere">{subscription.domain}</span>
            <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
        </a>
    ) : (
        subscription.domain
    );
    const details = [
        { label: t('Nama proyek'), value: subscription.project_name },
        {
            label: t('Nama klien'),
            value: subscription.client_id ? (
                <Link href={`${clientsUrl}/${subscription.client_id}`} className="text-primary hover:underline">
                    {subscription.client_name}
                </Link>
            ) : (
                subscription.client_name
            ),
        },
        { label: 'Domain', value: domain },
        { label: 'Hosting', value: subscription.hosting },
        { label: t('Durasi langganan'), value: period(subscription.period_months) },
        { label: t('Mulai live'), value: date(liveOn) },
    ];

    return (
        <WorkspaceLayout title={subscription.project_name}>
            <BackLink />
            <PageHeading
                title={subscription.project_name}
                description={`${subscription.domain} · ${subscription.client_name}`}
                badge={!managesPayment && <PaymentBadge status={payment.status} />}
                actions={
                    canEdit && (
                        <>
                            <DeleteSubscription id={subscription.id} name={subscription.project_name} />
                            <Button variant="outline" asChild>
                                <Link href={`${url}/edit`}>
                                    <Pencil /> {t('Edit langganan')}
                                </Link>
                            </Button>
                            <Button asChild>
                                <Link href={`${url}/invoices/create`}>
                                    <FilePlus /> {t('Buat invoice')}
                                </Link>
                            </Button>
                        </>
                    )
                }
            />
            <div className="grid items-start gap-5 @min-[47rem]/main:grid-cols-[minmax(0,1fr)_19rem] @min-[60rem]/main:grid-cols-[minmax(0,1fr)_21rem]">
                <div className="grid min-w-0 gap-5">
                    <Card>
                        <CardHeader>
                            <CardTitle>{t('Informasi proyek')}</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <dl className="divide-y">
                                {details.map(({ label, value }) => (
                                    <div
                                        key={label}
                                        className="grid gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)]"
                                    >
                                        <dt className="text-sm text-muted-foreground">{label}</dt>
                                        <dd className="text-sm font-semibold wrap-anywhere">{value}</dd>
                                    </div>
                                ))}
                            </dl>
                        </CardContent>
                    </Card>
                    {managesPayment ? (
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('Pembayaran langganan')}</CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-3">
                                <p className="text-sm text-muted-foreground">
                                    {t('Pembayaran periode ini mengikuti saldo invoice.')}
                                </p>
                                {invoicePath && (
                                    <Button asChild variant="outline" className="justify-self-start">
                                        <Link href={invoicePath}>{t('Lihat saldo invoice')}</Link>
                                    </Button>
                                )}
                            </CardContent>
                        </Card>
                    ) : (
                        <PaymentSchedule subscription={subscription} />
                    )}
                    {canEdit && <RecurringInvoiceSchedule subscription={subscription} />}
                </div>
                <StickySummary>
                    <CostSummary
                        costs={subscription}
                        extraCharges={subscription.extra_charges ?? []}
                        total={subscription.total}
                        periodMonths={subscription.period_months}
                    />
                    <Card className="gap-3">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Calculator aria-hidden="true" className="size-4 text-primary" />{' '}
                                {t('Estimasi laba rugi')}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-3">
                            {cost !== null && margin !== null ? (
                                <dl className="grid gap-2 text-sm">
                                    <div className="flex flex-wrap justify-between gap-2">
                                        <dt className="text-muted-foreground">{t('Modal per periode')}</dt>
                                        <dd className="font-medium tabular-nums">{formatRupiah(cost)}</dd>
                                    </div>
                                    <div className="flex flex-wrap justify-between gap-2 border-t pt-2">
                                        <dt className="font-medium">
                                            {margin < 0 ? t('Rugi') : t('Laba')} {t('per periode')}
                                        </dt>
                                        <dd
                                            className={`font-semibold tabular-nums ${margin < 0 ? 'text-destructive' : 'text-success'}`}
                                        >
                                            {formatRupiah(margin)}
                                        </dd>
                                    </div>
                                </dl>
                            ) : (
                                <p className="text-sm text-muted-foreground">
                                    <Link className="font-medium text-primary hover:underline" href={`${url}/edit`}>
                                        {t('Lengkapi modal')}
                                    </Link>{' '}
                                    {t('untuk menghitung margin.')}
                                </p>
                            )}
                            <Button variant="outline" size="sm" className="justify-self-start" asChild>
                                <Link href={financeUrl}>{t('Lihat laporan')}</Link>
                            </Button>
                        </CardContent>
                    </Card>
                </StickySummary>
            </div>
        </WorkspaceLayout>
    );
}
