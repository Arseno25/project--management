import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { BadgeCheck, KeyRound, Mail, MessageCircle, Server } from 'lucide-react';

import { FormField, invalidField } from '@/components/form-field';
import { Badge } from '@/components/ui/badge';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { ComponentProps, ReactNode } from 'react';
import { remindersUrl } from './data';

type Provider = 'email' | 'meta' | 'waha';
export type ChannelStatus = Record<Provider, boolean> & { waha_endpoint: boolean };
export type EmailSettings = {
    key_saved: boolean;
    sender_email: string | null;
    sender_name: string | null;
    reply_to: string | null;
};
export type MetaSettings = {
    token_saved: boolean;
    phone_id: string | null;
    version: string | null;
    template: string | null;
    language: string | null;
};
export type WahaSettings = { key_saved: boolean; session: string | null };

type Field = {
    key: string;
    label: string;
    value?: string | null;
    type?: ComponentProps<typeof Input>['type'];
    placeholder?: string;
    maxLength: number;
    secretSaved?: boolean;
};

export function ConnectionStatus({ configured }: { configured: boolean }) {
    const { t } = useLanguage();
    return (
        <Badge variant="secondary" className={configured ? 'bg-success-muted text-success' : ''}>
            {configured && <BadgeCheck aria-hidden="true" />}
            {configured ? t('Terkonfigurasi') : t('Perlu konfigurasi')}
        </Badge>
    );
}

export function ReminderConnections({
    channels,
    email,
    meta,
    waha,
}: {
    channels: ChannelStatus;
    email: EmailSettings;
    meta: MetaSettings;
    waha: WahaSettings;
}) {
    const { t } = useLanguage();
    return (
        <div className="grid gap-4 @min-[58rem]/main:grid-cols-2">
            <ConnectionForm
                provider="email"
                title={t('Email · Resend')}
                icon={Mail}
                configured={channels.email}
                description={t('Gunakan alamat pengirim dari domain yang sudah diverifikasi di Resend.')}
                fields={[
                    {
                        key: 'sender_email',
                        label: t('Email pengirim'),
                        type: 'email',
                        value: email.sender_email,
                        maxLength: 254,
                    },
                    { key: 'sender_name', label: t('Nama pengirim'), value: email.sender_name, maxLength: 120 },
                    {
                        key: 'reply_to',
                        label: t('Email balasan'),
                        type: 'email',
                        value: email.reply_to,
                        maxLength: 254,
                    },
                    {
                        key: 'resend_key',
                        label: 'API key Resend',
                        type: 'password',
                        secretSaved: email.key_saved,
                        maxLength: 512,
                    },
                ]}
            />
            <ConnectionForm
                provider="meta"
                title={t('WhatsApp resmi · Meta')}
                icon={BadgeCheck}
                configured={channels.meta}
                description={t('Gunakan WhatsApp Cloud API dan template utility yang sudah disetujui Meta.')}
                fields={[
                    { key: 'phone_id', label: 'Phone Number ID', value: meta.phone_id, maxLength: 32 },
                    {
                        key: 'version',
                        label: t('Versi Graph API'),
                        value: meta.version,
                        placeholder: 'v27.0',
                        maxLength: 12,
                    },
                    {
                        key: 'template',
                        label: t('Nama template'),
                        value: meta.template,
                        placeholder: 'pengingat_pembayaran',
                        maxLength: 120,
                    },
                    {
                        key: 'language',
                        label: t('Bahasa template'),
                        value: meta.language,
                        placeholder: 'id',
                        maxLength: 12,
                    },
                    {
                        key: 'access_token',
                        label: t('Access token Meta'),
                        type: 'password',
                        secretSaved: meta.token_saved,
                        maxLength: 2048,
                    },
                ]}
                footer={
                    <p className="text-xs leading-relaxed text-muted-foreground">
                        {t('Urutan variabel template: nama klien, nama proyek, tanggal jatuh tempo, dan nominal.')}
                    </p>
                }
            />
            <ConnectionForm
                provider="waha"
                title={t('WhatsApp tidak resmi · WAHA')}
                icon={MessageCircle}
                configured={channels.waha}
                description={t('Gunakan gateway WAHA self-hosted dengan sesi WhatsApp yang sudah terhubung.')}
                fields={[
                    {
                        key: 'session',
                        label: t('Nama sesi WAHA'),
                        value: waha.session,
                        placeholder: 'default',
                        maxLength: 80,
                    },
                    {
                        key: 'waha_key',
                        label: t('API key WAHA'),
                        type: 'password',
                        secretSaved: waha.key_saved,
                        maxLength: 512,
                    },
                ]}
                footer={
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Server aria-hidden="true" className="size-4 shrink-0" />
                        {channels.waha_endpoint
                            ? t('Alamat gateway sudah diatur di server.')
                            : t('Isi WAHA_BASE_URL pada konfigurasi server.')}
                    </div>
                }
            />
            <Card className="gap-3 bg-primary-subtle @min-[58rem]/main:self-start">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <KeyRound aria-hidden="true" className="size-4 text-primary" /> {t('Penyimpanan kredensial')}
                    </CardTitle>
                    <CardDescription>
                        {t(
                            'Kunci API dan token disimpan terenkripsi. Kosongkan kolom kunci saat menyimpan untuk memakai nilai yang sudah ada atau konfigurasi server.',
                        )}
                    </CardDescription>
                </CardHeader>
            </Card>
        </div>
    );
}

