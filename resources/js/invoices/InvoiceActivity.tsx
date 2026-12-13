import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { CircleDollarSign, FileMinus2, History, Undo2 } from 'lucide-react';
import { useId, useState } from 'react';

import { ChoiceSelect } from '@/components/choice-select';
import { FormField, invalidField } from '@/components/form-field';
import { RupiahInput } from '@/components/rupiah-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

import { formatRupiah } from '../subscriptions/subscription';
import { paymentStatus } from './invoice';
import type { Invoice, InvoiceSummary } from './invoice';
import { InvoiceReasonDialog } from './InvoiceLifecycle';

export interface InvoiceBalance {
    paid: number;
    cash_paid: number;
    credited: number;
    remaining: number;
}

export interface InvoiceEntry {
    id: number;
    kind: 'payment' | 'credit';
    amount: number;
    recorded_on: string;
    method: string;
    reference: string;
    note: string | null;
    reversed_at: string | null;
    reversal_reason: string | null;
}

export interface InvoiceEvent {
    id: number;
    actor: string;
    kind: string;
    detail: string | null;
    created_at: string;
}

const methods = {
    bank_transfer: 'Transfer bank',
    cash: 'Tunai',
    qris: 'QRIS',
    withholding: 'Potongan PPh',
    other: 'Lainnya',
    credit_note: 'Nota kredit',
    midtrans: 'Midtrans',
};

const eventsText: Record<string, string> = {
    draft_created: 'Draf dibuat',
    draft_updated: 'Draf diperbarui',
    review_requested: 'Persetujuan diajukan',
    review_returned: 'Dikembalikan ke draf',
    published: 'Invoice diterbitkan',
    voided: 'Invoice dibatalkan',
    payment_recorded: 'Pembayaran dicatat',
    credited: 'Nota kredit dicatat',
    entry_reversed: 'Koreksi transaksi',
    sent: 'Invoice diterima penyedia email',
    send_failed: 'Pengiriman invoice gagal',
    portal_opened: 'Tautan klien diaktifkan',
    portal_revoked: 'Tautan klien dicabut',
    gateway_review: 'Pembayaran online perlu diperiksa',
    attachment_added: 'Dokumen pendukung diarsipkan',
    replacement_created: 'Draf pengganti dibuat',
};

export function invoiceStatus({
    status,
    cash_paid,
    remaining,
}: Pick<InvoiceSummary, 'status' | 'cash_paid' | 'remaining'>) {
    if (status === 'draft') return 'Draf';
    if (status === 'review') return 'Menunggu persetujuan';
    if (status === 'legacy') return 'Dokumen lama';
    if (status === 'void') return 'Dibatalkan';
    return paymentStatus(remaining, cash_paid);
}

export function InvoiceStatusBadge({ label }: { label: string }) {
    const { t } = useLanguage();
    return (
        <Badge variant={label === 'Terlambat' || label === 'Dibatalkan' ? 'destructive' : 'secondary'}>
            {t(label)}
        </Badge>
    );
}

