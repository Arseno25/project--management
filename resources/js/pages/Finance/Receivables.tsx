import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import { CalendarClock, Download, FileText, ListFilter, RotateCcw, Wallet } from 'lucide-react';
import { useRef, useState } from 'react';

import { ChoiceSelect } from '@/components/choice-select';
import { ListEmptyState } from '@/components/list-empty-state';
import { StatCard, StatGrid } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';

import { invoiceLabel, invoiceOverdue, invoicesUrl, type InvoiceSummary } from '../../invoices/invoice';
import { InvoiceStatusBadge, invoiceStatus } from '../../invoices/InvoiceActivity';
import { formatRupiah } from '../../subscriptions/subscription';

export default function Receivables({
    invoices,
    aging,
    today,
    canRecord,
}: {
    invoices: InvoiceSummary[];
    aging: number[];
    today: string;
    canRecord: boolean;
}) {
    const { date, t } = useLanguage();
    const [client, setClient] = useState('all');
    const [status, setStatus] = useState('all');
    const clientFilter = useRef<HTMLButtonElement>(null);
    const hasInvoices = invoices.length > 0;
    const clients = [
        ...new Map(
            invoices.map((invoice) => [
                String(invoice.client_id ?? invoice.project.client_name),
                invoice.project.client_name,
            ]),
        ).entries(),
    ].sort(([, a], [, b]) => a.localeCompare(b, 'id'));
    const filtered = invoices.filter(
        (invoice) =>
            (client === 'all' || client === `client:${invoice.client_id ?? invoice.project.client_name}`) &&
            (status === 'all' ||
                status === invoiceStatus(invoice) ||
                (status === 'Terlambat' && invoiceOverdue(invoice, today))),
    );
    return (
        <WorkspaceLayout title={t('Piutang')}>
            <PageHeading
                title={t('Piutang')}
                description={t('Lihat DP dan sisa tagihan yang masih harus dibayar klien.')}
                actions={
                    <>
                        <Button asChild variant="outline">
                            <Link href="/finance/invoice-payments">{t('Transaksi invoice')}</Link>
                        </Button>
                        {canRecord && (
                            <Button asChild variant="outline">
                                <Link href="/finance/bank-import">{t('Impor mutasi')}</Link>
                            </Button>
                        )}
                        <Button asChild>
                            <a href="/invoices/receivables.csv">
                                <Download /> {t('Ekspor semua piutang')}
                            </a>
                        </Button>
                    </>
                }
            />
            <StatGrid aria-label={t('Umur piutang')} className="mb-6">
                {['Belum jatuh tempo', 'Terlambat 1–30 hari', 'Terlambat 31–60 hari', 'Terlambat 61+ hari'].map(
                    (title, index) => (
                        <StatCard
                            key={title}
                            title={t(title)}
                            value={formatRupiah(aging[index] ?? 0)}
                            icon={index === 0 ? Wallet : CalendarClock}
                        />
                    ),
                )}
            </StatGrid>
            <Card>
                <CardHeader>
                    <CardTitle>{t('Invoice belum lunas')}</CardTitle>
                </CardHeader>
                {hasInvoices && (
                    <CardContent className="flex flex-wrap gap-2">
                        <ChoiceSelect
                            ref={clientFilter}
                            aria-label={t('Filter klien piutang')}
                            value={client}
                            onValueChange={setClient}
                        >
                            <SelectItem value="all">{t('Semua klien')}</SelectItem>
                            {clients.map(([id, name]) => (
                                <SelectItem key={id} value={`client:${id}`}>
                                    {name}
                                </SelectItem>
                            ))}
                        </ChoiceSelect>
                        <ChoiceSelect aria-label={t('Filter status piutang')} value={status} onValueChange={setStatus}>
                            <SelectItem value="all">{t('Semua status')}</SelectItem>
                            {['Belum DP', 'Sudah DP', 'Terlambat'].map((label) => (
                                <SelectItem key={label} value={label}>
                                    {t(label)}
                                </SelectItem>
                            ))}
                        </ChoiceSelect>
                    </CardContent>
                )}
                {filtered.length ? (
                    <CardContent>
                        <PaginatedTable
                            rows={filtered}
                            filterKey={JSON.stringify([client, status])}
                            aria-label={t('Invoice belum lunas')}
                            scrollLabel={t('Gulir daftar piutang')}
                        >
                            {(pageRows) => (
                                <>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Invoice</TableHead>
                                            <TableHead>{t('Klien')}</TableHead>
                                            <TableHead>{t('Jatuh tempo')}</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="text-right">{t('Sudah dibayar')}</TableHead>
                                            <TableHead className="text-right">{t('Sisa tagihan')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pageRows.map((invoice) => (
                                            <TableRow key={invoice.id}>
                                                <TableCell>
                                                    <Link
                                                        className="font-semibold text-primary underline-offset-4 hover:underline"
                                                        href={`/invoices/${invoice.id}`}
                                                    >
                                                        {t(invoiceLabel(invoice))}
                                                    </Link>
                                                </TableCell>
                                                <TableCell className="whitespace-normal">
                                                    {invoice.project.client_name}
                                                </TableCell>
                                                <TableCell>{invoice.due_on ? date(invoice.due_on) : '—'}</TableCell>
                                                <TableCell>
                                                    <div className="flex flex-wrap gap-1">
                                                        <InvoiceStatusBadge label={invoiceStatus(invoice)} />
                                                        {invoiceOverdue(invoice, today) && (
                                                            <InvoiceStatusBadge label="Terlambat" />
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums">
                                                    {formatRupiah(invoice.cash_paid)}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums">
                                                    {formatRupiah(invoice.remaining)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </>
                            )}
                        </PaginatedTable>
                    </CardContent>
                ) : (
                    <ListEmptyState
                        icon={hasInvoices ? ListFilter : FileText}
                        title={hasInvoices ? t('Tidak ada hasil') : t('Belum ada piutang')}
                        description={
                            hasInvoices
                                ? t('Tidak ada piutang yang sesuai dengan filter.')
                                : t('Tidak ada invoice dengan sisa tagihan.')
                        }
                        action={
                            hasInvoices ? (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setClient('all');
                                        setStatus('all');
                                        clientFilter.current?.focus();
                                    }}
                                >
                                    <RotateCcw aria-hidden="true" /> {t('Atur ulang filter')}
                                </Button>
                            ) : (
                                <Button asChild variant="outline" size="sm">
                                    <Link href={invoicesUrl}>{t('Lihat daftar invoice')}</Link>
                                </Button>
                            )
                        }
                    />
                )}
            </Card>
        </WorkspaceLayout>
    );
}
