import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import { ArrowRight, CalendarClock, Globe2 } from 'lucide-react';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { Bar, BarChart, BarStack, CartesianGrid, XAxis, YAxis } from 'recharts';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    ChartContainer,
    ChartLegend,
    ChartLegendContent,
    ChartTooltip,
    ChartTooltipContent,
    type ChartConfig,
} from '@/components/ui/chart';
import { PaymentBadge } from './PaymentBadge';
import { formatRupiah, subscriptionsUrl } from './subscription';
import type { DailyProjectCosts, Subscription } from './subscription';

const costChart = {
    domain_price: { label: 'Domain', color: 'var(--chart-1)' },
    hosting_price: { label: 'Hosting', color: 'var(--chart-2)' },
    service_price: { label: 'Jasa', color: 'var(--chart-3)' },
} satisfies ChartConfig;

const costKeys = Object.keys(costChart) as (keyof typeof costChart)[];
const axisAmount = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

export function ProjectOverview({
    subscriptions,
    dailyCosts,
    today,
}: {
    subscriptions: Subscription[];
    dailyCosts: DailyProjectCosts[];
    today: string;
}) {
    const { date, language, t } = useLanguage();
    const axisDate = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const spansYears = dailyCosts[0]?.date.slice(0, 4) !== dailyCosts.at(-1)?.date.slice(0, 4);
    const payments = subscriptions
        .flatMap((project) => {
            const date = project.payment.next_payment_on;
            return date ? [{ project, date, days: differenceInCalendarDays(parseISO(date), parseISO(today)) }] : [];
        })
        .filter(({ days }) => days <= 30)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 4);

    return (
        <div className="mb-6 grid gap-4 @min-[53rem]/main:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Card className="min-w-0">
                <CardHeader>
                    <CardTitle>{t('Komposisi biaya proyek')}</CardTitle>
                    <CardDescription>{t('Biaya per tanggal proyek. Jasa mencakup item tambahan.')}</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col">
                    <ChartContainer
                        config={Object.fromEntries(
                            costKeys.map((key) => [key, { ...costChart[key], label: t(costChart[key].label) }]),
                        )}
                        className="aspect-auto min-h-56 w-full flex-1 sm:min-h-60"
                    >
                        <BarChart
                            accessibilityLayer
                            title={t('Komposisi biaya proyek')}
                            desc="Biaya bertumpuk per tanggal. Gunakan panah kiri atau kanan untuk melihat rincian."
                            data={dailyCosts}
                            margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
                        >
                            <CartesianGrid vertical={false} />
                            <XAxis
                                dataKey="date"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={10}
                                minTickGap={16}
                                interval="preserveStartEnd"
                                tickFormatter={(value: string) =>
                                    spansYears ? date(value) : axisDate.format(new Date(value))
                                }
                            />
                            <YAxis
                                tickLine={false}
                                axisLine={false}
                                width={54}
                                tickCount={4}
                                ticks={
                                    dailyCosts.every((row) => costKeys.every((key) => row[key] === 0)) ? [0] : undefined
                                }
                                allowDecimals={false}
                                domain={[0, (maximum: number) => Math.max(1, maximum)]}
                                tickFormatter={(value: number) => axisAmount.format(value)}
                            />
                            <ChartTooltip
                                cursor={false}
                                content={({ active, payload, label }) => (
                                    <div role="status">
                                        <ChartTooltipContent
                                            active={active}
                                            payload={payload}
                                            label={label}
                                            labelFormatter={(value) => date(String(value))}
                                            formatter={(value, name, item) => (
                                                <div className="flex w-full items-center justify-between gap-4">
                                                    <span className="flex items-center gap-1.5 text-muted-foreground">
                                                        <span
                                                            aria-hidden="true"
                                                            className="size-2 shrink-0 rounded-[2px]"
                                                            style={{ backgroundColor: item.color }}
                                                        />
                                                        {t(
                                                            costChart[name as keyof typeof costChart]?.label ??
                                                                String(name ?? ''),
                                                        )}
                                                    </span>
                                                    <span className="font-medium tabular-nums">
                                                        {formatRupiah(Number(value))}
                                                    </span>
                                                </div>
                                            )}
                                        />
                                    </div>
                                )}
                            />
                            <ChartLegend
                                layout="horizontal"
                                content={<ChartLegendContent className="gap-3 sm:gap-5" />}
                            />
                            <BarStack radius={[8, 8, 0, 0]}>
                                {costKeys.map((key) => (
                                    <Bar key={key} dataKey={key} fill={`var(--color-${key})`} maxBarSize={56} />
                                ))}
                            </BarStack>
                        </BarChart>
                    </ChartContainer>
                </CardContent>
            </Card>
            <Card className="min-w-0">
                <CardHeader className="items-start">
                    <CardTitle>{t('Pembayaran mendatang')}</CardTitle>
                    <CardDescription>{t('Tagihan jatuh tempo dan jadwal 30 hari ke depan.')}</CardDescription>
                    <CardAction>
                        <Button variant="ghost" size="sm" asChild className="-mt-1 -mr-2 text-primary">
                            <Link href={subscriptionsUrl}>
                                {t('Lihat semua')} <ArrowRight />
                            </Link>
                        </Button>
                    </CardAction>
                </CardHeader>
                <CardContent>
                    {payments.length ? (
                        <ul className="divide-y">
                            {payments.map(({ project, date: itemDate, days }) => (
                                <li
                                    key={project.id}
                                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5 first:pt-0 last:pb-0"
                                >
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted">
                                            <Globe2 aria-hidden="true" className="size-4 text-muted-foreground" />
                                        </span>
                                        <div className="min-w-0">
                                            <Link
                                                href={`${subscriptionsUrl}/${project.id}`}
                                                className="text-sm font-medium wrap-anywhere hover:text-primary hover:underline"
                                            >
                                                {project.project_name}
                                            </Link>
                                            <p className="text-xs wrap-anywhere text-muted-foreground">
                                                {project.domain}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="grid justify-items-end gap-1">
                                        <span className="text-sm font-semibold tabular-nums">
                                            {formatRupiah(project.payment.next_payment_amount)}
                                        </span>
                                        {days <= 0 ? (
                                            <PaymentBadge status={project.payment.status} />
                                        ) : (
                                            <Badge variant="secondary" className="bg-primary-subtle text-primary">
                                                {t('{0} hari lagi', String(days))}
                                            </Badge>
                                        )}
                                        <time dateTime={itemDate} className="text-xs text-muted-foreground">
                                            {date(itemDate)}
                                        </time>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="grid min-h-32 place-content-center justify-items-center gap-2 rounded-lg border border-dashed bg-muted/40 px-3 text-center text-sm text-muted-foreground">
                            <CalendarClock aria-hidden="true" className="size-5" />
                            {t('Tidak ada pembayaran mendatang.')}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
