import { useLanguage } from '@/i18n/language';
import { Plus, Trash2 } from 'lucide-react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { FormField, invalidField } from '@/components/form-field';
import { RupiahInput } from '@/components/rupiah-input';
import { Button } from '@/components/ui/button';
import { FieldError, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

const pricingRows = [
    { price: 'domain_price', priceLabel: 'Biaya domain', cost: 'domain_cost', costLabel: 'Modal domain' },
    { price: 'hosting_price', priceLabel: 'Biaya hosting', cost: 'hosting_cost', costLabel: 'Modal hosting' },
    { price: 'service_price', priceLabel: 'Biaya jasa', cost: 'service_cost', costLabel: 'Modal jasa' },
] as const;

export type BasePriceField = (typeof pricingRows)[number]['price' | 'cost'];
export type ExtraChargeField = 'label' | 'price' | 'cost';
export type ChargeDraft = Record<ExtraChargeField, string> & { key: number };
type PriceErrors = Partial<
    Record<BasePriceField | 'extra_charges' | `extra_charges.${number}.${ExtraChargeField}`, string>
>;
export const maxExtraCharges = 40;
export const chargeLabelId = (key: number) => `charge-${key}-label`;

export function ProjectPricingFields({
    data,
    errors,
    onChange,
    onAdd,
    onEdit,
    onRemove,
}: {
    data: Record<BasePriceField, string> & { extra_charges: ChargeDraft[] };
    errors: PriceErrors;
    onChange: (name: BasePriceField, value: string) => void;
    onAdd: () => void;
    onEdit: (index: number, field: ExtraChargeField, value: string) => void;
    onRemove: (index: number) => void;
}) {
    const { t } = useLanguage();
    return (
        <FieldSet className="@container/pricing gap-4 border-t">
            <FieldLegend className="pt-4 text-base font-semibold tracking-tight">
                {t('Rincian harga per periode')}
            </FieldLegend>
            <div className="grid gap-1 text-sm text-muted-foreground">
                <p id="cost-hint">{t('Harga adalah nominal yang ditagihkan ke klien untuk satu periode.')}</p>
                <p id="operating-hint">
                    {t('Isi modal dengan 0 jika tidak ada biaya. Biarkan kosong jika belum diketahui.')}
                </p>
            </div>
            <div className="grid gap-4">
                {pricingRows.map(({ price, priceLabel, cost, costLabel }) => (
                    <div key={price} className="grid gap-3 @min-[22rem]/pricing:grid-cols-2">
                        <MoneyField
                            name={price}
                            label={priceLabel}
                            value={data[price]}
                            error={errors[price]}
                            hint="cost-hint"
                            required
                            onChange={(value) => onChange(price, value)}
                        />
                        <MoneyField
                            name={cost}
                            label={costLabel}
                            value={data[cost]}
                            error={errors[cost]}
                            hint="operating-hint"
                            onChange={(value) => onChange(cost, value)}
                        />
                    </div>
                ))}
            </div>

            {data.extra_charges.map(({ key, label, price, cost }, index) => {
                const path = `extra_charges.${index}` as const;
                const number = index + 1;
                const labelId = chargeLabelId(key);
                const labelError = errors[`${path}.label`];
                return (
                    <FieldSet key={key} className="gap-3 rounded-lg border bg-muted/30 p-3.5">
                        <FieldLegend className="sr-only">
                            {t('Item tambahan')} {number}
                        </FieldLegend>
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-muted-foreground">
                                {t('Item tambahan')} {number}
                            </p>
                            <DangerConfirmation
                                trigger={
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        size="icon-sm"
                                        aria-label={t('Hapus item tambahan {0}', String(number))}
                                    >
                                        <Trash2 aria-hidden="true" />
                                    </Button>
                                }
                                triggerTooltip={t('Hapus item biaya')}
                                title={t('Hapus item biaya?')}
                                description={t(
                                    '{0} akan dikeluarkan dari rincian pada formulir.',
                                    String(label.trim() || 'Item tambahan ini'),
                                )}
                                confirmLabel={t('Hapus item')}
                                onConfirm={() => onRemove(index)}
                            />
                        </div>
                        <FormField name={labelId} label={t('Nama item')} error={labelError}>
                            <Input
                                id={labelId}
                                value={label}
                                onChange={(event) => onEdit(index, 'label', event.target.value)}
                                maxLength={100}
                                placeholder={t('Contoh: Maintenance')}
                                required
                                {...invalidField(labelId, labelError)}
                            />
                        </FormField>
                        <div className="grid gap-3 @min-[22rem]/pricing:grid-cols-2">
                            <MoneyField
                                name={`charge-${key}-price`}
                                label={t('Harga tagihan')}
                                value={price}
                                error={errors[`${path}.price`]}
                                hint="cost-hint"
                                required
                                onChange={(value) => onEdit(index, 'price', value)}
                            />
                            <MoneyField
                                name={`charge-${key}-cost`}
                                label={t('Modal')}
                                value={cost}
                                error={errors[`${path}.cost`]}
                                hint="operating-hint"
                                onChange={(value) => onEdit(index, 'cost', value)}
                            />
                        </div>
                    </FieldSet>
                );
            })}
            <FieldError>{errors.extra_charges}</FieldError>
            <Button
                id="add-extra-charge"
                type="button"
                variant="outline"
                className="justify-self-start"
                onClick={onAdd}
                disabled={data.extra_charges.length >= maxExtraCharges}
            >
                <Plus aria-hidden="true" /> {t('Tambah item biaya')}
            </Button>
            {data.extra_charges.length >= maxExtraCharges && (
                <p className="text-xs text-muted-foreground">
                    {t('Maksimal')} {maxExtraCharges} {t('item biaya tambahan.')}
                </p>
            )}
        </FieldSet>
    );
}

function MoneyField({
    name,
    label,
    value,
    error,
    required,
    hint,
    onChange,
}: {
    name: string;
    label: string;
    value: string;
    error?: string;
    required?: boolean;
    hint: string;
    onChange: (value: string) => void;
}) {
    return (
        <FormField name={name} label={label} error={error}>
            <RupiahInput
                id={name}
                value={value}
                placeholder={required ? 'Rp 0' : '—'}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${hint} ${name}-error` : hint}
                onValueChange={onChange}
                required={required}
            />
        </FormField>
    );
}
