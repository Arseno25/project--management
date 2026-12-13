import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { ArrowDownUp, Banknote, Calculator, ReceiptText } from 'lucide-react';

import { FormField } from '@/components/form-field';
import { StatCard, StatGrid } from '@/components/stat-card';
import { Badge } from '@/components/ui/badge';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { financeUrl } from '../../business/data';
import { formatRupiah, subscriptionsUrl } from '../../subscriptions/subscription';

interface Totals {
    revenue: number;
    cost: number;
    margin: number | null;
    incomplete: number;
}
interface Entry {
    subscription_id: number | null;
    project_name: string;
    client_name: string;
    revenue: number;
    cost: number | null;
}
interface Receipt extends Entry {
    id: number;
    period: number;
    recorded_on: string;
}
interface Estimate extends Entry {
    subscription_id: number;
    period_months: number;
}

export default function Finance({
    receipts,
    actual,
    estimates,
    projected,
    from,
    to,
}: {
    receipts: Receipt[];
    actual: Totals;
    estimates: Estimate[];
    projected: Totals;
    from: string;
    to: string;
}) {
    const { t } = useLanguage();
    const range = useForm({ from, to });

    return (
        <WorkspaceLayout title={t('Laba rugi')}>
            <PageHeading
                title={t('Laba rugi')}
                description={t('Pantau hasil pembayaran tercatat dan margin setiap langganan.')}
            />
            <Tabs defaultValue="actual" className="gap-4">
                <TabsList className="grid w-full grid-cols-2 sm:w-fit pointer-coarse:min-h-[3.25rem]">
                    <TabsTrigger value="actual">
                        <ReceiptText /> {t('Pembayaran tercatat')}
                    </TabsTrigger>
                    <TabsTrigger value="estimate">
                        <Calculator /> {t('Estimasi proyek')}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="actual" className="grid gap-4">
                    <Card className="py-4">
                        <CardContent>
                            <form
                                className="grid items-end gap-3 @min-[36rem]/main:grid-cols-[minmax(0,12rem)_minmax(0,12rem)_auto] @min-[36rem]/main:justify-start"
                                onSubmit={(event) => {
                                    event.preventDefault();
                                    range.get(financeUrl, { preserveState: true, preserveScroll: true });
                                }}
                            >
                                <FormField name="finance-from" label={t('Dari tanggal')}>
                                    <Input
                                        type="date"
                                        id="finance-from"
                                        max={range.data.to || undefined}
                                        value={range.data.from}
                                        onChange={(event) => range.setData('from', event.target.value)}
                                    />
                                </FormField>
                                <FormField name="finance-to" label={t('Sampai tanggal')}>
                                    <Input
                                        type="date"
                                        id="finance-to"
                                        min={range.data.from || undefined}
                                        value={range.data.to}
                                        onChange={(event) => range.setData('to', event.target.value)}
                                    />
                                </FormField>
                                <Button type="submit" variant="outline" disabled={range.processing}>
                                    {range.processing && <PendingIndicator />}
                                    {t('Terapkan periode')}
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                    <Results totals={actual} subject="pembayaran" />
                    <EntryTable entries={receipts} estimate={false} filterKey={JSON.stringify([from, to])} />
                </TabsContent>
                <TabsContent value="estimate" className="grid gap-4">
                    <p className="text-sm text-muted-foreground">
                        {t('Setiap proyek dihitung untuk satu periode langganannya. Durasi dapat berbeda antarproyek.')}
                    </p>
                    <Results totals={projected} subject="proyek" />
                    <EntryTable entries={estimates} estimate />
                </TabsContent>
            </Tabs>
        </WorkspaceLayout>
    );
}

function Results({ totals, subject }: { totals: Totals; subject: string }) {
    const { t } = useLanguage();
    return (
        <section aria-label={t('Ringkasan laba rugi')} className="grid gap-3">
            <StatGrid>
                <StatCard title={t('Pendapatan')} value={formatRupiah(totals.revenue)} icon={Banknote} />
                <StatCard
                    title={t('Modal tercatat')}
                    value={totals.margin === null ? '—' : formatRupiah(totals.cost)}
                    icon={Calculator}
                />
                <StatCard
                    title={totals.margin !== null && totals.margin < 0 ? t('Rugi') : t('Laba bersih')}
                    value={totals.margin === null ? '—' : formatRupiah(totals.margin)}
                    icon={ArrowDownUp}
                />
            </StatGrid>
            {totals.incomplete > 0 && (
                <p className="text-sm text-muted-foreground">
                    {totals.incomplete} {subject} {t('belum memiliki modal lengkap. Laba dihitung dari')} {subject}{' '}
                    {t('dengan modal lengkap.')}
                </p>
            )}
        </section>
    );
}

