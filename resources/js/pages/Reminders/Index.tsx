import { useLanguage } from '@/i18n/language';
import { Form, Link, useForm, usePage } from '@inertiajs/react';
import { BellPlus, BellRing, Clock3, Mail, MailCheck, MessageCircle, Plug } from 'lucide-react';

import { useState } from 'react';

import { FormField, invalidField } from '@/components/form-field';
import { Badge } from '@/components/ui/badge';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { PaginatedTable } from '@/components/paginated-table';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { ConnectionStatus, ReminderConnections } from '../../business/ReminderConnections';
import type { ChannelStatus, EmailSettings, MetaSettings, WahaSettings } from '../../business/ReminderConnections';
import { ReminderEmailTemplate, type EmailTemplateSettings } from '../../business/ReminderEmailTemplate';
import { clientsUrl, remindersUrl } from '../../business/data';
import type { BusinessSettings } from '../../business/data';

interface Delivery {
    id: number;
    project_name: string;
    client_name: string;
    due_on: string;
    created_at: string;
    last_attempt_at: string | null;
    next_attempt_at: string | null;
    attempts: number;
    failure_reason: string | null;
    replacement_id: number | null;
    channel: 'email' | 'whatsapp';
    provider: 'resend' | 'meta' | 'waha' | null;
    stage: 'upcoming' | 'due';
    status: 'queued' | 'retrying' | 'processing' | 'sent' | 'failed' | 'unknown' | 'cancelled';
}

const status = {
    queued: { label: 'Dalam antrean', className: '' },
    retrying: { label: 'Menunggu percobaan ulang', className: 'bg-warning-muted text-warning' },
    processing: { label: 'Diproses', className: '' },
    sent: { label: 'Diterima penyedia', className: 'bg-success-muted text-success' },
    failed: { label: 'Tidak terkirim', className: 'bg-destructive-muted text-destructive' },
    unknown: { label: 'Perlu diperiksa', className: 'bg-warning-muted text-warning' },
    cancelled: { label: 'Dibatalkan', className: '' },
};

const attemptsDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    dateStyle: 'medium',
    timeStyle: 'short',
});

