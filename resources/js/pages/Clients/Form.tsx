import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';

import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { clientsUrl } from '../../business/data';
import type { Client } from '../../business/data';

const fields = [
    { name: 'name', label: 'Nama klien', maxLength: 120, type: 'text', autoComplete: 'name', required: true },
    { name: 'company', label: 'Nama bisnis klien', maxLength: 120, type: 'text', autoComplete: 'organization' },
    { name: 'email', label: 'Email penagihan', maxLength: 254, type: 'email', autoComplete: 'email' },
    {
        name: 'whatsapp',
        label: 'Nomor WhatsApp',
        maxLength: 16,
        type: 'tel',
        autoComplete: 'tel',
        placeholder: '+6281234567890',
    },
] as const;

export default function ClientForm({ client }: { client: Client | null }) {
    const { t } = useLanguage();
    const form = useForm({
        name: client?.name ?? '',
        company: client?.company ?? '',
        email: client?.email ?? '',
        whatsapp: client?.whatsapp ?? '',
        billing_address: client?.billing_address ?? '',
        reminders_enabled: client?.reminders_enabled ?? false,
        whatsapp_opt_in: client?.whatsapp_opt_in ?? false,
    });
    const title = client ? t('Edit klien') : t('Tambah klien');
    const url = client ? `${clientsUrl}/${client.id}` : clientsUrl;

    return (
        <WorkspaceLayout title={title}>
            <BackLink href={url} />
            <PageHeading title={title} description={t('Atur identitas, alamat penagihan, dan kontak klien.')} />
            <form
                className="grid max-w-4xl gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (client) form.put(url);
                    else form.post(url);
                }}
            >
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Informasi klien')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-2">
                        {fields.map(({ name, label, ...input }) => (
                            <FormField key={name} name={name} label={label} error={form.errors[name]}>
                                <Input
                                    {...input}
                                    id={name}
                                    value={form.data[name]}
                                    {...invalidField(name, form.errors[name])}
                                    onChange={(event) => {
                                        form.setData(name, event.target.value);
                                        if (name === 'whatsapp') form.setData('whatsapp_opt_in', false);
                                        form.clearErrors(name);
                                    }}
                                />
                            </FormField>
                        ))}
                        <div className="sm:col-span-2">
                            <FormField
                                name="billing_address"
                                label={t('Alamat atau detail penagihan')}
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
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>{t('Izin pengingat')}</CardTitle>
                        <CardDescription>
                            {t('Hubungkan klien ke langganan agar jadwal pembayaran bisa digunakan untuk pengingat.')}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <Label htmlFor="client-reminders-enabled" className="flex items-start gap-3 leading-snug">
                            <Checkbox
                                id="client-reminders-enabled"
                                className="mt-0.5"
                                checked={form.data.reminders_enabled}
                                onCheckedChange={(checked) => form.setData('reminders_enabled', checked === true)}
                            />
                            {t('Izinkan pengingat pembayaran untuk klien ini')}
                        </Label>
                        <Label htmlFor="client-whatsapp-opt-in" className="flex items-start gap-3 leading-snug">
                            <Checkbox
                                id="client-whatsapp-opt-in"
                                className="mt-0.5"
                                checked={form.data.whatsapp_opt_in}
                                onCheckedChange={(checked) => form.setData('whatsapp_opt_in', checked === true)}
                            />
                            {t('Klien sudah menyetujui pengingat ke nomor WhatsApp di atas')}
                        </Label>
                    </CardContent>
                </Card>
                <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="outline" asChild>
                        <Link href={url}>{t('Batal')}</Link>
                    </Button>
                    <Button disabled={form.processing} type="submit">
                        {form.processing && <PendingIndicator />}
                        {form.processing ? t('Menyimpan…') : t('Simpan klien')}
                    </Button>
                </div>
            </form>
        </WorkspaceLayout>
    );
}
