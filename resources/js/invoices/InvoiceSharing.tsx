import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { Copy, Link2, Mail } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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

export function InvoiceSharing({
    path,
    portal,
    recipient,
}: {
    path: string;
    portal: string | null;
    recipient: string | null;
}) {
    const { t } = useLanguage();
    const [sending, setSending] = useState(false);
    const sharing = useForm<{ invoice: string }>({ invoice: '' });
    const email = useForm<{ invoice: string }>({ invoice: '' });
    return (
        <Card>
            <CardHeader>
                <CardTitle>{t('Bagikan invoice')}</CardTitle>
                <CardDescription>
                    {t(
                        'Tautan memungkinkan klien melihat saldo, mengunduh PDF, dan melihat riwayat pembayaran selama 14 hari.',
                    )}
                </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
                <div className="flex flex-wrap gap-2">
                    {recipient && (
                        <AlertDialog open={sending} onOpenChange={setSending}>
                            <AlertDialogTrigger asChild>
                                <Button variant="outline">
                                    <Mail /> {t('Kirim invoice')}
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>{t('Kirim invoice ke klien?')}</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        {t('PDF final akan dikirim ke')} {recipient}.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                {email.errors.invoice && (
                                    <p className="text-sm text-destructive">{email.errors.invoice}</p>
                                )}
                                <AlertDialogFooter>
                                    <AlertDialogCancel disabled={email.processing}>{t('Kembali')}</AlertDialogCancel>
                                    <Button
                                        disabled={email.processing}
                                        onClick={() =>
                                            email.post(`${path}/send`, {
                                                preserveScroll: true,
                                                onSuccess: () => setSending(false),
                                            })
                                        }
                                    >
                                        {email.processing ? t('Mengirim…') : t('Kirim invoice')}
                                    </Button>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                    {portal ? (
                        <>
                            <Button
                                variant="outline"
                                onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(
                                            new URL(portal, window.location.origin).href,
                                        );
                                        toast.success(t('Tautan klien disalin.'));
                                    } catch {
                                        toast.error(t('Tautan belum bisa disalin. Buka dan salin dari bilah alamat.'));
                                    }
                                }}
                            >
                                <Copy /> {t('Salin tautan')}
                            </Button>
                            <Button variant="link" asChild>
                                <a href={portal} target="_blank" rel="noreferrer">
                                    {t('Buka portal')}
                                </a>
                            </Button>
                            <DangerConfirmation
                                title={t('Cabut tautan klien?')}
                                description={t('Tautan yang sudah dibagikan akan kedaluwarsa saat ini juga.')}
                                confirmLabel={t('Cabut tautan')}
                                trigger={
                                    <Button variant="destructive" disabled={sharing.processing}>
                                        {t('Cabut tautan')}
                                    </Button>
                                }
                                onConfirm={() => sharing.delete(`${path}/portal`, { preserveScroll: true })}
                            />
                        </>
                    ) : (
                        <Button
                            variant="outline"
                            disabled={sharing.processing}
                            onClick={() => sharing.post(`${path}/portal`, { preserveScroll: true })}
                        >
                            <Link2 /> {sharing.processing ? t('Membuat…') : t('Buat tautan klien')}
                        </Button>
                    )}
                </div>
                {sharing.errors.invoice && <p className="text-sm text-destructive">{sharing.errors.invoice}</p>}
            </CardContent>
        </Card>
    );
}
