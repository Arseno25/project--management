import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { Download, Paperclip } from 'lucide-react';
import { useRef } from 'react';

import { ChoiceSelect } from '@/components/choice-select';
import { FormField, invalidField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectItem } from '@/components/ui/select';

export type InvoiceAttachment = { id: number; kind: string; reference: string; state: string };
const kinds: Record<string, string> = {
    tax_invoice: 'Faktur Pajak',
    withholding: 'Bukti potong PPh',
    payment_proof: 'Bukti pembayaran',
};
const states: Record<string, string> = { original: 'Asli', replacement: 'Pengganti', cancelled: 'Batal' };

export function InvoiceAttachments({
    path,
    attachments,
    canRecord,
}: {
    path: string;
    attachments: InvoiceAttachment[];
    canRecord: boolean;
}) {
    const { t } = useLanguage();
    const form = useForm({ kind: 'tax_invoice', state: 'original', reference: '', document: null as File | null });
    const file = useRef<HTMLInputElement>(null);
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('Dokumen pendukung')}</CardTitle>
                <CardDescription>
                    {t('Arsipkan Faktur Pajak, bukti potong PPh, atau bukti pembayaran yang sudah tersedia.')}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
                {attachments.length > 0 && (
                    <ul className="grid gap-2">
                        {attachments.map((attachment) => (
                            <li
                                key={attachment.id}
                                className="flex items-center justify-between gap-3 rounded-md border px-3 py-2"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium wrap-anywhere">{attachment.reference}</p>
                                    <p className="text-xs text-muted-foreground">
                                        {kinds[attachment.kind]} · {states[attachment.state]}
                                    </p>
                                </div>
                                <Button variant="ghost" size="icon" asChild>
                                    <a
                                        href={`${path}/attachments/${attachment.id}`}
                                        aria-label={t('Unduh {0}', String(attachment.reference))}
                                    >
                                        <Download />
                                    </a>
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
                {canRecord && (
                    <form
                        className="grid gap-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.post(`${path}/attachments`, {
                                preserveScroll: true,
                                onSuccess: () => {
                                    form.reset('document', 'reference');
                                    if (file.current) file.current.value = '';
                                },
                            });
                        }}
                    >
                        <FormField name="attachment-kind" label={t('Jenis dokumen')} error={form.errors.kind}>
                            <ChoiceSelect
                                id="attachment-kind"
                                className="w-full"
                                value={form.data.kind}
                                onValueChange={(kind) => form.setData({ ...form.data, kind, state: 'original' })}
                            >
                                {Object.entries(kinds).map(([key, label]) => (
                                    <SelectItem key={key} value={key}>
                                        {t(label)}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                        </FormField>
                        {form.data.kind === 'tax_invoice' && (
                            <FormField
                                name="attachment-state"
                                label={t('Status Faktur Pajak')}
                                error={form.errors.state}
                            >
                                <ChoiceSelect
                                    id="attachment-state"
                                    className="w-full"
                                    value={form.data.state}
                                    onValueChange={(state) => form.setData('state', state)}
                                >
                                    {Object.entries(states).map(([key, label]) => (
                                        <SelectItem key={key} value={key}>
                                            {t(label)}
                                        </SelectItem>
                                    ))}
                                </ChoiceSelect>
                            </FormField>
                        )}
                        <FormField name="attachment-reference" label={t('Nomor dokumen')} error={form.errors.reference}>
                            <Input
                                id="attachment-reference"
                                maxLength={120}
                                value={form.data.reference}
                                required
                                onChange={(event) => form.setData('reference', event.target.value)}
                                {...invalidField('attachment-reference', form.errors.reference)}
                            />
                        </FormField>
                        <FormField name="attachment-file" label={t('PDF dokumen')} error={form.errors.document}>
                            <Input
                                id="attachment-file"
                                ref={file}
                                required
                                type="file"
                                accept="application/pdf,.pdf"
                                onChange={(event) => form.setData('document', event.target.files?.[0] ?? null)}
                                {...invalidField('attachment-file', form.errors.document)}
                            />
                        </FormField>
                        <Button
                            type="submit"
                            variant="outline"
                            disabled={form.processing}
                            className="justify-self-start"
                        >
                            <Paperclip /> {form.processing ? t('Mengarsipkan…') : t('Arsipkan PDF')}
                        </Button>
                    </form>
                )}
            </CardContent>
        </Card>
    );
}
