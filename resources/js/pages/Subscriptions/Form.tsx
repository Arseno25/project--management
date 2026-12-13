import { useLanguage } from '@/i18n/language';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { Link, useForm, usePage } from '@inertiajs/react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { PendingIndicator } from '@/components/loading-skeletons';
import { StickySummary } from '@/components/sticky-summary';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/form-field';

import { CostSummary } from '../../subscriptions/CostSummary';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { SubscriptionPeriod, durationMonths, initialDuration } from '../../subscriptions/SubscriptionPeriod';
import { subscriptionsUrl } from '../../subscriptions/subscription';
import {
    ProjectPricingFields,
    chargeLabelId,
    maxExtraCharges,
    type ChargeDraft,
    type ExtraChargeField,
} from '../../subscriptions/ProjectPricingFields';
import { clientsUrl } from '../../business/data';
import type { ClientOption } from '../../business/data';
import type { Subscription } from '../../subscriptions/subscription';

const textFields = [
    { name: 'project_name', label: 'Nama proyek', placeholder: 'Website Studio Rimba', maxLength: 120 },
    { name: 'client_name', label: 'Nama klien', placeholder: 'Studio Rimba', maxLength: 120 },
    { name: 'domain', label: 'Domain', placeholder: 'studiorimba.id', maxLength: 253 },
    { name: 'hosting', label: 'Hosting', placeholder: 'Nama penyedia atau paket hosting', maxLength: 120 },
] as const;

