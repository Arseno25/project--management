import { useLanguage } from '@/i18n/language';
import { FormField, invalidField } from '@/components/form-field';
import { RupiahInput } from '@/components/rupiah-input';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PanelHeading } from './BuilderWorkspace';
import type { InvoiceDetails } from './invoice';

export function DocumentEditor({
    details,
    errors,
    number,
    onChange,
}: {
    details: InvoiceDetails;
    errors: Partial<Record<keyof InvoiceDetails, string>>;
    number: string | null;
    onChange: (
        field:
            | 'title'
            | 'sender_name'
            | 'sender_details'
            | 'client_details'
            | 'issued_on'
            | 'due_on'
            | 'order_reference'
            | 'tax_reference'
            | 'base_label'
            | 'base_amount',
        value: string,
    ) => void;
}) {
    const { t } = useLanguage();
    return (
        <>
            <PanelHeading title={t('Pengaturan dokumen')}>
                {t('Identitas penerbit, penerima, dan tanggal invoice.')}
            </PanelHeading>
            <FieldSet className="gap-3">
                <FieldLegend variant="label" className="mb-0 font-semibold">
                    {t('Informasi invoice')}
                </FieldLegend>
                <FormField name="title" label={t('Judul invoice')} error={errors.title}>
                    <Input
                        id="title"
                        value={details.title}
                        maxLength={80}
                        onChange={(event) => onChange('title', event.target.value)}
                        {...invalidField('title', errors.title)}
                        required
                    />
                </FormField>
                <dl className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 rounded-lg bg-muted/70 px-3 py-2.5 text-xs">
                    <dt className="text-muted-foreground">{t('Nomor invoice')}</dt>
                    <dd className="font-medium tabular-nums">{number ?? t('Ditetapkan saat terbit')}</dd>
                    <dt className="text-muted-foreground">{t('Ukuran kertas')}</dt>
                    <dd className="font-medium">A4 · 210 × 297 mm</dd>
                </dl>
                <FormField name="order_reference" label={t('Nomor PO atau kontrak')} error={errors.order_reference}>
                    <Input
                        id="order_reference"
                        maxLength={100}
                        value={details.order_reference ?? ''}
                        onChange={(event) => onChange('order_reference', event.target.value)}
                        {...invalidField('order_reference', errors.order_reference)}
                    />
                </FormField>
                <FormField name="tax_reference" label={t('Referensi faktur pajak')} error={errors.tax_reference}>
                    <Input
                        id="tax_reference"
                        maxLength={100}
                        value={details.tax_reference ?? ''}
                        onChange={(event) => onChange('tax_reference', event.target.value)}
                        {...invalidField('tax_reference', errors.tax_reference)}
                    />
                </FormField>
                {details.base_label !== null && details.base_label !== undefined && (
                    <>
                        <FormField name="base_label" label={t('Layanan utama')} error={errors.base_label}>
                            <Input
                                id="base_label"
                                required
                                maxLength={80}
                                value={details.base_label}
                                onChange={(event) => onChange('base_label', event.target.value)}
                                {...invalidField('base_label', errors.base_label)}
                            />
                        </FormField>
                        <FormField name="base_amount" label={t('Harga layanan utama')} error={errors.base_amount}>
                            <RupiahInput
                                id="base_amount"
                                required
                                value={details.base_amount ?? ''}
                                onValueChange={(value) => onChange('base_amount', value)}
                                {...invalidField('base_amount', errors.base_amount)}
                            />
                        </FormField>
                    </>
                )}
            </FieldSet>

            <FieldSet className="gap-3 border-t pt-2">
                <FieldLegend variant="label" className="mb-0 font-semibold">
                    {t('Tanggal')}
                </FieldLegend>
                <div className="grid gap-3 sm:max-[1100px]:grid-cols-2">
                    <FormField name="issued_on" label={t('Tanggal terbit')} error={errors.issued_on}>
                        <Input
                            id="issued_on"
                            type="date"
                            value={details.issued_on}
                            onChange={(event) => onChange('issued_on', event.target.value)}
                            {...invalidField('issued_on', errors.issued_on)}
                            required
                        />
                    </FormField>
                    <FormField name="due_on" label={t('Jatuh tempo')} error={errors.due_on}>
                        <Input
                            id="due_on"
                            type="date"
                            min={details.issued_on || undefined}
                            value={details.due_on ?? ''}
                            onChange={(event) => onChange('due_on', event.target.value)}
                            {...invalidField('due_on', errors.due_on)}
                        />
                    </FormField>
                </div>
            </FieldSet>

            <FieldSet className="gap-3 border-t pt-2">
                <FieldLegend variant="label" className="mb-0 font-semibold">
                    {t('Penerbit')}
                </FieldLegend>
                <FormField name="sender_name" label={t('Nama penerbit')} error={errors.sender_name}>
                    <Input
                        id="sender_name"
                        value={details.sender_name}
                        maxLength={120}
                        onChange={(event) => onChange('sender_name', event.target.value)}
                        {...invalidField('sender_name', errors.sender_name)}
                        required
                    />
                </FormField>
                <FormField name="sender_details" label={t('Alamat atau kontak penerbit')} error={errors.sender_details}>
                    <Textarea
                        id="sender_details"
                        rows={2}
                        value={details.sender_details ?? ''}
                        maxLength={350}
                        placeholder={t('Alamat bisnis, email, atau nomor telepon')}
                        onChange={(event) => onChange('sender_details', event.target.value)}
                        {...invalidField('sender_details', errors.sender_details)}
                    />
                </FormField>
            </FieldSet>

            <FieldSet className="gap-3 border-t pt-2">
                <FieldLegend variant="label" className="mb-0 font-semibold">
                    {t('Klien')}
                </FieldLegend>
                <FormField name="client_details" label={t('Alamat atau kontak klien')} error={errors.client_details}>
                    <Textarea
                        id="client_details"
                        rows={2}
                        value={details.client_details ?? ''}
                        maxLength={350}
                        placeholder={t('Alamat penagihan atau kontak')}
                        onChange={(event) => onChange('client_details', event.target.value)}
                        {...invalidField('client_details', errors.client_details)}
                    />
                </FormField>
            </FieldSet>
        </>
    );
}
