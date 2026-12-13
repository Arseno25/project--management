import { useLanguage } from '@/i18n/language';
import { Trash2 } from 'lucide-react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { FormField, invalidField } from '@/components/form-field';
import { paymentFields } from './invoice';
import type { InvoicePayment } from './invoice';

const maxPayments = 4;

export function PaymentEditor({
    payments,
    notes,
    notesError,
    onChange,
    onNotesChange,
}: {
    payments: InvoicePayment[];
    notes: string;
    notesError?: string;
    onChange: (payments: InvoicePayment[]) => void;
    onNotesChange: (notes: string) => void;
}) {
    const { t } = useLanguage();
    return (
        <FieldSet className="min-w-0 gap-2 border-t pt-2">
            <FieldLegend variant="label" className="mb-0 font-semibold">
                {t('Pembayaran')}
            </FieldLegend>
            <div className="grid gap-4">
                {payments.map((payment, index) => (
                    <FieldSet key={index} className="min-w-0 rounded-lg border border-border px-3 pb-3">
                        <FieldLegend className="px-1.5 text-sm font-semibold">
                            {t('Metode')} {index + 1}
                        </FieldLegend>
                        <div className="mt-2 grid gap-3 sm:max-[1100px]:grid-cols-2">
                            {paymentFields.map(({ name, label, maxLength, placeholder }) => (
                                <FormField key={name} name={`payment-${index}-${name}`} label={label}>
                                    <Input
                                        id={`payment-${index}-${name}`}
                                        value={payment[name]}
                                        maxLength={maxLength}
                                        placeholder={placeholder}
                                        required={name === 'method'}
                                        onChange={(event) =>
                                            onChange(
                                                payments.map((item, position) =>
                                                    position === index ? { ...item, [name]: event.target.value } : item,
                                                ),
                                            )
                                        }
                                    />
                                </FormField>
                            ))}
                        </div>
                        <DangerConfirmation
                            title={t('Hapus metode pembayaran?')}
                            description={t(
                                '{0} akan dihapus dari draf invoice.',
                                String(payment.method.trim() || `Metode ${index + 1}`),
                            )}
                            confirmLabel={t('Hapus metode')}
                            onConfirm={() => onChange(payments.filter((_, position) => position !== index))}
                            trigger={
                                <Button type="button" variant="destructive" size="sm" className="mt-2 self-start">
                                    <Trash2 aria-hidden="true" /> {t('Hapus metode')} {index + 1}
                                </Button>
                            }
                        />
                    </FieldSet>
                ))}
                {payments.length < maxPayments && (
                    <Button
                        type="button"
                        variant="outline"
                        data-add-payment
                        className="justify-self-start"
                        onClick={() => onChange([...payments, { method: '', provider: '', account: '', holder: '' }])}
                    >
                        <span aria-hidden="true">+</span> {t('Tambah metode pembayaran')}
                    </Button>
                )}
                <FormField name="notes" label={t('Catatan pembayaran')} error={notesError}>
                    <Textarea
                        id="notes"
                        rows={3}
                        maxLength={700}
                        placeholder={t('Contoh: Cantumkan nomor invoice saat transfer.')}
                        value={notes}
                        onChange={(event) => onNotesChange(event.target.value)}
                        {...invalidField('notes', notesError)}
                    />
                </FormField>
            </div>
        </FieldSet>
    );
}
