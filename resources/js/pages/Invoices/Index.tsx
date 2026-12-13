import { useLanguage } from '@/i18n/language';
import { Link } from '@inertiajs/react';
import { Banknote, Download, Eye, FileText, Pencil, Plus, Wallet } from 'lucide-react';
import { useState } from 'react';

import { ListEmptyState } from '@/components/list-empty-state';
import { SearchField } from '@/components/search-field';
import { StatCard, StatGrid } from '@/components/stat-card';
import { TableAction } from '@/components/table-action';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { invoiceLabel, invoiceOverdue, invoicesUrl, paymentLabels } from '../../invoices/invoice';
import type { InvoiceSummary } from '../../invoices/invoice';
import { InvoiceStatusBadge, invoiceStatus } from '../../invoices/InvoiceActivity';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { formatRupiah, subscriptionsUrl } from '../../subscriptions/subscription';

export default function Index({
    invoices,
    today,
    canWrite = true,
}: {
    invoices: InvoiceSummary[];
    today: string;
    canWrite?: boolean;
}) {
    const { date, t } = useLanguage();
    const [query, setQuery] = useState('');
    const [projectName, setProjectName] = useState('');
    const [order, setOrder] = useState('newest');
    const [status, setStatus] = useState('all');
    const projects = [...new Set(invoices.map((invoice) => invoice.project.project_name))].sort((a, b) =>
        a.localeCompare(b, 'id'),
    );
    const search = query.trim().toLowerCase();
    const filtered = invoices.filter(
        (invoice) =>
            (!projectName || invoice.project.project_name === projectName) &&
            (status === 'all' ||
                (status === 'Terlambat' ? invoiceOverdue(invoice, today) : invoiceStatus(invoice) === status)) &&
            [invoiceLabel(invoice), invoice.title, invoice.project.client_name, invoice.project.project_name].some(
                (value) => value.toLowerCase().includes(search),
            ),
    );
    filtered.sort((a, b) => {
        if (order === 'highest') return b.total - a.total || b.id - a.id;
        const dateOrder = b.issued_on.localeCompare(a.issued_on) || b.id - a.id;
        return order === 'oldest' ? -dateOrder : dateOrder;
    });

    return (
        <WorkspaceLayout title={t('Invoices')}>
            <PageHeading
                title={t('Invoices')}
                description={t('Buka tagihan, lanjutkan penyuntingan, atau unduh PDF untuk klien.')}
                actions={
                    <>
                        <Button asChild variant="outline">
                            <a href="/invoices/receivables.csv">
                                <Download /> {t('Ekspor piutang')}
                            </a>
                        </Button>
                        {canWrite && (
                            <Button asChild>
                                <Link href="/invoices/create">
                                    <Plus /> {t('Buat invoice')}
                                </Link>
                            </Button>
                        )}
                        {canWrite && (
                            <Button asChild variant="outline">
                                <Link href={subscriptionsUrl}>{t('Pilih proyek')}</Link>
                            </Button>
                        )}
                    </>
                }
            />
            <StatGrid aria-label={t('Ringkasan invoice')} className="mb-6">
                <StatCard
                    title={t('Sisa piutang')}
                    icon={Wallet}
                    value={formatRupiah(invoices.reduce((total, invoice) => total + invoice.remaining, 0))}
                />
                <StatCard
                    title={t('Pembayaran tercatat')}
                    icon={Banknote}
                    value={formatRupiah(invoices.reduce((total, invoice) => total + invoice.paid, 0))}
                />
            </StatGrid>
            <div className="mb-3 flex flex-wrap gap-2">
                <SearchField
                    aria-label={t('Cari invoice')}
                    placeholder={t('Cari nomor invoice, proyek, atau klien')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    className="w-full sm:max-w-80"
                />
                <ChoiceSelect
                    aria-label={t('Status invoice')}
                    value={status}
                    onValueChange={setStatus}
                    className="bg-card"
                >
                    <SelectItem value="all">{t('Semua status')}</SelectItem>
                    {['Draf', 'Menunggu persetujuan', ...paymentLabels, 'Terlambat', 'Dibatalkan', 'Dokumen lama'].map(
                        (label) => (
                            <SelectItem key={label} value={label}>
                                {t(label)}
                            </SelectItem>
                        ),
                    )}
                </ChoiceSelect>
                <ChoiceSelect
                    aria-label={t('Filter proyek invoice')}
                    value={projectName ? `project:${projectName}` : 'all'}
                    onValueChange={(value) => setProjectName(value === 'all' ? '' : value.slice(8))}
                    className="max-w-56 bg-card"
                >
                    <SelectItem value="all">{t('Semua proyek')}</SelectItem>
                    {projects.map((project) => (
                        <SelectItem key={project} value={`project:${project}`}>
                            {project}
                        </SelectItem>
                    ))}
                </ChoiceSelect>
                <ChoiceSelect
                    aria-label={t('Urutkan invoice')}
                    value={order}
                    onValueChange={(value) => setOrder(value)}
                    className="bg-card"
                >
                    <SelectItem value="newest">{t('Terbaru')}</SelectItem>
                    <SelectItem value="oldest">{t('Terlama')}</SelectItem>
                    <SelectItem value="highest">{t('Total tertinggi')}</SelectItem>
                </ChoiceSelect>
            </div>
            <Card className="min-w-0 overflow-hidden py-0">
                {filtered.length ? (
                    <CardContent className="px-0">
                        <PaginatedTable
                            rows={filtered}
                            filterKey={JSON.stringify([search, projectName, order, status])}
                            aria-label={t('Daftar invoice')}
                        >
                            {(pageRows) => (
                                <>
                                    <TableHeader className="bg-muted/75">
                                        <TableRow>
                                            <TableHead className="pl-4">Invoice</TableHead>
                                            <TableHead>{t('Proyek / Klien')}</TableHead>
                                            <TableHead>{t('Terbit / Jatuh tempo')}</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead className="text-right">{t('Total / Sisa')}</TableHead>
                                            <TableHead className="pr-4 text-right">{t('Aksi')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pageRows.map((invoice) => (
                                            <TableRow key={invoice.id}>
                                                <TableCell className="max-w-52 py-3 pl-4">
                                                    <div className="flex items-center gap-3">
                                                        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-subtle text-primary">
                                                            <FileText aria-hidden="true" className="size-4" />
                                                        </span>
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`${invoicesUrl}/${invoice.id}`}
                                                                className="font-semibold hover:text-primary hover:underline"
                                                            >
                                                                {t(invoiceLabel(invoice))}
                                                            </Link>
                                                            <p className="mt-0.5 text-xs wrap-anywhere whitespace-normal text-muted-foreground">
                                                                {invoice.title}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="max-w-52 wrap-anywhere whitespace-normal">
                                                    <strong className="font-semibold">
                                                        {invoice.project.project_name}
                                                    </strong>
                                                    <p className="text-muted-foreground">
                                                        {invoice.project.client_name}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <time dateTime={invoice.issued_on}>{date(invoice.issued_on)}</time>
                                                    {invoice.due_on && (
                                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                                            <time dateTime={invoice.due_on}>
                                                                {date(invoice.due_on)}
                                                            </time>
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex flex-wrap gap-1">
                                                        <InvoiceStatusBadge label={invoiceStatus(invoice)} />
                                                        {invoiceOverdue(invoice, today) && (
                                                            <InvoiceStatusBadge label="Terlambat" />
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums">
                                                    {formatRupiah(invoice.total)}
                                                    {invoice.status === 'issued' && (
                                                        <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                                                            {formatRupiah(invoice.remaining)} tersisa
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="pr-4 text-right">
                                                    <div className="inline-flex gap-1">
                                                        <TableAction
                                                            icon={Eye}
                                                            label={t('Buka {0}', String(invoiceLabel(invoice)))}
                                                            href={`${invoicesUrl}/${invoice.id}`}
                                                        />
                                                        {canWrite && ['legacy', 'draft'].includes(invoice.status) && (
                                                            <TableAction
                                                                icon={Pencil}
                                                                label={`Edit ${invoiceLabel(invoice)}`}
                                                                href={`${invoicesUrl}/${invoice.id}/edit`}
                                                            />
                                                        )}
                                                    </div>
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
                        icon={FileText}
                        title={invoices.length ? t('Invoice tidak ditemukan') : t('Belum ada invoice')}
                        description={
                            invoices.length
                                ? t('Coba kata kunci atau proyek lain.')
                                : t('Pilih langganan untuk membuat tagihan pertama.')
                        }
                    />
                )}
            </Card>
        </WorkspaceLayout>
    );
}
