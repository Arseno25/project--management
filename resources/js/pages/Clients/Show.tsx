import { useLanguage } from '@/i18n/language';
import { ProjectStatusBadge } from '@/projects/ProjectStatus';
import type { ProjectStatus } from '@/projects/project';
import { Link, useForm } from '@inertiajs/react';
import { Banknote, FilePlus2, Globe2, Pencil, Plus, Trash2, Wallet } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DangerConfirmation } from '@/components/danger-confirmation';
import { StatCard, StatGrid } from '@/components/stat-card';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { clientPaymentStatus, clientsUrl } from '../../business/data';
import type { Client, ClientBilling } from '../../business/data';
import { invoiceLabel, invoiceOverdue, type InvoiceSummary } from '../../invoices/invoice';
import { InvoiceStatusBadge, invoiceStatus } from '../../invoices/InvoiceActivity';
import { formatRupiah, subscriptionsUrl } from '../../subscriptions/subscription';
import type { Subscription } from '../../subscriptions/subscription';

export default function Show({
    client,
    projects,
    work_projects,
    invoices,
    billing,
    today,
    canInvoice,
}: {
    client: Client;
    projects: Pick<Subscription, 'id' | 'project_name' | 'domain'>[];
    work_projects: { id: number; name: string; status: ProjectStatus }[];
    invoices: InvoiceSummary[];
    billing: ClientBilling;
    today: string;
    canInvoice: boolean;
}) {
    const { date, t } = useLanguage();
    const url = `${clientsUrl}/${client.id}`;
    const form = useForm({});
    const rows = [
        [t('Nama bisnis'), client.company],
        ['Email', client.email],
        ['WhatsApp', client.whatsapp],
        [t('Alamat penagihan'), client.billing_address],
        [t('Pengingat pembayaran'), client.reminders_enabled ? t('Diizinkan') : t('Nonaktif')],
        [t('Izin WhatsApp'), client.whatsapp_opt_in ? t('Disetujui') : t('Belum disetujui')],
    ];
    const createProject = `${subscriptionsUrl}/create?client=${client.id}`;

    return (
        <WorkspaceLayout title={client.name}>
            <BackLink href={clientsUrl} />
            <PageHeading
                title={client.name}
                description={client.company ?? t('Kontak penagihan dan langganan klien.')}
                badge={<InvoiceStatusBadge label={clientPaymentStatus(billing)} />}
                actions={
                    <>
                        <Button variant="outline" asChild>
                            <Link href={`${url}/edit`}>
                                <Pencil /> {t('Edit klien')}
                            </Link>
                        </Button>
                        <Button variant="outline" asChild>
                            <Link href={createProject}>
                                <Plus /> {t('Tambah langganan')}
                            </Link>
                        </Button>
                        {canInvoice && (
                            <Button variant="outline" asChild>
                                <Link href={`/projects/create?client=${client.id}`}>
                                    <Plus /> {t('Buat proyek')}
                                </Link>
                            </Button>
                        )}
                        {canInvoice && (
                            <Button asChild>
                                <Link href={`/invoices/create?client=${client.id}`}>
                                    <FilePlus2 /> {t('Buat invoice')}
                                </Link>
                            </Button>
                        )}
                    </>
                }
            />
            <StatGrid className="mb-5" aria-label={t('Ringkasan pembayaran klien')}>
                <StatCard icon={Banknote} title={t('Pembayaran diterima')} value={formatRupiah(billing.cash_paid)} />
                <StatCard icon={Wallet} title={t('Sisa tagihan')} value={formatRupiah(billing.remaining)} />
            </StatGrid>
            <Card className="mb-5 min-w-0">
                <CardHeader>
                    <CardTitle>{t('Proyek klien')}</CardTitle>
                </CardHeader>
                <CardContent>
                    {work_projects.length ? (
                        <ul className="divide-y">
                            {work_projects.map((project) => (
                                <li
                                    key={project.id}
                                    className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                                >
                                    <Link
                                        className="text-sm font-semibold wrap-anywhere text-primary hover:underline"
                                        href={`/projects/${project.id}`}
                                    >
                                        {project.name}
                                    </Link>
                                    <ProjectStatusBadge status={project.status} />
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t('Belum ada proyek untuk klien ini.')}</p>
                    )}
                </CardContent>
            </Card>
            <Card className="mb-5 min-w-0">
                <CardHeader>
                    <CardTitle>{t('Invoice klien')}</CardTitle>
                </CardHeader>
                <CardContent>
                    {invoices.length ? (
                        <PaginatedTable
                            rows={invoices}
                            filterKey={String(client.id)}
                            aria-label={t('Invoice klien')}
                            scrollLabel={t('Gulir invoice klien')}
                        >
                            {(pageRows) => (
                                <>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Invoice</TableHead>
                                            <TableHead>{t('Jatuh tempo')}</TableHead>
                                            <TableHead>{t('Status pembayaran')}</TableHead>
                                            <TableHead className="text-right">{t('Sudah dibayar')}</TableHead>
                                            <TableHead className="text-right">{t('Sisa tagihan')}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {pageRows.map((invoice) => (
                                            <TableRow key={invoice.id}>
                                                <TableCell>
                                                    <Link
                                                        href={`/invoices/${invoice.id}`}
                                                        className="font-semibold text-primary hover:underline"
                                                    >
                                                        {t(invoiceLabel(invoice))}
                                                    </Link>
                                                    <p className="text-xs text-muted-foreground">{invoice.title}</p>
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
                                                    {invoice.status === 'issued'
                                                        ? formatRupiah(invoice.cash_paid)
                                                        : '—'}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums">
                                                    {invoice.status === 'issued'
                                                        ? formatRupiah(invoice.remaining)
                                                        : '—'}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </>
                            )}
                        </PaginatedTable>
                    ) : (
                        <p className="text-sm text-muted-foreground">{t('Belum ada invoice untuk klien ini.')}</p>
                    )}
                </CardContent>
            </Card>
            <div className="grid gap-5 @min-[50rem]/main:grid-cols-2">
                <Card className="min-w-0">
                    <CardHeader>
                        <CardTitle>{t('Kontak dan izin')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <dl className="divide-y">
                            {rows.map(([label, value]) => (
                                <div
                                    key={label}
                                    className="grid gap-1 py-2.5 first:pt-0 sm:grid-cols-[minmax(8rem,1fr)_2fr]"
                                >
                                    <dt className="text-sm text-muted-foreground">{label}</dt>
                                    <dd className="text-sm wrap-anywhere whitespace-pre-line">{value ?? '—'}</dd>
                                </div>
                            ))}
                        </dl>
                    </CardContent>
                </Card>
                <Card className="min-w-0">
                    <CardHeader>
                        <CardTitle>{t('Langganan terkait')}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {projects.length ? (
                            <ul className="divide-y">
                                {projects.map((project) => (
                                    <li key={project.id} className="py-2.5 first:pt-0">
                                        <Link
                                            href={`${subscriptionsUrl}/${project.id}`}
                                            className="flex items-start gap-2 font-medium hover:text-primary hover:underline"
                                        >
                                            <Globe2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                                            <span className="wrap-anywhere">{project.project_name}</span>
                                        </Link>
                                        <Badge
                                            variant="secondary"
                                            className="mt-1 ml-6 h-auto max-w-[calc(100%-1.5rem)] wrap-anywhere whitespace-normal"
                                        >
                                            {project.domain}
                                        </Badge>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="text-sm text-muted-foreground">{t('Belum ada langganan yang terhubung.')}</p>
                        )}
                    </CardContent>
                </Card>
            </div>
            <DangerConfirmation
                title={t('Hapus klien?')}
                description={
                    <>
                        {t('Kontak')} <strong>{client.name}</strong>{' '}
                        {t(
                            'akan dihapus dan tautannya pada langganan akan dilepas. Riwayat pembayaran tetap tersimpan.',
                        )}
                    </>
                }
                confirmLabel={t('Hapus klien')}
                onConfirm={() => form.delete(url)}
                trigger={
                    <Button type="button" className="mt-5" variant="destructive" disabled={form.processing}>
                        {form.processing ? <PendingIndicator /> : <Trash2 aria-hidden="true" />}{' '}
                        {form.processing ? t('Menghapus…') : t('Hapus klien')}
                    </Button>
                }
            />
        </WorkspaceLayout>
    );
}
