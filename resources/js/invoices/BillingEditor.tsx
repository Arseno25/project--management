import { useLanguage } from '@/i18n/language';
import { Trash2, Wallet } from 'lucide-react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { RupiahInput } from '@/components/rupiah-input';
import { TotalSummaryCard } from '@/components/total-summary-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { formatRupiah } from '../subscriptions/subscription';
import { PanelHeading } from './BuilderWorkspace';
import { FormField } from '@/components/form-field';
import { invoiceLines, invoiceTotals } from './invoice';
import type { InvoiceBilling, InvoiceCharge, InvoiceProject } from './invoice';

export function BillingEditor({
    project,
    billing,
    onChange,
}: {
    project: InvoiceProject;
    billing: InvoiceBilling;
    onChange: (billing: InvoiceBilling) => void;
}) {
    const { t } = useLanguage();
    const totals = invoiceTotals(project, billing);

    function updateItem(index: number, changes: Partial<InvoiceCharge>) {
        onChange({
            ...billing,
            extras: billing.extras.map((item, position) => (position === index ? { ...item, ...changes } : item)),
        });
    }

    return (
        <>
            <PanelHeading title={t('Rincian tagihan')}>
                {t('Biaya proyek, penyesuaian, dan instruksi pembayaran.')}
            </PanelHeading>
            <Card className="min-w-0 gap-2 bg-muted py-3.5">
                <CardHeader className="px-3.5">
                    <CardTitle className="text-sm">{t('Biaya langganan')}</CardTitle>
                </CardHeader>
                <CardContent className="px-3.5">
                    <dl className="grid gap-2 text-sm">
                        {invoiceLines(project).map(({ label, amount }) => (
                            <div key={label} className="flex flex-wrap justify-between gap-x-2 text-muted-foreground">
                                <dt>{label}</dt>
                                <dd className="ml-auto min-w-0 text-right font-medium wrap-anywhere tabular-nums text-foreground">
                                    {formatRupiah(amount)}
                                </dd>
                            </div>
                        ))}
                    </dl>
                </CardContent>
            </Card>

            <section aria-label={t('Item tambahan')} className="grid gap-3 border-b border-border pb-5">
                <h3 className="text-sm font-semibold">{t('Item tambahan')}</h3>
                {billing.extras.map((item, index) => (
                    <FieldSet key={index} className="grid min-w-0 gap-3 rounded-lg border border-border px-3 pb-3">
                        <FieldLegend className="px-1.5 text-sm font-medium">Item {index + 1}</FieldLegend>
                        <FormField name={`charge-${index}-name`} label={t('Deskripsi')}>
                            <Input
                                id={`charge-${index}-name`}
                                maxLength={120}
                                value={item.label}
                                placeholder={t('Contoh: Pemeliharaan tambahan')}
                                onChange={(event) => updateItem(index, { label: event.target.value })}
                                required
                            />
                        </FormField>
                        <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] gap-2.5">
                            <FormField name={`charge-${index}-qty`} label={t('Jumlah')}>
                                <Input
                                    id={`charge-${index}-qty`}
                                    type="number"
                                    min={1}
                                    max={999}
                                    step={1}
                                    value={item.quantity || ''}
                                    onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })}
                                    required
                                />
                            </FormField>
                            <FormField name={`charge-${index}-price`} label={t('Harga satuan (Rp)')}>
                                <RupiahInput
                                    id={`charge-${index}-price`}
                                    maximum={999_999_999}
                                    value={item.unit_price}
                                    onValueChange={(digits) => updateItem(index, { unit_price: Number(digits) })}
                                    required
                                />
                            </FormField>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <DangerConfirmation
                                title={t('Hapus item tambahan?')}
                                description={t(
                                    '{0} akan dihapus dari draf dan total tagihan akan dihitung ulang.',
                                    String(item.label.trim() || `Item ${index + 1}`),
                                )}
                                confirmLabel={t('Hapus item')}
                                onConfirm={() =>
                                    onChange({
                                        ...billing,
                                        extras: billing.extras.filter((_, position) => position !== index),
                                    })
                                }
                                trigger={
                                    <Button type="button" variant="destructive" size="sm">
                                        <Trash2 aria-hidden="true" /> {t('Hapus item')} {index + 1}
                                    </Button>
                                }
                            />
                            <p className="font-semibold tabular-nums">
                                {formatRupiah(item.quantity * item.unit_price)}
                            </p>
                        </div>
                    </FieldSet>
                ))}
                <Button
                    type="button"
                    disabled={billing.extras.length >= 8}
                    variant="outline"
                    className="justify-self-start"
                    onClick={() =>
                        onChange({ ...billing, extras: [...billing.extras, { label: '', quantity: 1, unit_price: 0 }] })
                    }
                >
                    <span aria-hidden="true">+</span> {t('Tambah item')}
                </Button>
            </section>

            <div className="grid grid-cols-2 gap-3">
                <FormField name="invoice-discount" label={t('Diskon (Rp)')}>
                    <RupiahInput
                        id="invoice-discount"
                        maximum={totals.subtotal}
                        value={billing.discount || ''}
                        onValueChange={(digits) => onChange({ ...billing, discount: Number(digits) })}
                    />
                </FormField>
                <FormField name="invoice-tax" label={t('Pajak (%)')}>
                    <Input
                        id="invoice-tax"
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={billing.tax_rate || ''}
                        placeholder="0"
                        onChange={(event) => onChange({ ...billing, tax_rate: Number(event.target.value) })}
                    />
                </FormField>
            </div>
            <TotalSummaryCard title={t('Total tagihan')} icon={Wallet} value={formatRupiah(totals.total)} live />
        </>
    );
}