export function InvoiceActivity({
    invoice,
    balance,
    entries,
    events,
    today,
    canRecord = true,
}: {
    invoice: Invoice;
    balance: InvoiceBalance;
    entries: InvoiceEntry[];
    events: InvoiceEvent[];
    today: string;
    canRecord?: boolean;
}) {
    const { date, t } = useLanguage();
    const path = `/invoices/${invoice.id}/entries`;
    return (
        <div className="grid min-w-0 gap-5">
            {invoice.status === 'issued' || entries.length > 0 ? (
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Pembayaran dan koreksi')}</CardTitle>
                        <CardDescription>
                            {t('Catat uang muka, cicilan, atau pelunasan. Sisa tagihan dihitung otomatis.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        {canRecord && invoice.status === 'issued' && balance.remaining > 0 && (
                            <div className="flex flex-wrap gap-2">
                                <EntryDialog path={path} balance={balance.remaining} today={today} kind="payment" />
                                <EntryDialog path={path} balance={balance.remaining} today={today} kind="credit" />
                            </div>
                        )}
                        {entries.length ? (
                            <PaginatedTable
                                rows={entries}
                                filterKey={String(invoice.id)}
                                aria-label={t('Riwayat pembayaran dan koreksi')}
                            >
                                {(pageRows) => (
                                    <>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>{t('Tanggal')}</TableHead>
                                                <TableHead>{t('Transaksi')}</TableHead>
                                                <TableHead>{t('Referensi')}</TableHead>
                                                <TableHead className="text-right">{t('Nominal')}</TableHead>
                                                <TableHead>{t('Aksi')}</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {pageRows.map((entry) => (
                                                <TableRow key={entry.id}>
                                                    <TableCell>{date(entry.recorded_on)}</TableCell>
                                                    <TableCell>
                                                        {t(
                                                            methods[entry.method as keyof typeof methods] ??
                                                                entry.method,
                                                        )}
                                                        {entry.reversed_at && (
                                                            <Badge className="ml-2" variant="outline">
                                                                {t('Dikoreksi')}
                                                            </Badge>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="min-w-36 whitespace-normal wrap-anywhere">
                                                        {entry.reference}
                                                        {(entry.reversal_reason || entry.note) && (
                                                            <p className="text-xs text-muted-foreground">
                                                                {entry.reversal_reason ?? entry.note}
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums">
                                                        {formatRupiah(entry.amount)}
                                                    </TableCell>
                                                    <TableCell>
                                                        {canRecord &&
                                                            invoice.status === 'issued' &&
                                                            !entry.reversed_at && (
                                                                <InvoiceReasonDialog
                                                                    path={`${path}/${entry.id}`}
                                                                    title={t('Koreksi transaksi?')}
                                                                    description={t(
                                                                        'Koreksi menyesuaikan saldo dan menyimpan alasan di riwayat.',
                                                                    )}
                                                                    trigger={
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="icon-sm"
                                                                            aria-label={t(
                                                                                'Koreksi {0}',
                                                                                String(entry.reference),
                                                                            )}
                                                                        >
                                                                            <Undo2 />
                                                                        </Button>
                                                                    }
                                                                    action={t('Catat koreksi')}
                                                                />
                                                            )}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </>
                                )}
                            </PaginatedTable>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                {t('Belum ada transaksi pada invoice ini.')}
                            </p>
                        )}
                    </CardContent>
                </Card>
            ) : null}
            {events.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <History className="size-4" /> {t('Riwayat invoice')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ol className="grid gap-3 divide-y">
                            {events.map((event) => (
                                <li key={event.id} className="pb-3 text-sm last:pb-0">
                                    <p className="font-medium">{t(eventsText[event.kind] ?? event.kind)}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {event.actor} · {date(event.created_at.slice(0, 10))}
                                    </p>
                                    {event.detail && (
                                        <p className="mt-1 text-sm wrap-anywhere text-muted-foreground">
                                            {event.detail}
                                        </p>
                                    )}
                                </li>
                            ))}
                        </ol>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}

function EntryDialog({
    path,
    balance,
    today,
    kind,
}: {
    path: string;
    balance: number;
    today: string;
    kind: 'payment' | 'credit';
}) {
    const { t } = useLanguage();
    const [open, setOpen] = useState(false);
    const prefix = useId();
    const credit = kind === 'credit';
    const label = credit ? t('Catat nota kredit') : t('Catat pembayaran');
    const form = useForm({
        amount: '',
        recorded_on: today,
        kind,
        method: credit ? 'credit_note' : 'bank_transfer',
        reference: '',
        note: '',
    });
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant={credit ? 'outline' : 'default'}>
                    {credit ? <FileMinus2 /> : <CircleDollarSign />}
                    {t(label)}
                </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90dvh] overflow-auto overscroll-contain">
                <DialogHeader>
                    <DialogTitle>{t(label)}</DialogTitle>
                    <DialogDescription>
                        {t('Sisa tagihan')} {formatRupiah(balance)}.
                    </DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.post(path, {
                            preserveScroll: true,
                            onSuccess: () => {
                                form.reset();
                                setOpen(false);
                            },
                        });
                    }}
                >
                    <FormField name={`${prefix}-amount`} label={t('Nominal')} error={form.errors.amount}>
                        <RupiahInput
                            id={`${prefix}-amount`}
                            required
                            maximum={balance}
                            value={form.data.amount}
                            onValueChange={(value) => form.setData('amount', value)}
                            {...invalidField(`${prefix}-amount`, form.errors.amount)}
                        />
                    </FormField>
                    {!credit && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="justify-self-start"
                            onClick={() => form.setData('amount', String(balance))}
                        >
                            {t('Isi sisa untuk pelunasan')}
                        </Button>
                    )}
                    <FormField name={`${prefix}-date`} label={t('Tanggal transaksi')} error={form.errors.recorded_on}>
                        <Input
                            id={`${prefix}-date`}
                            type="date"
                            max={today}
                            required
                            value={form.data.recorded_on}
                            onChange={(event) => form.setData('recorded_on', event.target.value)}
                            {...invalidField(`${prefix}-date`, form.errors.recorded_on)}
                        />
                    </FormField>
                    {!credit && (
                        <FormField name={`${prefix}-method`} label={t('Metode')} error={form.errors.method}>
                            <ChoiceSelect
                                id={`${prefix}-method`}
                                value={form.data.method}
                                onValueChange={(value) => form.setData('method', value)}
                            >
                                {Object.entries(methods)
                                    .filter(([key]) => key !== 'credit_note' && key !== 'midtrans')
                                    .map(([key, name]) => (
                                        <SelectItem key={key} value={key}>
                                            {name}
                                        </SelectItem>
                                    ))}
                            </ChoiceSelect>
                        </FormField>
                    )}
                    <FormField
                        name={`${prefix}-reference`}
                        label={credit ? t('Nomor nota kredit') : t('Referensi transaksi')}
                        error={form.errors.reference}
                    >
                        <Input
                            id={`${prefix}-reference`}
                            required
                            maxLength={120}
                            value={form.data.reference}
                            onChange={(event) => form.setData('reference', event.target.value)}
                            {...invalidField(`${prefix}-reference`, form.errors.reference)}
                        />
                    </FormField>
                    <FormField name={`${prefix}-note`} label={t('Catatan')} error={form.errors.note}>
                        <Textarea
                            id={`${prefix}-note`}
                            rows={2}
                            maxLength={600}
                            value={form.data.note}
                            onChange={(event) => form.setData('note', event.target.value)}
                            {...invalidField(`${prefix}-note`, form.errors.note)}
                        />
                    </FormField>
                    <div className="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            disabled={form.processing}
                            onClick={() => setOpen(false)}
                        >
                            {t('Kembali')}
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing ? t('Menyimpan…') : label}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