function ConnectionForm({
    provider,
    title,
    icon: Icon,
    configured,
    description,
    fields,
    footer,
}: {
    provider: Provider;
    title: string;
    icon: typeof Mail;
    configured: boolean;
    description: string;
    fields: Field[];
    footer?: ReactNode;
}) {
    const { t } = useLanguage();
    const form = useForm<Record<string, string>>(
        Object.fromEntries(fields.map(({ key, value }) => [key, value ?? ''])),
    );
    const actionLabel = { email: 'Simpan email', meta: 'Simpan WhatsApp resmi', waha: 'Simpan WAHA' }[provider];
    const secret = { email: 'resend_key', meta: 'access_token', waha: 'waha_key' }[provider];

    return (
        <Card className="@container/connection min-w-0 gap-4">
            <CardHeader className="max-sm:flex max-sm:flex-col">
                <CardTitle className="flex items-center gap-2">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" /> {title}
                </CardTitle>
                <CardDescription>{description}</CardDescription>
                <CardAction className="max-sm:self-start">
                    <ConnectionStatus configured={configured} />
                </CardAction>
            </CardHeader>
            <CardContent>
                <form
                    autoComplete="off"
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.put(`${remindersUrl}/connections/${provider}`, {
                            preserveScroll: true,
                            onSuccess: () => {
                                form.setData(secret, '');
                                form.setDefaults(secret, '');
                            },
                        });
                    }}
                >
                    <div className="grid gap-4 @min-[27rem]/connection:grid-cols-2">
                        {fields.map(({ key, label, type, placeholder, maxLength, secretSaved }) => {
                            const id = `${provider}-${key}`;
                            return (
                                <FormField key={id} name={id} label={label} error={form.errors[key]}>
                                    <Input
                                        id={id}
                                        type={type}
                                        maxLength={maxLength}
                                        autoComplete={type === 'password' ? 'new-password' : 'off'}
                                        value={form.data[key] ?? ''}
                                        placeholder={secretSaved ? t('Kunci tersimpan') : placeholder}
                                        {...invalidField(id, form.errors[key])}
                                        onChange={(event) => {
                                            form.setData(key, event.target.value);
                                            form.clearErrors(key);
                                        }}
                                    />
                                </FormField>
                            );
                        })}
                    </div>
                    {footer}
                    <Button type="submit" className="justify-self-end" disabled={form.processing}>
                        {form.processing && <PendingIndicator />}
                        {form.processing ? t('Menyimpan…') : actionLabel}
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}
