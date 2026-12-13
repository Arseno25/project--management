import { useLanguage } from '@/i18n/language';
import { Link, useForm } from '@inertiajs/react';
import { Save } from 'lucide-react';
import { useState } from 'react';

import { ChoiceSelect } from '@/components/choice-select';
import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';
import { ProjectBriefImport, type BriefDraft } from '@/projects/ProjectBriefImport';
import { ProjectBriefText } from '@/projects/ProjectBriefText';
import { ProjectDateField } from '@/projects/ProjectDateField';
import { projectStatuses, projectsUrl, type Project } from '@/projects/project';

const briefFields = [
    ['brief', 'Brief dan tujuan', 'Tujuan bisnis, pengguna, dan hasil yang ingin dicapai.'],
    ['scope', 'Ruang lingkup', 'Pekerjaan yang tercakup dan batasannya.'],
    ['deliverables', 'Deliverable', 'Hasil yang diserahkan kepada klien.'],
    ['references', 'Referensi', 'Tautan, materi, atau catatan dari klien.'],
] as const;
type BriefField = keyof BriefDraft;

export default function Form({
    project,
    clients,
    subscriptions,
    selected,
    canImportBrief,
}: {
    project: Project | null;
    clients: { id: number; name: string }[];
    subscriptions: { id: number; client_id: number; project_name: string }[];
    selected: number | null;
    canImportBrief: boolean;
}) {
    const { t } = useLanguage();
    const title = project ? t('Edit proyek') : t('Buat proyek');
    const destination = project ? `${projectsUrl}/${project.id}` : projectsUrl;
    const form = useForm({
        name: project?.name ?? '',
        client_id: String(project?.client_id ?? selected ?? ''),
        subscription_id: String(project?.subscription_id ?? 'none'),
        status: project?.status ?? 'planning',
        starts_on: project?.starts_on ?? '',
        due_on: project?.due_on ?? '',
        brief: project?.brief ?? '',
        scope: project?.scope ?? '',
        deliverables: project?.deliverables ?? '',
        references: project?.references ?? '',
        revision_limit: project?.revision_limit ?? '',
    });
    const related = subscriptions.filter((subscription) => String(subscription.client_id) === form.data.client_id);
    const [suggestions, setSuggestions] = useState<Partial<Record<BriefField, string>>>({});

    function importDraft(draft: BriefDraft) {
        const nextSuggestions: Partial<Record<BriefField, string>> = {};
        for (const [field] of briefFields) {
            const value = draft[field];
            if (value && form.data[field].trim() && form.data[field].trim() !== value) {
                nextSuggestions[field] = value;
            }
        }
        form.setData((current) => {
            const next = { ...current };
            for (const [field] of briefFields) {
                if (!current[field].trim() && draft[field]) next[field] = draft[field];
            }
            return next;
        });
        setSuggestions(nextSuggestions);
    }

    function applySuggestion(field: BriefField, text: string) {
        form.setData(field, text);
        setSuggestions((current) => ({ ...current, [field]: undefined }));
    }

    return (
        <WorkspaceLayout title={title}>
            <BackLink href={destination} />
            <PageHeading title={title} description={t('Tentukan klien, jadwal, dan ruang lingkup proyek.')} />
            <form
                className="grid items-start gap-4 @min-[53rem]/main:grid-cols-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    form.transform((data) => ({
                        ...data,
                        subscription_id: data.subscription_id === 'none' ? null : data.subscription_id,
                    }));
                    if (project) form.put(destination);
                    else form.post(projectsUrl);
                }}
            >
                <Card className="min-w-0">
                    <CardHeader>
                        <CardTitle>{t('Detail proyek')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <FormField name="name" label={t('Nama proyek')} error={form.errors.name}>
                            <Input
                                id="name"
                                value={form.data.name}
                                onChange={(event) => form.setData('name', event.target.value)}
                                maxLength={120}
                                required
                                {...invalidField('name', form.errors.name)}
                            />
                        </FormField>
                        <FormField name="client_id" label={t('Klien')} error={form.errors.client_id}>
                            <ChoiceSelect
                                id="client_id"
                                value={form.data.client_id}
                                onValueChange={(value) =>
                                    form.setData({ ...form.data, client_id: value, subscription_id: 'none' })
                                }
                                placeholder={t('Pilih klien')}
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
                        <FormField
                            name="subscription_id"
                            label={t('Langganan terkait (opsional)')}
                            error={form.errors.subscription_id}
                        >
                            <ChoiceSelect
                                id="subscription_id"
                                value={form.data.subscription_id}
                                onValueChange={(value) => form.setData('subscription_id', value)}
                                {...invalidField('subscription_id', form.errors.subscription_id)}
                            >
                                <SelectItem value="none">{t('Tanpa langganan')}</SelectItem>
                                {related.map((subscription) => (
                                    <SelectItem key={subscription.id} value={String(subscription.id)}>
                                        {subscription.project_name}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                        </FormField>
                        <FormField name="status" label={t('Status proyek')} error={form.errors.status}>
                            <ChoiceSelect
                                id="status"
                                value={form.data.status}
                                onValueChange={(value) => form.setData('status', value as Project['status'])}
                                {...invalidField('status', form.errors.status)}
                            >
                                {Object.entries(projectStatuses)
                                    .filter(([value]) => project || value !== 'archived')
                                    .map(([value, label]) => (
                                        <SelectItem key={value} value={value}>
                                            {t(label)}
                                        </SelectItem>
                                    ))}
                            </ChoiceSelect>
                        </FormField>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <ProjectDateField
                                id="starts_on"
                                label={t('Tanggal mulai')}
                                value={form.data.starts_on}
                                onChange={(value) => form.setData('starts_on', value)}
                                error={form.errors.starts_on}
                            />
                            <ProjectDateField
                                id="due_on"
                                label={t('Tenggat proyek')}
                                min={form.data.starts_on}
                                value={form.data.due_on}
                                onChange={(value) => form.setData('due_on', value)}
                                error={form.errors.due_on}
                            />
                        </div>
                    </CardContent>
                </Card>
                <Card className="min-w-0">
                    <CardHeader>
                        <CardTitle>{t('Brief proyek')}</CardTitle>
                        <CardDescription>{t('Catat acuan yang disepakati dengan klien.')}</CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        {!project && <ProjectBriefImport available={canImportBrief} onDraft={importDraft} />}
                        {briefFields.map(([key, label, placeholder]) => (
                            <FormField key={key} name={key} label={t(label)} error={form.errors[key]}>
                                <Textarea
                                    id={key}
                                    rows={3}
                                    className="min-h-24 leading-relaxed"
                                    placeholder={t(placeholder)}
                                    maxLength={key === 'references' ? 4000 : 5000}
                                    value={form.data[key]}
                                    onChange={(event) => form.setData(key, event.target.value)}
                                    {...invalidField(key, form.errors[key])}
                                />
                                {suggestions[key] && (
                                    <BriefSuggestion
                                        label={t(label)}
                                        text={suggestions[key]}
                                        onApply={(text) => applySuggestion(key, text)}
                                    />
                                )}
                            </FormField>
                        ))}
                        <FormField
                            name="revision_limit"
                            label={t('Batas revisi (opsional)')}
                            error={form.errors.revision_limit}
                        >
                            <Input
                                id="revision_limit"
                                type="number"
                                min={0}
                                max={100}
                                value={form.data.revision_limit}
                                onChange={(event) => form.setData('revision_limit', event.target.value)}
                                {...invalidField('revision_limit', form.errors.revision_limit)}
                            />
                        </FormField>
                    </CardContent>
                </Card>
                <div className="flex flex-wrap justify-end gap-2 @min-[53rem]/main:col-span-2">
                    <Button variant="outline" asChild>
                        <Link href={destination}>{t('Batal')}</Link>
                    </Button>
                    <Button type="submit" disabled={form.processing || (!project && !form.data.client_id)}>
                        {form.processing ? <PendingIndicator /> : <Save />} {t('Simpan proyek')}
                    </Button>
                </div>
            </form>
        </WorkspaceLayout>
    );
}

function BriefSuggestion({ label, text, onApply }: { label: string; text: string; onApply: (text: string) => void }) {
    const { t } = useLanguage();
    return (
        <Card className="gap-0 bg-muted/35 py-3">
            <CardContent className="grid gap-2 px-3">
                <p className="text-sm font-semibold">{t('Saran AI')}</p>
                <ProjectBriefText text={text} />
                <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={t('Terapkan saran untuk {0}', label)}
                    className="justify-self-start pointer-coarse:min-h-11"
                    onClick={() => onApply(text)}
                >
                    {t('Terapkan saran')}
                </Button>
            </CardContent>
        </Card>
    );
}
