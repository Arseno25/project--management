import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { Ban, FileCheck2 } from 'lucide-react';
import { useId, useState, type ReactElement } from 'react';

import { FormField, invalidField } from '@/components/form-field';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export function RequestInvoiceReview({ path }: { path: string }) {
    const { t } = useLanguage();
    const form = useForm<{ invoice: string }>({ invoice: '' });
    return (
        <Button
            disabled={form.processing}
            onClick={() => {
                form.post(path, {
                    preserveScroll: true,
                    onError: ({ invoice }) => {
                        if (invoice) toast.error(invoice);
                    },
                });
            }}
        >
            <FileCheck2 />
            {form.processing ? t('Mengajukan…') : t('Ajukan persetujuan')}
        </Button>
    );
}

export function PublishInvoice({ path }: { path: string }) {
    const { t } = useLanguage();
    const [open, setOpen] = useState(false);
    const form = useForm<{ invoice: string }>({ invoice: '' });
    return (
        <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>
                <Button>
                    <FileCheck2 /> {t('Terbitkan invoice')}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{t('Terbitkan invoice?')}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('Nomor dan PDF final akan diarsipkan. Setelah terbit, perubahan dicatat sebagai koreksi.')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                {form.errors.invoice && <p className="text-sm text-destructive">{form.errors.invoice}</p>}
                <AlertDialogFooter>
                    <AlertDialogCancel disabled={form.processing}>{t('Kembali')}</AlertDialogCancel>
                    <Button
                        disabled={form.processing}
                        onClick={() => {
                            form.post(path, {
                                preserveScroll: true,
                                onSuccess: () => setOpen(false),
                                onError: ({ invoice }) => {
                                    if (invoice) toast.error(invoice);
                                },
                            });
                        }}
                    >
                        {form.processing ? t('Menerbitkan…') : t('Terbitkan invoice')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export function VoidInvoice({ path }: { path: string }) {
    const { t } = useLanguage();
    return (
        <InvoiceReasonDialog
            path={path}
            title={t('Batalkan invoice?')}
            description={t('Invoice tidak lagi ditagih. Dokumen asli dan alasan pembatalan tetap ada di riwayat.')}
            trigger={
                <Button variant="destructive">
                    <Ban /> {t('Batalkan invoice')}
                </Button>
            }
            action={t('Batalkan invoice')}
        />
    );
}

export function InvoiceReasonDialog({
    path,
    title,
    description,
    trigger,
    action,
}: {
    path: string;
    title: string;
    description: string;
    trigger: ReactElement;
    action: string;
}) {
    const { t } = useLanguage();
    const [open, setOpen] = useState(false);
    const field = useId();
    const form = useForm({ reason: '' });
    return (
        <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    <AlertDialogDescription>{description}</AlertDialogDescription>
                </AlertDialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.delete(path, {
                            preserveScroll: true,
                            onSuccess: () => {
                                form.reset();
                                setOpen(false);
                            },
                        });
                    }}
                >
                    <FormField name={field} label={t('Alasan')} error={form.errors.reason}>
                        <Textarea
                            id={field}
                            value={form.data.reason}
                            onChange={(event) => form.setData('reason', event.target.value)}
                            minLength={5}
                            maxLength={350}
                            required
                            {...invalidField(field, form.errors.reason)}
                        />
                    </FormField>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={form.processing}>{t('Kembali')}</AlertDialogCancel>
                        <Button type="submit" variant="destructive" disabled={form.processing}>
                            {form.processing ? t('Menyimpan…') : action}
                        </Button>
                    </AlertDialogFooter>
                </form>
            </AlertDialogContent>
        </AlertDialog>
    );
}
