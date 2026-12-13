import { useLanguage } from '@/i18n/language';
import { Link, router, useForm } from '@inertiajs/react';
import { FilePlus2, Link2, Unlink2 } from 'lucide-react';

import { ChoiceSelect } from '@/components/choice-select';
import { DangerConfirmation } from '@/components/danger-confirmation';
import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { InvoiceStatusBadge, invoiceStatus } from '@/invoices/InvoiceActivity';
import { invoiceLabel, invoiceOverdue, type InvoiceSummary } from '@/invoices/invoice';
import { formatRupiah } from '@/subscriptions/subscription';
import type { ProjectTask } from './project';

export function ProjectBilling({
    url,
    projectId,
    invoices,
    available,
    tasks,
    today,
    editable,
    hasClient,
}: {
    url: string;
    projectId: number;
    invoices: InvoiceSummary[];
    available: InvoiceSummary[];
    tasks: ProjectTask[];
    today: string;
    editable: boolean;
    hasClient: boolean;
}) {
    const { date, t } = useLanguage();
    const form = useForm({ invoice_id: '', project_task_id: 'none' });
    const milestone = form.data.project_task_id === 'none' ? '' : `&milestone=${form.data.project_task_id}`;
    return (
        <Card className="min-w-0">
            <CardHeader>
                <CardTitle>{t('Tagihan proyek')}</CardTitle>
                <CardDescription>
                    {t(
                        'Hubungkan invoice ke proyek atau milestone. Saldo mengikuti pembayaran yang dicatat pada invoice.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                {editable && hasClient && (
                    <form
                        className="flex flex-wrap items-end gap-3 rounded-lg border p-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.transform((data) => ({
                                ...data,
                                project_task_id: data.project_task_id === 'none' ? null : data.project_task_id,
                            }));
                            form.post(`${url}/invoices`, { preserveScroll: true, onSuccess: () => form.reset() });
                        }}
                    >
                        <div className="min-w-40 flex-1">
                            <FormField
                                name="billing-milestone"
                                label={t('Milestone (opsional)')}
                                error={form.errors.project_task_id}
                            >
                                <ChoiceSelect
                                    id="billing-milestone"
                                    value={form.data.project_task_id}
                                    onValueChange={(value) => form.setData('project_task_id', value)}
                                    className="w-full"
                                    {...invalidField('billing-milestone', form.errors.project_task_id)}
                                >
                                    <SelectItem value="none">{t('Tanpa milestone')}</SelectItem>
                                    {tasks
                                        .filter((task) => task.kind === 'milestone')
                                        .map((task) => (
                                            <SelectItem key={task.id} value={String(task.id)}>
                                                {task.title}
                                            </SelectItem>
                                        ))}
                                </ChoiceSelect>
                            </FormField>
                        </div>
                        {available.length > 0 && (
                            <div className="min-w-40 flex-1">
                                <FormField
                                    name="billing-invoice"
                                    label={t('Invoice yang sudah ada')}
                                    error={form.errors.invoice_id}
                                >
                                    <ChoiceSelect
                                        id="billing-invoice"
                                        value={form.data.invoice_id}
                                        onValueChange={(value) => form.setData('invoice_id', value)}
                                        placeholder={t('Pilih invoice')}
                                        className="w-full"
                                        {...invalidField('billing-invoice', form.errors.invoice_id)}
                                    >
                                        {available.map((invoice) => (
                                            <SelectItem key={invoice.id} value={String(invoice.id)}>
                                                {t(invoiceLabel(invoice))} · {invoice.title}
                                            </SelectItem>
                                        ))}
                                    </ChoiceSelect>
                                </FormField>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-2">
                            {available.length > 0 && (
                                <Button
                                    type="submit"
                                    variant="outline"
                                    disabled={!form.data.invoice_id || form.processing}
                                >
                                    {form.processing ? <PendingIndicator /> : <Link2 />} {t('Tautkan invoice')}
                                </Button>
                            )}
                            <Button asChild>
                                <Link href={`/invoices/create?project=${projectId}${milestone}`}>
                                    <FilePlus2 /> {t('Buat invoice')}
                                </Link>
                            </Button>
                        </div>
                    </form>
                )}
                {!invoices.length && <p className="text-sm text-muted-foreground">{t('Belum ada invoice tertaut.')}</p>}
                {invoices.length > 0 && (
                    <PaginatedTable
                        rows={invoices}
                        filterKey={String(projectId)}
                        aria-label={t('Invoice proyek')}
                        scrollLabel={t('Gulir daftar invoice proyek')}
                    >
                        {(pageRows) => (
                            <>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Invoice</TableHead>
                                        <TableHead>Milestone</TableHead>
                                        <TableHead>{t('Jatuh tempo')}</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">{t('Diterima')}</TableHead>
                                        <TableHead className="text-right">{t('Sisa tagihan')}</TableHead>
                                        {editable && (
                                            <TableHead>
                                                <span className="sr-only">{t('Aksi')}</span>
                                            </TableHead>
                                        )}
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
                                                    {invoice.title}
                                                </Link>
                                                <p className="text-xs text-muted-foreground">
                                                    {t(invoiceLabel(invoice))}
                                                </p>
                                            </TableCell>
                                            <TableCell>
                                                {tasks.find((task) => task.id === invoice.project_task_id)?.title ??
                                                    '—'}
                                            </TableCell>
                                            <TableCell>{date(invoice.due_on)}</TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    <InvoiceStatusBadge label={invoiceStatus(invoice)} />
                                                    {invoiceOverdue(invoice, today) && (
                                                        <InvoiceStatusBadge label="Terlambat" />
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {invoice.status === 'issued' ? formatRupiah(invoice.cash_paid) : '—'}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums">
                                                {invoice.status === 'issued' ? formatRupiah(invoice.remaining) : '—'}
                                            </TableCell>
                                            {editable && (
                                                <TableCell className="text-right">
                                                    <DangerConfirmation
                                                        title={t('Lepas tautan invoice?')}
                                                        description={t(
                                                            '“{0}” tetap tersedia di daftar Invoice beserta riwayat pembayarannya.',
                                                            String(invoice.title),
                                                        )}
                                                        confirmLabel={t('Lepas tautan')}
                                                        trigger={
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="destructive"
                                                                aria-label={t(
                                                                    'Lepas tautan {0}',
                                                                    String(invoice.title),
                                                                )}
                                                            >
                                                                <Unlink2 />
                                                            </Button>
                                                        }
                                                        onConfirm={() =>
                                                            router.delete(`${url}/invoices/${invoice.id}`, {
                                                                preserveScroll: true,
                                                            })
                                                        }
                                                    />
                                                </TableCell>
                                            )}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </>
                        )}
                    </PaginatedTable>
                )}
            </CardContent>
        </Card>
    );
}
