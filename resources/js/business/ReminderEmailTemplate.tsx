import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import type { Editor, JSONContent } from '@tiptap/react';
import { Eye, Plus, RotateCcw, Save } from 'lucide-react';
import { Fragment, lazy, Suspense, useRef, useState } from 'react';

import { FormField, invalidField } from '@/components/form-field';
import { EmailEditorSkeleton, InvoicePreviewSkeleton, PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { invoiceAdjustments, invoiceLines, invoiceNumber, invoiceTotals, type Invoice } from '../invoices/invoice';
import { formatRupiah } from '../subscriptions/subscription';
import { EmailCopy, plainEmailDocument } from './email-document';

const EmailRichEditor = lazy(() => import('./EmailRichEditor'));
const EmailInvoicePreview = lazy(() => import('./EmailInvoicePreview'));

type TemplateFields = { subject: string; body: string };
const subjectLimit = 160;

export interface EmailTemplateSettings extends TemplateFields {
    body_document: JSONContent | null;
    defaults: TemplateFields;
    variables: { key: string; label: string; sample: string }[];
}

export function ReminderEmailTemplate({ template }: { template: EmailTemplateSettings }) {
    const { date, t } = useLanguage();
    const form = useForm({
        subject: template.subject,
        body: template.body,
        body_document: template.body_document ? JSON.stringify(template.body_document) : '',
    });
    const [editor, setEditor] = useState<Editor | null>(null);
    const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
    const [withInvoice, setWithInvoice] = useState(true);
    const [activeField, setActiveField] = useState<keyof TemplateFields>('body');
    const subjectInput = useRef<HTMLInputElement>(null);
    const sample = Object.fromEntries(template.variables.map(({ key, sample }) => [key, sample]));
    if (previewInvoice) {
        const { project, due_on, customization } = previewInvoice;
        sample.nama_klien = project.client_name;
        sample.nama_proyek = project.project_name;
        sample.domain = project.domain;
        sample.jatuh_tempo = due_on ? date(due_on) : '—';
        sample.nominal = formatRupiah(invoiceTotals(project, customization?.billing).total);
        sample.nomor_invoice = invoiceNumber(previewInvoice.id);
    }
    if (!withInvoice) sample.nomor_invoice = 'belum tersedia';
    const lines =
        withInvoice && previewInvoice
            ? [
                  ...invoiceLines(previewInvoice.project, previewInvoice.customization?.billing),
                  ...invoiceAdjustments(previewInvoice.project, previewInvoice.customization?.billing).filter(
                      ({ label }) => label !== 'Subtotal',
                  ),
              ]
            : [];

    const render = (value: string) => value.replace(/\{\{([a-z_]+)\}\}/g, (token, key: string) => sample[key] ?? token);
    const subject = Array.from(render(form.data.subject).replace(/\s+/g, ' ').trim()).slice(0, subjectLimit).join('');
    const document: JSONContent = form.data.body_document
        ? (JSON.parse(form.data.body_document) as JSONContent)
        : plainEmailDocument(form.data.body);

    function insert(key: string) {
        const token = `{{${key}}}`;
        if (activeField === 'body') {
            editor?.chain().focus().insertContent({ type: 'text', text: token }).run();
            return;
        }
        const input = subjectInput.current;
        if (!input) return;
        const value = form.data.subject;
        const start = input.selectionStart ?? value.length;
        const end = input.selectionEnd ?? value.length;
        const updated = value.slice(0, start) + token + value.slice(end);
        if (updated.length > input.maxLength) return;
        form.setData('subject', updated);
        requestAnimationFrame(() => {
            input.focus();
            input.setSelectionRange(start + token.length, start + token.length);
        });
    }

    return (
        <div className="grid min-w-0 items-start gap-4 @min-[53rem]/main:grid-cols-2">
            <Card className="min-w-0">
                <CardHeader>
                    <CardTitle>{t('Template email pengingat')}</CardTitle>
                    <CardDescription>
                        {t('Atur subjek dan isi email untuk pengingat sebelum dan saat jatuh tempo.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form
                        className="grid gap-5"
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (form.data.body.trim()) form.put('/reminders/email-template', { preserveScroll: true });
                        }}
                    >
                        <FormField name="subject" label={t('Subjek email')} error={form.errors.subject}>
                            <Input
                                id="subject"
                                ref={subjectInput}
                                value={form.data.subject}
                                maxLength={subjectLimit}
                                required
                                onFocus={() => setActiveField('subject')}
                                onChange={(event) => form.setData('subject', event.target.value)}
                                {...invalidField('subject', form.errors.subject)}
                            />
                        </FormField>
                        <FormField
                            name="body"
                            label={<span id="email-body-label">{t('Isi email')}</span>}
                            error={form.errors.body ?? form.errors.body_document}
                        >
                            <Suspense fallback={<EmailEditorSkeleton />}>
                                <EmailRichEditor
                                    content={document}
                                    onReady={setEditor}
                                    onFocus={() => setActiveField('body')}
                                    onChange={(content, body) => {
                                        form.setData((current) => ({
                                            ...current,
                                            body,
                                            body_document: JSON.stringify(content),
                                        }));
                                    }}
                                    error={form.errors.body ?? form.errors.body_document}
                                />
                            </Suspense>
                            <p id="email-body-help" className="text-xs text-muted-foreground">
                                {t('Maksimal 3.000 karakter.')} {form.data.body.length.toLocaleString('id-ID')}{' '}
                                {t('karakter.')}
                            </p>
                        </FormField>
                        <div className="grid gap-2">
                            <p className="text-sm font-medium">
                                {t('Sisipkan ke')} {activeField === 'subject' ? 'subjek' : t('isi email')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                {t('Pilih variabel untuk mengisi data setiap klien secara otomatis.')}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {template.variables.map(({ key, label }) => (
                                    <Button
                                        key={key}
                                        size="xs"
                                        type="button"
                                        variant="outline"
                                        onClick={() => insert(key)}
                                    >
                                        <Plus aria-hidden="true" />
                                        {t(label)}
                                    </Button>
                                ))}
                            </div>
                        </div>
                        <Separator />
                        <div className="flex flex-wrap justify-end gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={!editor}
                                onClick={() => {
                                    form.setData({ ...template.defaults, body_document: '' });
                                    editor?.commands.setContent(plainEmailDocument(template.defaults.body), {
                                        emitUpdate: false,
                                    });
                                }}
                            >
                                <RotateCcw aria-hidden="true" /> {t('Muat template awal')}
                            </Button>
                            <Button
                                disabled={
                                    form.processing ||
                                    !form.isDirty ||
                                    !form.data.body.trim() ||
                                    form.data.body.length > 3000
                                }
                            >
                                {form.processing ? <PendingIndicator /> : <Save aria-hidden="true" />}
                                {form.processing ? t('Menyimpan…') : t('Simpan template')}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
            <Card className="min-w-0">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Eye aria-hidden="true" className="size-4 text-muted-foreground" /> {t('Pratinjau email')}
                    </CardTitle>
                    <CardDescription>{t('Contoh email dengan data klien dan tagihan.')}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="preview-invoice">{t('Contoh dengan invoice')}</Label>
                        <Checkbox
                            id="preview-invoice"
                            checked={withInvoice}
                            onCheckedChange={(checked) => setWithInvoice(checked === true)}
                        />
                    </div>
                    <div className="min-w-0 rounded-lg border bg-muted/40 p-2 sm:p-3">
                        <div className="grid gap-1 px-2 pt-1 pb-3">
                            <p className="text-xs text-muted-foreground">{t('Subjek')}</p>
                            <p className="text-sm font-semibold wrap-anywhere">{subject || '—'}</p>
                        </div>
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900">
                            <div className="bg-[#17274a] px-4 py-3 text-sm font-semibold wrap-anywhere text-white sm:px-5">
                                {sample.nama_bisnis}
                            </div>
                            <div className="grid gap-4 p-4 sm:p-5">
                                <p className="text-lg font-semibold tracking-tight">{t('Pengingat pembayaran')}</p>
                                <EmailCopy document={document} render={render} />
                                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                                    <p className="text-sm font-semibold">{t('Rincian tagihan')}</p>
                                    <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                                        <dt>{t('Proyek')}</dt>
                                        <dd className="text-right wrap-anywhere">{sample.nama_proyek}</dd>
                                        <dt>{t('Jatuh tempo')}</dt>
                                        <dd className="text-right">{sample.jatuh_tempo}</dd>
                                        {lines.map(({ label, amount }, index) => (
                                            <Fragment key={index}>
                                                <dt className="wrap-anywhere">{t(label)}</dt>
                                                <dd className="text-right">{formatRupiah(amount)}</dd>
                                            </Fragment>
                                        ))}
                                        <dt className="font-semibold">{t('Total tagihan')}</dt>
                                        <dd className="text-right font-semibold">{sample.nominal}</dd>
                                    </dl>
                                </div>
                                {withInvoice && (
                                    <Suspense fallback={<InvoicePreviewSkeleton />}>
                                        <EmailInvoicePreview business={sample.nama_bisnis} onLoad={setPreviewInvoice} />
                                    </Suspense>
                                )}
                            </div>
                        </div>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                        {t(
                            'PDF dilampirkan otomatis jika invoice tersimpan cocok dengan klien, proyek, dan tanggal jatuh tempo. Rincian tagihan tetap tampil ketika belum ada invoice yang cocok.',
                        )}
                    </p>
                </CardContent>
            </Card>
        </div>
    );
}
