import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { Link2, Upload } from 'lucide-react';

import { ChoiceSelect } from '@/components/choice-select';
import { FormField, invalidField } from '@/components/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectItem } from '@/components/ui/select';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { invoiceLabel, type InvoiceSummary } from '../../invoices/invoice';
import { formatRupiah } from '../../subscriptions/subscription';

type BankEntry = {
    id: number;
    account: string;
    reference: string;
    amount: number;
    recorded_on: string;
    memo: string | null;
    invoice_entry_id: number | null;
};
const url = '/finance/bank-import';

export default function BankImport({ entries, invoices }: { entries: BankEntry[]; invoices: InvoiceSummary[] }) {
    const { t } = useLanguage();
    const form = useForm({ account: '', statement: null as File | null });
    return (
        <WorkspaceLayout title={t('Impor mutasi')}>
            <BackLink href="/finance/receivables" />
            <PageHeading
                title={t('Impor mutasi')}
                description={t('Impor transaksi kredit dan cocokkan pembayaran ke invoice.')}
            />
            <div className="grid items-start gap-5 @min-[58rem]/main:grid-cols-[minmax(16rem,1fr)_minmax(0,1.55fr)]">
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Unggah CSV')}</CardTitle>
                        <CardDescription>
                            {t('Satu baris per transaksi. Tanggal YYYY-MM-DD, nominal Rupiah tanpa pemisah.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form
                            className="grid gap-4"
                            onSubmit={(event) => {
                                event.preventDefault();
                                form.post(url, {
                                    preserveScroll: true,
                                    onSuccess: () => {
                                        form.reset('statement');
                                        (event.target as HTMLFormElement).reset();
                                    },
                                });
                            }}
                        >
                            <FormField name="account" label={t('Nama rekening')} error={form.errors.account}>
                                <Input
                                    id="account"
                                    required
                                    maxLength={64}
                                    value={form.data.account}
                                    placeholder={t('Contoh: BCA Operasional')}
                                    onChange={(event) => form.setData('account', event.target.value)}
                                    {...invalidField('account', form.errors.account)}
                                />
                            </FormField>
                            <FormField name="statement" label={t('Berkas mutasi')} error={form.errors.statement}>
                                <Input
                                    id="statement"
                                    type="file"
                                    accept=".csv,text/csv"
                                    required
                                    onChange={(event) => form.setData('statement', event.target.files?.[0] ?? null)}
                                    {...invalidField('statement', form.errors.statement)}
                                />
                            </FormField>
                            <p className="text-xs text-muted-foreground">
                                {t('Header CSV')} <code>tanggal,referensi,nominal,keterangan</code>
                            </p>
                            <Button type="submit" disabled={form.processing} className="justify-self-start">
                                <Upload /> {form.processing ? t('Mengimpor…') : t('Impor transaksi')}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Mutasi tercatat')}</CardTitle>
                        <CardDescription>{t('Menampilkan hingga 250 transaksi terbaru.')}</CardDescription>
                    </CardHeader>
                    <CardContent className="divide-y">
                        {entries.length ? (
                            entries.map((entry) => (
                                <MatchRow
                                    key={entry.id}
                                    entry={entry}
                                    invoices={invoices.filter((invoice) => invoice.remaining >= entry.amount)}
                                />
                            ))
                        ) : (
                            <p className="text-sm text-muted-foreground">{t('Belum ada mutasi yang diimpor.')}</p>
                        )}
                    </CardContent>
                </Card>
            </div>
        </WorkspaceLayout>
    );
}

function MatchRow({ entry, invoices }: { entry: BankEntry; invoices: InvoiceSummary[] }) {
    const { date, t } = useLanguage();
    const form = useForm({ invoice_id: '' });
    return (
        <div className="grid gap-3 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{entry.reference}</p>
                    <p className="text-sm text-muted-foreground">
                        {entry.account} · {date(entry.recorded_on)}
                    </p>
                    {entry.memo && <p className="text-xs wrap-anywhere text-muted-foreground">{entry.memo}</p>}
                </div>
                <p className="font-semibold tabular-nums">{formatRupiah(entry.amount)}</p>
            </div>
            {entry.invoice_entry_id ? (
                <Badge variant="secondary">{t('Sudah dicocokkan')}</Badge>
            ) : (
                <form
                    className="flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.patch(`${url}/${entry.id}`, { preserveScroll: true });
                    }}
                >
                    <div className="min-w-0 flex-1">
                        <ChoiceSelect
                            aria-label={t('Invoice untuk {0}', String(entry.reference))}
                            value={form.data.invoice_id}
                            onValueChange={(value) => form.setData('invoice_id', value)}
                            placeholder={invoices.length ? t('Pilih invoice') : t('Belum ada saldo yang cocok')}
                            disabled={!invoices.length}
                        >
                            {invoices.map((invoice) => (
                                <SelectItem value={String(invoice.id)} key={invoice.id}>
                                    {t(invoiceLabel(invoice))} · {invoice.project.client_name}
                                </SelectItem>
                            ))}
                        </ChoiceSelect>
                    </div>
                    <Button
                        size="sm"
                        variant="outline"
                        type="submit"
                        disabled={!form.data.invoice_id || form.processing}
                    >
                        <Link2 /> {t('Cocokkan')}
                    </Button>
                    {form.errors.invoice_id && (
                        <p className="basis-full text-sm text-destructive">{form.errors.invoice_id}</p>
                    )}
                    {'amount' in form.errors && (
                        <p className="basis-full text-sm text-destructive">{String(form.errors.amount)}</p>
                    )}
                </form>
            )}
        </div>
    );
}
