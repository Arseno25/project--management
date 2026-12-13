import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { FilePlus2 } from 'lucide-react';

import { ChoiceSelect } from '@/components/choice-select';
import { FormField, invalidField } from '@/components/form-field';
import { RupiahInput } from '@/components/rupiah-input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectItem } from '@/components/ui/select';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';

export default function Create({
    clients,
    today,
    due,
    selected,
    project_context,
}: {
    clients: { id: number; name: string }[];
    today: string;
    due: string;
    selected: number | null;
    project_context: { id: number; name: string; milestone_id: number | null; milestone_name: string | null } | null;
}) {
    const { t } = useLanguage();
    const form = useForm({
        client_id: selected === null ? '' : String(selected),
        project_id: project_context?.id ?? null,
        project_task_id: project_context?.milestone_id ?? null,
        title: (project_context?.milestone_name ?? project_context?.name ?? '').slice(0, 80),
        amount: '',
        issued_on: today,
        due_on: due,
    });
    return (
        <WorkspaceLayout title={t('Buat invoice')}>
            <BackLink href={project_context ? `/projects/${project_context.id}` : '/invoices'} />
            <PageHeading
                title={t('Buat invoice')}
                description={t(
                    'Buat tagihan satu kali untuk klien. Desain dan rincian lanjutan tersedia di Invoice Builder.',
                )}
            />
            <Card className="max-w-2xl">
                <CardHeader>
                    <CardTitle>{t('Data tagihan')}</CardTitle>
                    <CardDescription>
                        {project_context
                            ? [project_context.name, project_context.milestone_name].filter(Boolean).join(' · ')
                            : t('Dokumen pertama disimpan sebagai draf.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form
                        className="grid gap-4"
                        onSubmit={(event) => {
                            event.preventDefault();
                            form.post('/invoices');
                        }}
                    >
                        <FormField name="client_id" label={t('Klien')} error={form.errors.client_id}>
                            <ChoiceSelect
                                id="client_id"
                                value={form.data.client_id}
                                onValueChange={(value) => form.setData('client_id', value)}
                                placeholder={t('Pilih klien')}
                                disabled={Boolean(project_context)}
                                required
                                {...invalidField('client_id', form.errors.client_id)}
                            >
                                {clients.map((client) => (
                                    <SelectItem key={client.id} value={String(client.id)}>
                                        {client.name}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                        </FormField>
                        {!clients.length && (
                            <Button variant="outline" asChild className="justify-self-start">
                                <Link href="/clients/create">{t('Tambah klien')}</Link>
                            </Button>
                        )}
                        <FormField name="title" label={t('Judul dan layanan utama')} error={form.errors.title}>
                            <Input
                                id="title"
                                maxLength={80}
                                required
                                value={form.data.title}
                                onChange={(event) => form.setData('title', event.target.value)}
                                {...invalidField('title', form.errors.title)}
                            />
                        </FormField>
                        <FormField name="amount" label={t('Harga layanan utama')} error={form.errors.amount}>
                            <RupiahInput
                                id="amount"
                                required
                                value={form.data.amount}
                                onValueChange={(value) => form.setData('amount', value)}
                                {...invalidField('amount', form.errors.amount)}
                            />
                        </FormField>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <FormField name="issued_on" label={t('Tanggal terbit')} error={form.errors.issued_on}>
                                <Input
                                    id="issued_on"
                                    type="date"
                                    required
                                    value={form.data.issued_on}
                                    onChange={(event) => form.setData('issued_on', event.target.value)}
                                    {...invalidField('issued_on', form.errors.issued_on)}
                                />
                            </FormField>
                            <FormField name="due_on" label={t('Jatuh tempo')} error={form.errors.due_on}>
                                <Input
                                    id="due_on"
                                    type="date"
                                    required
                                    min={form.data.issued_on}
                                    value={form.data.due_on}
                                    onChange={(event) => form.setData('due_on', event.target.value)}
                                    {...invalidField('due_on', form.errors.due_on)}
                                />
                            </FormField>
                        </div>
                        {(form.errors.project_id || form.errors.project_task_id) && (
                            <p className="text-sm text-destructive">
                                {form.errors.project_id ?? form.errors.project_task_id}
                            </p>
                        )}
                        <Button
                            type="submit"
                            className="justify-self-end"
                            disabled={form.processing || !form.data.client_id}
                        >
                            <FilePlus2 /> {form.processing ? t('Membuat draf…') : t('Buka Invoice Builder')}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </WorkspaceLayout>
    );
}