export default function Reminders({
    settings,
    channels,
    deliveries,
    email,
    meta,
    waha,
    email_template,
    max_attempts,
}: {
    settings: BusinessSettings;
    channels: ChannelStatus;
    email: EmailSettings;
    meta: MetaSettings;
    waha: WahaSettings;
    email_template: EmailTemplateSettings;
    deliveries: Delivery[];
    max_attempts: number;
}) {
    const { date, t } = useLanguage();
    const tab = new URLSearchParams(usePage().url.split('?')[1]).get('tab');
    const [activeTab, setActiveTab] = useState(tab === 'connections' || tab === 'email-template' ? tab : 'schedule');
    const form = useForm({
        reminders_enabled: settings.reminders_enabled,
        reminder_channel: settings.reminder_channel,
        whatsapp_provider: settings.whatsapp_provider,
        reminder_days: String(settings.reminder_days),
        reminder_on_due: settings.reminder_on_due,
    });
    const providers = [
        { name: 'Email', description: t('Resend'), configured: channels.email, icon: Mail },
        {
            name: 'WhatsApp',
            description: form.data.whatsapp_provider === 'waha' ? 'WAHA' : 'Meta Cloud API',
            configured: channels[form.data.whatsapp_provider],
            icon: MessageCircle,
        },
    ];

    return (
        <WorkspaceLayout title={t('Pengingat')}>
            <PageHeading
                title={t('Pengingat pembayaran')}
                description={t('Kirim pengingat otomatis mengikuti tanggal jatuh tempo dan izin kontak klien.')}
                badge={
                    <Badge
                        variant="secondary"
                        className={settings.reminders_enabled ? 'bg-success-muted text-success' : ''}
                    >
                        {settings.reminders_enabled ? t('Aktif') : t('Nonaktif')}
                    </Badge>
                }
            />
            <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4">
                <TabsList className="grid w-full grid-cols-3 sm:w-fit pointer-coarse:min-h-[3.25rem]">
                    <TabsTrigger value="schedule" aria-label={t('Jadwal & riwayat')}>
                        <Clock3 aria-hidden="true" className="hidden sm:block" />
                        <span className="sm:hidden">{t('Jadwal')}</span>
                        <span className="hidden sm:inline">{t('Jadwal & riwayat')}</span>
                    </TabsTrigger>
                    <TabsTrigger value="connections" aria-label={t('Konfigurasi kanal')}>
                        <Plug aria-hidden="true" className="hidden sm:block" />
                        <span className="sm:hidden">{t('Kanal')}</span>
                        <span className="hidden sm:inline">{t('Konfigurasi kanal')}</span>
                    </TabsTrigger>
                    <TabsTrigger value="email-template">
                        <MailCheck aria-hidden="true" className="hidden sm:block" /> {t('Template email')}
                    </TabsTrigger>
                </TabsList>
                <TabsContent value="connections">
                    <ReminderConnections channels={channels} email={email} meta={meta} waha={waha} />
                </TabsContent>
                <TabsContent value="email-template">
                    <ReminderEmailTemplate template={email_template} />
                </TabsContent>
                <TabsContent value="schedule">
                    <div className="mb-6 grid items-start gap-4 @min-[48rem]/main:grid-cols-[minmax(0,1fr)_19rem]">
                        <Card>
                            <CardHeader>
                                <CardTitle>{t('Pengaturan jadwal')}</CardTitle>
                                <CardDescription>
                                    {t(
                                        'Pengingat awal dikirim sekali dalam rentang yang dipilih. Pengiriman berjalan pukul 09.00–17.59 WITA.',
                                    )}
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form
                                    className="grid gap-4"
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        form.put(remindersUrl, { preserveScroll: true });
                                    }}
                                >
                                    <Label
                                        htmlFor="reminders-enabled"
                                        className="flex items-start gap-3 rounded-lg border p-3 leading-snug"
                                    >
                                        <Checkbox
                                            id="reminders-enabled"
                                            className="mt-0.5"
                                            checked={form.data.reminders_enabled}
                                            onCheckedChange={(checked) =>
                                                form.setData('reminders_enabled', checked === true)
                                            }
                                        />
                                        {t('Aktifkan pengiriman otomatis')}
                                    </Label>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField
                                            name="reminder_channel"
                                            label={t('Kanal pengiriman')}
                                            error={form.errors.reminder_channel}
                                        >
                                            <ChoiceSelect
                                                id="reminder_channel"
                                                value={form.data.reminder_channel}
                                                {...invalidField('reminder_channel', form.errors.reminder_channel)}
                                                onValueChange={(value) =>
                                                    form.setData(
                                                        'reminder_channel',
                                                        value as BusinessSettings['reminder_channel'],
                                                    )
                                                }
                                            >
                                                <SelectItem value="email">Email</SelectItem>
                                                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                                                <SelectItem value="both">{t('Email dan WhatsApp')}</SelectItem>
                                            </ChoiceSelect>
                                        </FormField>
                                        <FormField
                                            name="reminder_days"
                                            label={t('Hari sebelum jatuh tempo')}
                                            error={form.errors.reminder_days}
                                        >
                                            <Input
                                                id="reminder_days"
                                                type="number"
                                                min={1}
                                                max={30}
                                                required
                                                value={form.data.reminder_days}
                                                {...invalidField('reminder_days', form.errors.reminder_days)}
                                                onChange={(event) => form.setData('reminder_days', event.target.value)}
                                            />
                                        </FormField>
                                    </div>
                                    {form.data.reminder_channel !== 'email' && (
                                        <FormField
                                            name="whatsapp_provider"
                                            label={t('Penyedia WhatsApp')}
                                            error={form.errors.whatsapp_provider}
                                        >
                                            <ChoiceSelect
                                                id="whatsapp_provider"
                                                className="w-full"
                                                value={form.data.whatsapp_provider}
                                                {...invalidField('whatsapp_provider', form.errors.whatsapp_provider)}
                                                onValueChange={(value) => {
                                                    form.setData(
                                                        'whatsapp_provider',
                                                        value as BusinessSettings['whatsapp_provider'],
                                                    );
                                                    form.clearErrors('whatsapp_provider', 'reminder_channel');
                                                }}
                                            >
                                                <SelectItem value="meta">{t('Meta Cloud API · Resmi')}</SelectItem>
                                                <SelectItem value="waha">{t('WAHA · Tidak resmi')}</SelectItem>
                                            </ChoiceSelect>
                                        </FormField>
                                    )}
                                    <Label htmlFor="reminder-on-due" className="flex items-start gap-3 leading-snug">
                                        <Checkbox
                                            id="reminder-on-due"
                                            checked={form.data.reminder_on_due}
                                            onCheckedChange={(checked) =>
                                                form.setData('reminder_on_due', checked === true)
                                            }
                                        />
                                        {t('Kirim juga pada hari jatuh tempo')}
                                    </Label>
                                    <Button type="submit" disabled={form.processing} className="justify-self-end">
                                        {form.processing && <PendingIndicator />}
                                        {form.processing ? t('Menyimpan…') : t('Simpan pengingat')}
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                        <Card className="gap-3">
                            <CardHeader>
                                <CardTitle>{t('Koneksi kanal')}</CardTitle>
                            </CardHeader>
                            <CardContent className="grid gap-3">
                                {providers.map(({ name, description, configured, icon: Icon }) => (
                                    <div key={name} className="flex flex-wrap items-center gap-2">
                                        <Icon aria-hidden="true" className="size-4 text-primary" />
                                        <div className="mr-auto">
                                            <p className="text-sm font-medium">{name}</p>
                                            <p className="text-xs text-muted-foreground">{description}</p>
                                        </div>
                                        <ConnectionStatus configured={configured} />
                                    </div>
                                ))}
                                <div className="grid gap-2 border-t pt-3">
                                    <p className="text-xs text-muted-foreground">
                                        {t(
                                            'Hubungkan klien ke langganan dan lengkapi kontak serta izin pengirimannya.',
                                        )}
                                    </p>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="justify-self-start"
                                        onClick={() => setActiveTab('connections')}
                                    >
                                        <Plug aria-hidden="true" /> {t('Buka konfigurasi')}
                                    </Button>
                                    <Button variant="outline" size="sm" className="justify-self-start" asChild>
                                        <Link href={clientsUrl}>{t('Kelola kontak klien')}</Link>
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                    <Card className="min-w-0 overflow-hidden pb-0">
                        <CardHeader>
                            <CardTitle>{t('Riwayat pengiriman')}</CardTitle>
                            <CardDescription>
                                {t('50 pengingat terakhir · Hingga')} {max_attempts - 1}{' '}
                                {t('percobaan ulang · Waktu Makassar')}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="border-t px-0">
                            {deliveries.length ? (
                                <PaginatedTable
                                    rows={deliveries}
                                    scrollLabel={t('Gulir riwayat pengingat')}
                                    aria-label={t('Riwayat pengingat')}
                                >
                                    {(pageRows) => (
                                        <>
                                            <TableHeader className="bg-muted/70">
                                                <TableRow>
                                                    <TableHead className="pl-4">{t('Proyek / Klien')}</TableHead>
                                                    <TableHead className="hidden @min-[36rem]/main:table-cell">
                                                        {t('Jatuh tempo')}
                                                    </TableHead>
                                                    <TableHead className="hidden @min-[36rem]/main:table-cell">
                                                        {t('Kanal')}
                                                    </TableHead>
                                                    <TableHead className="hidden @min-[36rem]/main:table-cell">
                                                        {t('Waktu percobaan')}
                                                    </TableHead>
                                                    <TableHead>Status</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {pageRows.map((item) => (
                                                    <TableRow key={item.id}>
                                                        <TableCell className="max-w-60 py-3 pl-4 whitespace-normal @min-[36rem]/main:min-w-36">
                                                            <p className="font-semibold wrap-anywhere">
                                                                {item.project_name}
                                                            </p>
                                                            <p className="text-xs wrap-anywhere text-muted-foreground">
                                                                {item.client_name}
                                                            </p>
                                                            <p className="mt-1 text-xs text-muted-foreground @min-[36rem]/main:hidden">
                                                                {channelName(item)} ·{' '}
                                                                {item.stage === 'due'
                                                                    ? t('Saat jatuh tempo')
                                                                    : t('Pengingat awal')}
                                                            </p>
                                                            <p className="text-xs text-muted-foreground @min-[36rem]/main:hidden">
                                                                {t('Jatuh tempo')} {date(item.due_on)}
                                                            </p>
                                                            <time
                                                                dateTime={item.last_attempt_at ?? item.created_at}
                                                                className="text-xs text-muted-foreground @min-[36rem]/main:hidden"
                                                            >
                                                                {attemptsDate.format(
                                                                    new Date(item.last_attempt_at ?? item.created_at),
                                                                )}
                                                            </time>
                                                        </TableCell>
                                                        <TableCell className="hidden @min-[36rem]/main:table-cell">
                                                            {date(item.due_on)}
                                                            <p className="text-xs text-muted-foreground">
                                                                {item.stage === 'due'
                                                                    ? t('Saat jatuh tempo')
                                                                    : t('Pengingat awal')}
                                                            </p>
                                                        </TableCell>
                                                        <TableCell className="hidden @min-[36rem]/main:table-cell">
                                                            {channelName(item)}
                                                        </TableCell>
                                                        <TableCell className="hidden @min-[36rem]/main:table-cell">
                                                            <time dateTime={item.last_attempt_at ?? item.created_at}>
                                                                {attemptsDate.format(
                                                                    new Date(item.last_attempt_at ?? item.created_at),
                                                                )}
                                                            </time>
                                                        </TableCell>
                                                        <TableCell className="max-w-40 py-3 pr-3 whitespace-normal @min-[36rem]/main:max-w-80">
                                                            <DeliveryOutcome item={item} maxAttempts={max_attempts} />
                                                        </TableCell>
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </>
                                    )}
                                </PaginatedTable>
                            ) : (
                                <div className="grid justify-items-center gap-2 px-4 py-9 text-center">
                                    <BellRing aria-hidden="true" className="size-6 text-muted-foreground" />
                                    <p className="font-semibold">{t('Belum ada percobaan pengiriman')}</p>
                                    <p className="text-sm text-muted-foreground">
                                        {t('Aktifkan jadwal setelah kanal dan kontak klien siap.')}
                                    </p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </WorkspaceLayout>
    );
}

function DeliveryOutcome({ item, maxAttempts }: { item: Delivery; maxAttempts: number }) {
    const { t } = useLanguage();
    const outcome = status[item.status];
    return (
        <div className="grid justify-items-start gap-1.5 text-xs wrap-anywhere">
            <Badge variant="secondary" className={`h-auto whitespace-normal ${outcome.className}`}>
                {t(outcome.label)}
            </Badge>
            <p className="text-muted-foreground">
                {t('Percobaan')} {item.attempts}/{maxAttempts}
            </p>
            {item.failure_reason && <p className="leading-relaxed">{item.failure_reason}</p>}
            {item.status === 'retrying' && item.next_attempt_at && (
                <p className="text-muted-foreground">
                    {t('Paling cepat')}{' '}
                    <time dateTime={item.next_attempt_at}>{attemptsDate.format(new Date(item.next_attempt_at))}</time>
                </p>
            )}
            {item.replacement_id ? (
                <p className="text-muted-foreground">
                    {t('Pengingat pengganti #')}
                    {item.replacement_id}
                </p>
            ) : (
                (item.status === 'failed' || item.status === 'unknown') && (
                    <Form
                        action={`/reminders/deliveries/${item.id}/replacement`}
                        method="post"
                        options={{ preserveScroll: true }}
                    >
                        {({ processing }) => (
                            <Button
                                disabled={processing}
                                type="submit"
                                variant="outline"
                                size="sm"
                                className="h-auto max-w-full whitespace-normal"
                            >
                                {processing ? <PendingIndicator /> : <BellPlus aria-hidden="true" />}{' '}
                                {t('Buat pengingat baru')}
                            </Button>
                        )}
                    </Form>
                )
            )}
        </div>
    );
}

function channelName(item: Delivery) {
    if (item.channel === 'email') return 'Email';
    if (item.provider === 'meta') return 'WhatsApp · Meta';
    if (item.provider === 'waha') return 'WhatsApp · WAHA';
    return 'WhatsApp';
}
