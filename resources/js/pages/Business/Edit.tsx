import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { BellRing, Building2 } from 'lucide-react';

import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { businessUrl, remindersUrl } from '../../business/data';
import type { BusinessSettings } from '../../business/data';

export default function Edit({ settings }: { settings: BusinessSettings }) {
    const { t } = useLanguage();
    const form = useForm({
        name: settings.name ?? '',
        billing_address: settings.billing_address ?? '',
        payment_note: settings.payment_note ?? '',
    });
    return (
        <WorkspaceLayout title={t('Profil bisnis')}>
            <PageHeading
                title={t('Profil bisnis')}
                description={t('Atur data penerbit dan instruksi pembayaran untuk invoice baru dan email pengingat.')}
            />
            <div className="grid max-w-5xl items-start gap-5 @min-[46rem]/main:grid-cols-[minmax(0,1fr)_17rem]">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Building2 aria-hidden="true" className="size-4 text-primary" /> {t('Identitas penerbit')}
                        </CardTitle>
                        <CardDescription>{t('Data bawaan masih bisa disesuaikan di Invoice Builder.')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form
                            className="grid gap-4"
                            onSubmit={(event) => {
                                event.preventDefault();
                                form.put(businessUrl, { preserveScroll: true });
                            }}
                        >
                            <FormField name="name" label={t('Nama bisnis')} error={form.errors.name}>
                                <Input
                                    id="name"
                                    autoComplete="organization"
                                    maxLength={120}
                                    value={form.data.name}
                                    {...invalidField('name', form.errors.name)}
                                    onChange={(event) => form.setData('name', event.target.value)}
                                />
                            </FormField>
                            <FormField
                                name="billing_address"
                                label={t('Alamat dan kontak penerbit')}
                                error={form.errors.billing_address}
                            >
                                <Textarea
                                    id="billing_address"
                                    rows={3}
                                    maxLength={350}
                                    value={form.data.billing_address}
                                    {...invalidField('billing_address', form.errors.billing_address)}
                                    onChange={(event) => form.setData('billing_address', event.target.value)}
                                />
                            </FormField>
                            <FormField
                                name="payment_note"
                                label={t('Catatan pembayaran bawaan')}
                                error={form.errors.payment_note}
                            >
                                <Textarea
                                    id="payment_note"
                                    rows={4}
                                    maxLength={700}
                                    value={form.data.payment_note}
                                    placeholder={t('Contoh: nomor rekening, nama bank, dan pemilik rekening')}
                                    {...invalidField('payment_note', form.errors.payment_note)}
                                    onChange={(event) => form.setData('payment_note', event.target.value)}
                                />
                            </FormField>
                            <Button type="submit" disabled={form.processing} className="justify-self-end">
                                {form.processing && <PendingIndicator />}
                                {form.processing ? t('Menyimpan…') : t('Simpan profil')}
                            </Button>
                        </form>
                    </CardContent>
                </Card>
                <Card className="gap-3 bg-primary-subtle">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <BellRing aria-hidden="true" className="size-4 text-primary" /> {t('Pengingat pembayaran')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <p className="text-sm text-muted-foreground">
                            {t('Atur kanal dan jadwal pengiriman untuk klien yang sudah memberi izin.')}
                        </p>
                        <Button variant="outline" asChild className="justify-self-start">
                            <Link href={remindersUrl}>{t('Pengaturan pengingat')}</Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </WorkspaceLayout>
    );
}