function EntryTable({
    entries,
    estimate,
    filterKey,
}: {
    entries: (Receipt | Estimate)[];
    estimate: boolean;
    filterKey?: string;
}) {
    const { date, period, t } = useLanguage();
    return (
        <Card className="min-w-0 overflow-hidden py-0">
            <CardContent className="px-0">
                {entries.length ? (
                    <PaginatedTable
                        rows={entries}
                        filterKey={filterKey}
                        scrollLabel={t('Gulir laporan laba rugi')}
                        aria-label={estimate ? t('Estimasi laba proyek') : t('Riwayat pembayaran')}
                    >
                        {(pageRows) => (
                            <>
                                <TableHeader className="bg-muted/70">
                                    <TableRow>
                                        <TableHead className="pl-4">{t('Proyek / Klien')}</TableHead>
                                        <TableHead className="hidden @min-[36rem]/main:table-cell">
                                            {t('Periode')}
                                        </TableHead>
                                        <TableHead className="hidden text-right @min-[36rem]/main:table-cell">
                                            {t('Pendapatan')}
                                        </TableHead>
                                        <TableHead className="hidden text-right @min-[36rem]/main:table-cell">
                                            {t('Modal')}
                                        </TableHead>
                                        <TableHead className="pr-4 text-right">{t('Laba atau rugi')}</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {pageRows.map((entry) => {
                                        const href =
                                            entry.subscription_id === null
                                                ? null
                                                : `${subscriptionsUrl}/${entry.subscription_id}`;
                                        const duration =
                                            'period_months' in entry
                                                ? period(entry.period_months)
                                                : date(entry.recorded_on);
                                        return (
                                            <TableRow key={'id' in entry ? entry.id : entry.subscription_id}>
                                                <TableCell className="max-w-64 py-3 pl-4 whitespace-normal @min-[36rem]/main:min-w-36">
                                                    {href ? (
                                                        <Link
                                                            href={href}
                                                            className="font-semibold wrap-anywhere hover:text-primary hover:underline"
                                                        >
                                                            {entry.project_name}
                                                        </Link>
                                                    ) : (
                                                        <span className="font-semibold wrap-anywhere">
                                                            {entry.project_name}
                                                        </span>
                                                    )}
                                                    <p className="text-xs wrap-anywhere text-muted-foreground">
                                                        {entry.client_name}
                                                    </p>
                                                    <div className="mt-2 grid gap-0.5 text-xs text-muted-foreground @min-[36rem]/main:hidden">
                                                        <p>{duration}</p>
                                                        <p>
                                                            {t('Pendapatan')}{' '}
                                                            <span className="font-medium tabular-nums">
                                                                {formatRupiah(entry.revenue)}
                                                            </span>
                                                        </p>
                                                        <p>
                                                            {t('Modal')}{' '}
                                                            <span className="font-medium tabular-nums">
                                                                {entry.cost === null ? '—' : formatRupiah(entry.cost)}
                                                            </span>
                                                        </p>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="hidden @min-[36rem]/main:table-cell">
                                                    {'period_months' in entry ? (
                                                        period(entry.period_months)
                                                    ) : (
                                                        <>
                                                            <time dateTime={entry.recorded_on}>
                                                                {date(entry.recorded_on)}
                                                            </time>
                                                            <p className="text-xs text-muted-foreground">
                                                                {t('Pembayaran ke-')}
                                                                {entry.period}
                                                            </p>
                                                        </>
                                                    )}
                                                </TableCell>
                                                <TableCell className="hidden text-right tabular-nums @min-[36rem]/main:table-cell">
                                                    {formatRupiah(entry.revenue)}
                                                </TableCell>
                                                <TableCell className="hidden text-right tabular-nums @min-[36rem]/main:table-cell">
                                                    {entry.cost === null ? '—' : formatRupiah(entry.cost)}
                                                </TableCell>
                                                <TableCell className="pr-4 text-right">
                                                    {entry.cost === null ? (
                                                        <Badge
                                                            variant="outline"
                                                            className="h-auto max-w-26 text-left whitespace-normal @min-[36rem]/main:max-w-none"
                                                        >
                                                            {t('Modal belum lengkap')}
                                                        </Badge>
                                                    ) : (
                                                        <span
                                                            className={`font-semibold tabular-nums ${entry.revenue < entry.cost ? 'text-destructive' : 'text-success'}`}
                                                        >
                                                            {formatRupiah(entry.revenue - entry.cost)}
                                                        </span>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })}
                                </TableBody>
                            </>
                        )}
                    </PaginatedTable>
                ) : (
                    <div className="grid justify-items-center gap-2 px-4 py-9 text-center">
                        <ReceiptText aria-hidden="true" className="size-6 text-muted-foreground" />
                        <p className="font-semibold">
                            {estimate ? t('Belum ada proyek') : t('Belum ada pembayaran di periode ini')}
                        </p>
                        <p className="text-sm text-muted-foreground">
                            {estimate
                                ? t('Tambah langganan untuk melihat estimasi.')
                                : t('Pembayaran masuk ke laporan saat dicatat di detail langganan.')}
                        </p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
