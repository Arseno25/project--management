import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { Banknote, Download, FileMinus2, ReceiptText } from 'lucide-react';

import { FormField } from '@/components/form-field';
import { StatCard, StatGrid } from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { formatRupiah } from '../../subscriptions/subscription';

type Movement = {
    invoice_id: number;
    number: string;
    client: string;
    reference: string;
    kind: string;
    method: string;
    recorded_on: string;
    amount: number;
};
const url = '/finance/invoice-payments';
const methods: Record<string, string> = {
    bank_transfer: 'Transfer bank',
    cash: 'Tunai',
    qris: 'QRIS',
    withholding: 'Potongan PPh',
    credit_note: 'Nota kredit',
    midtrans: 'Midtrans',
    other: 'Lainnya',
};

export default function InvoicePayments({
    movements,
    from,
    to,
    cash,
    withheld,
    credits,
}: {
    movements: Movement[];
    from: string;
    to: string;
    cash: number;
    withheld: number;
    credits: number;
}) {
    const { date, t } = useLanguage();
    const form = useForm({ from, to });
    return (
        <WorkspaceLayout title={t('Transaksi invoice')}>
            <BackLink href="/finance/receivables" />
            <PageHeading
                title={t('Transaksi invoice')}
                description={t('Rekap kas masuk, bukti potong, dan nota kredit berdasarkan tanggal transaksi.')}
                actions={
                    <Button asChild>
                        <a href={`${url}.csv?${new URLSearchParams({ from, to })}`}>
                            <Download /> {t('Ekspor transaksi')}
                        </a>
                    </Button>
                }
            />
            <StatGrid className="mb-5">
                <StatCard icon={Banknote} title={t('Kas diterima')} value={formatRupiah(cash)} />
                <StatCard icon={ReceiptText} title={t('Potongan PPh')} value={formatRupiah(withheld)} />
                <StatCard icon={FileMinus2} title={t('Nota kredit')} value={formatRupiah(credits)} />
            </StatGrid>
            <Card className="mb-5">
                <CardContent>
                    <form
                        className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,12rem)_auto] sm:items-end sm:justify-start"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.get(url, { preserveScroll: true });
                        }}
                    >
                        <FormField name="movement-from" label={t('Dari tanggal')}>
                            <Input
                                id="movement-from"
                                type="date"
                                value={form.data.from}
                                onChange={(event) => form.setData('from', event.target.value)}
                            />
                        </FormField>
                        <FormField name="movement-to" label={t('Sampai tanggal')}>
                            <Input
                                id="movement-to"
                                type="date"
                                value={form.data.to}
                                onChange={(event) => form.setData('to', event.target.value)}
                            />
                        </FormField>
                        <Button disabled={form.processing} variant="outline" type="submit">
                            {t('Terapkan periode')}
                        </Button>
                    </form>
                </CardContent>
            </Card>
            <Card>
                <CardHeader>
                    <CardTitle>{t('Transaksi tercatat')}</CardTitle>
                </CardHeader>
                <CardContent>
                    {movements.length ? (
                        <PaginatedTable
                            rows={movements}
                            filterKey={JSON.stringify([from, to])}
                            aria-label={t('Transaksi invoice')}
                            scrollLabel={t('Gulir transaksi invoice')}
                        >
                            {(pageRows) => (
                                <>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>{t('Invoice / klien')}</TableHead>
                                            <TableHead>{t('Tanggal')}</TableHead>
                                            <TableHead>{t('Metode / referensi')}</TableHead>
                                            <TableHead className="text-right">{t('Nominal')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pageRows.map((entry) => (
                                            <TableRow key={`${entry.invoice_id}-${entry.kind}-${entry.reference}`}>
                                                <TableCell>
                                                    <Link
                                                        className="font-semibold text-primary hover:underline"
                                                        href={`/invoices/${entry.invoice_id}`}
                                                    >
                                                        {entry.number}
                                                    </Link>
                                                    <p className="text-xs text-muted-foreground">{entry.client}</p>
                                                </TableCell>
                                                <TableCell>{date(entry.recorded_on)}</TableCell>
                                                <TableCell>
                                                    <p>{t(methods[entry.method] ?? entry.method)}</p>
                                                    <p className="text-xs text-muted-foreground">{entry.reference}</p>
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums">
                                                    {formatRupiah(entry.amount)}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </>
                            )}
                        </PaginatedTable>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t('Belum ada transaksi pada periode ini.')}</p>
                    )}
                </CardContent>
            </Card>
        </WorkspaceLayout>
    );
}