export default function SubscriptionForm({
    subscription,
    today,
    clients,
}: {
    subscription: Subscription | null;
    today: string;
    clients: ClientOption[];
}) {
    const { t } = useLanguage();
    const presetId = new URLSearchParams(usePage().url.split('?')[1]).get('client');
    const selectedClient = clients.find(
        (client) => String(client.id) === (subscription ? String(subscription.client_id) : presetId),
    );
    const [duration, setDuration] = useState(() => initialDuration(subscription?.period_months));
    const nextChargeKey = useRef(subscription?.extra_charges?.length ?? 0);
    const form = useForm({
        project_name: subscription?.project_name ?? '',
        client_name: selectedClient?.name ?? subscription?.client_name ?? '',
        client_id: String(selectedClient?.id ?? ''),
        domain: subscription?.domain ?? '',
        hosting: subscription?.hosting ?? '',
        live_on: subscription?.live_on ?? '',
        period_months: subscription?.period_months ?? 0,
        domain_price: subscription?.domain_price.toString() ?? '',
        hosting_price: subscription?.hosting_price.toString() ?? '',
        service_price: subscription?.service_price.toString() ?? '',
        domain_cost: subscription?.domain_cost?.toString() ?? '',
        hosting_cost: subscription?.hosting_cost?.toString() ?? '',
        service_cost: subscription?.service_cost?.toString() ?? '',
        extra_charges: (subscription?.extra_charges ?? []).map(({ label, price, cost }, key): ChargeDraft => ({
            key,
            label,
            price: String(price),
            cost: cost == null ? '' : String(cost),
        })),
    });
    const costs = {
        domain_price: previewPrice(form.data.domain_price),
        hosting_price: previewPrice(form.data.hosting_price),
        service_price: previewPrice(form.data.service_price),
    };
    const extraCharges = form.data.extra_charges.map(({ label, price }, index) => ({
        label: label.trim() || t('Item tambahan {0}', String(index + 1)),
        price: previewPrice(price),
    }));
    const total =
        costs.domain_price +
        costs.hosting_price +
        costs.service_price +
        extraCharges.reduce((sum, item) => sum + item.price, 0);
    const detailUrl = subscription ? `${subscriptionsUrl}/${subscription.id}` : subscriptionsUrl;
    const backUrl = !subscription && selectedClient ? `${clientsUrl}/${selectedClient.id}` : detailUrl;
    const title = subscription ? t('Edit langganan') : t('Tambah langganan');

    function changeField(name: Exclude<keyof typeof form.data, 'period_months' | 'extra_charges'>, value: string) {
        form.setData(name, value);
        form.clearErrors(name);
    }

    function addCharge() {
        if (form.data.extra_charges.length >= maxExtraCharges) return;
        const key = nextChargeKey.current++;
        form.setData('extra_charges', [...form.data.extra_charges, { key, label: '', price: '', cost: '' }]);
        form.clearErrors('extra_charges');
        requestAnimationFrame(() => document.getElementById(chargeLabelId(key))?.focus());
    }

    function editCharge(index: number, field: ExtraChargeField, value: string) {
        form.setData(
            'extra_charges',
            form.data.extra_charges.map((item, position) => (position === index ? { ...item, [field]: value } : item)),
        );
        form.clearErrors(`extra_charges.${index}.${field}`);
    }

    function removeCharge(index: number) {
        const adjacent = form.data.extra_charges[index + 1] ?? form.data.extra_charges[index - 1];
        const rowErrors = form.data.extra_charges
            .slice(index)
            .flatMap((_, offset) =>
                (['label', 'price', 'cost'] as const).map(
                    (field) => `extra_charges.${index + offset}.${field}` as const,
                ),
            );
        form.clearErrors('extra_charges', ...rowErrors);
        form.setData(
            'extra_charges',
            form.data.extra_charges.filter((_, position) => position !== index),
        );
        requestAnimationFrame(() =>
            document.getElementById(adjacent ? chargeLabelId(adjacent.key) : 'add-extra-charge')?.focus(),
        );
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const period = durationMonths(duration);
        if (!period) {
            form.setError('period_months', 'Pilih durasi antara 1 bulan dan 10 tahun.');
            return;
        }
        form.transform((data) => ({
            ...data,
            period_months: period,
            client_id: data.client_id ? Number(data.client_id) : null,
            domain_cost: data.domain_cost ? Number(data.domain_cost) : null,
            hosting_cost: data.hosting_cost ? Number(data.hosting_cost) : null,
            service_cost: data.service_cost ? Number(data.service_cost) : null,
            extra_charges: data.extra_charges.map(({ label, price, cost }) => ({
                label,
                price,
                cost: cost === '' ? null : Number(cost),
            })),
        }));

        if (subscription) {
            form.put(detailUrl);
        } else {
            form.post(subscriptionsUrl);
        }
    }

    return (
        <WorkspaceLayout title={title}>
            <BackLink href={backUrl} />
            <PageHeading
                title={title}
                description={
                    subscription
                        ? t('Perbarui informasi proyek, periode, dan rincian biayanya.')
                        : t('Atur periode, informasi proyek, dan rincian biaya langganan.')
                }
            />

            <form
                onSubmit={submit}
                className="grid items-start gap-5 @min-[47rem]/main:grid-cols-[minmax(0,1fr)_19rem] @min-[60rem]/main:grid-cols-[minmax(0,1fr)_21rem]"
            >
                <Card className="grid gap-5 p-5 sm:p-7">
                    <SubscriptionPeriod
                        duration={duration}
                        today={today}
                        liveOn={form.data.live_on}
                        onLiveOnChange={(date) => changeField('live_on', date)}
                        coveredMonths={subscription?.payment.covered_months ?? 0}
                        errors={form.errors}
                        onDurationChange={(value) => {
                            setDuration(value);
                            form.clearErrors('period_months');
                        }}
                    />
                    <FieldSet className="border-t">
                        <FieldLegend className="pt-4 text-base font-semibold tracking-tight">
                            {t('Informasi proyek')}
                        </FieldLegend>
                        <FormField name="client_id" label={t('Hubungkan ke klien')} error={form.errors.client_id}>
                            <ChoiceSelect
                                id="client_id"
                                value={form.data.client_id || 'manual'}
                                className="max-w-full"
                                aria-describedby={form.errors.client_id ? 'client_id-error' : 'client-id-hint'}
                                aria-invalid={Boolean(form.errors.client_id)}
                                onValueChange={(value) => {
                                    const id = value === 'manual' ? '' : value;
                                    const client = clients.find((item) => String(item.id) === id);
                                    form.setData((data) => ({
                                        ...data,
                                        client_id: id,
                                        client_name: client?.name ?? data.client_name,
                                    }));
                                    form.clearErrors('client_id', 'client_name');
                                }}
                            >
                                <SelectItem value="manual">{t('Isi nama klien manual')}</SelectItem>
                                {clients.map((client) => (
                                    <SelectItem key={client.id} value={String(client.id)}>
                                        {client.company ? `${client.name} · ${client.company}` : client.name}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                            <p className="text-xs text-muted-foreground" id="client-id-hint">
                                {t('Tautkan kontak agar langganan bisa menggunakan pengingat.')}{' '}
                                <Link className="font-medium text-primary hover:underline" href={clientsUrl}>
                                    {t('Daftar klien')}
                                </Link>
                            </p>
                        </FormField>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {textFields.map(({ name, label, placeholder, maxLength }) => (
                                <FormField key={name} name={name} label={label} error={form.errors[name]}>
                                    <Input
                                        id={name}
                                        name={name}
                                        value={form.data[name]}
                                        placeholder={placeholder}
                                        maxLength={maxLength}
                                        readOnly={name === 'client_name' && Boolean(form.data.client_id)}
                                        spellCheck={name !== 'domain'}
                                        autoCapitalize={name === 'domain' ? 'none' : undefined}
                                        aria-invalid={Boolean(form.errors[name])}
                                        aria-describedby={form.errors[name] ? `${name}-error` : undefined}
                                        onChange={(event) => changeField(name, event.target.value)}
                                        required
                                    />
                                </FormField>
                            ))}
                        </div>
                    </FieldSet>

                    <ProjectPricingFields
                        data={form.data}
                        errors={form.errors}
                        onChange={changeField}
                        onAdd={addCharge}
                        onEdit={editCharge}
                        onRemove={removeCharge}
                    />
                </Card>

                <StickySummary>
                    <CostSummary
                        costs={costs}
                        extraCharges={extraCharges}
                        total={total}
                        periodMonths={durationMonths(duration)}
                        live
                    />
                </StickySummary>

                <div className="flex flex-wrap justify-end gap-2.5 @min-[47rem]/main:col-start-1">
                    <Button asChild variant="outline">
                        <Link href={backUrl}>{t('Batal')}</Link>
                    </Button>
                    <Button type="submit" disabled={form.processing}>
                        {form.processing && <PendingIndicator />}
                        {form.processing
                            ? t('Menyimpan…')
                            : subscription
                              ? t('Simpan perubahan')
                              : t('Simpan langganan')}
                    </Button>
                </div>
            </form>
        </WorkspaceLayout>
    );
}

function previewPrice(value: string) {
    return /^[0-9]{1,12}$/.test(value) ? Number(value) : 0;
}
