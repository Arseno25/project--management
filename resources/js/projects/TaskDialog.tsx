import { useLanguage } from '@/i18n/language';
import { router, useForm } from '@inertiajs/react';
import { Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { ChoiceSelect } from '@/components/choice-select';
import { DangerConfirmation } from '@/components/danger-confirmation';
import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ProjectDateField } from './ProjectDateField';
import { taskStatuses, type ProjectMember, type ProjectTask, type TaskKind, type TaskStatus } from './project';

export type TaskSelection = { task?: ProjectTask; kind: TaskKind; status: TaskStatus };

export function TaskDialog({
    url,
    selection,
    tasks,
    members,
    editable,
    onClose,
}: {
    url: string;
    selection: TaskSelection;
    tasks: ProjectTask[];
    members: ProjectMember[];
    editable: boolean;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const { task } = selection;
    const form = useForm({
        title: task?.title ?? '',
        details: task?.details ?? '',
        status: task?.status ?? selection.status,
        kind: task?.kind ?? selection.kind,
        starts_on: task?.starts_on ?? '',
        due_on: task?.due_on ?? '',
        assignee_id: String(task?.assignee_id ?? 'none'),
        depends_on_id: String(task?.depends_on_id ?? 'none'),
    });
    const taskUrl = task ? `${url}/tasks/${task.id}` : `${url}/tasks`;
    const kindLabel = form.data.kind === 'milestone' ? 'milestone' : t('tugas');
    const title = task ? (editable ? t('Edit {0}', kindLabel) : task.title) : t('Tambah {0}', kindLabel);

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent className="max-h-[calc(100dvh-2rem)] gap-4 overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{t('Status dan tanggal berlaku di Kanban serta timeline.')}</DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (!editable) return;
                        form.transform((data) => ({
                            ...data,
                            assignee_id: data.assignee_id === 'none' ? null : data.assignee_id,
                            depends_on_id: data.depends_on_id === 'none' ? null : data.depends_on_id,
                        }));
                        const options = { preserveScroll: true, onSuccess: onClose };
                        if (task) form.put(taskUrl, options);
                        else form.post(taskUrl, options);
                    }}
                >
                    <FormField name="task-title" label={t('Judul')} error={form.errors.title}>
                        <Input
                            id="task-title"
                            autoComplete="off"
                            value={form.data.title}
                            onChange={(event) => form.setData('title', event.target.value)}
                            required
                            maxLength={120}
                            readOnly={!editable}
                            {...invalidField('task-title', form.errors.title)}
                        />
                    </FormField>
                    <FormField name="task-details" label={t('Deskripsi')} error={form.errors.details}>
                        <Textarea
                            id="task-details"
                            value={form.data.details}
                            onChange={(event) => form.setData('details', event.target.value)}
                            maxLength={4000}
                            readOnly={!editable}
                            {...invalidField('task-details', form.errors.details)}
                        />
                    </FormField>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <FormField name="task-kind" label={t('Jenis item')} error={form.errors.kind}>
                            <ChoiceSelect
                                id="task-kind"
                                value={form.data.kind}
                                disabled={!editable}
                                onValueChange={(value) => form.setData('kind', value as TaskKind)}
                                {...invalidField('task-kind', form.errors.kind)}
                            >
                                <SelectItem value="task">{t('Tugas')}</SelectItem>
                                <SelectItem value="milestone">Milestone</SelectItem>
                            </ChoiceSelect>
                        </FormField>
                        <FormField name="task-status" label="Status" error={form.errors.status}>
                            <ChoiceSelect
                                id="task-status"
                                value={form.data.status}
                                disabled={!editable}
                                onValueChange={(value) => form.setData('status', value as TaskStatus)}
                                {...invalidField('task-status', form.errors.status)}
                            >
                                {Object.entries(taskStatuses).map(([value, label]) => (
                                    <SelectItem key={value} value={value}>
                                        {t(label)}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                        </FormField>
                        <ProjectDateField
                            id="task-start"
                            label={t('Tanggal mulai')}
                            value={form.data.starts_on}
                            onChange={(value) => form.setData('starts_on', value)}
                            error={form.errors.starts_on}
                            readOnly={!editable}
                        />
                        <ProjectDateField
                            id="task-due"
                            label={form.data.kind === 'milestone' ? t('Tanggal milestone') : t('Tenggat tugas')}
                            min={form.data.starts_on}
                            value={form.data.due_on}
                            onChange={(value) => form.setData('due_on', value)}
                            error={form.errors.due_on}
                            readOnly={!editable}
                            required={form.data.kind === 'milestone'}
                        />
                    </div>
                    <FormField name="task-assignee" label={t('Penanggung jawab (PIC)')} error={form.errors.assignee_id}>
                        <ChoiceSelect
                            id="task-assignee"
                            disabled={!editable}
                            value={form.data.assignee_id}
                            onValueChange={(value) => form.setData('assignee_id', value)}
                            {...invalidField('task-assignee', form.errors.assignee_id)}
                        >
                            <SelectItem value="none">{t('Belum ditetapkan')}</SelectItem>
                            {members.map((member) => (
                                <SelectItem key={member.id} value={String(member.id)}>
                                    {member.name}
                                </SelectItem>
                            ))}
                        </ChoiceSelect>
                    </FormField>
                    <FormField name="task-dependency" label={t('Bergantung pada')} error={form.errors.depends_on_id}>
                        <ChoiceSelect
                            id="task-dependency"
                            disabled={!editable}
                            value={form.data.depends_on_id}
                            onValueChange={(value) => form.setData('depends_on_id', value)}
                            {...invalidField('task-dependency', form.errors.depends_on_id)}
                        >
                            <SelectItem value="none">{t('Tanpa dependensi')}</SelectItem>
                            {tasks
                                .filter((item) => item.id !== task?.id)
                                .map((item) => (
                                    <SelectItem key={item.id} value={String(item.id)}>
                                        {item.title}
                                    </SelectItem>
                                ))}
                        </ChoiceSelect>
                    </FormField>
                    <DialogFooter className="flex flex-wrap gap-2">
                        {task && editable && (
                            <DangerConfirmation
                                title={t('Hapus {0}?', kindLabel)}
                                description={t(
                                    '“{0}” akan dihapus dari Kanban dan timeline. Item lain yang bergantung padanya akan kehilangan tautan dependensi tersebut.',
                                    String(task.title),
                                )}
                                confirmLabel={t('Hapus item')}
                                trigger={
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        disabled={form.processing}
                                        aria-label={t('Hapus {0}', kindLabel)}
                                        className="sm:mr-auto"
                                    >
                                        <Trash2 />
                                    </Button>
                                }
                                onConfirm={() =>
                                    router.delete(taskUrl, {
                                        preserveScroll: true,
                                        onSuccess: onClose,
                                        onError: (errors) =>
                                            toast.error(
                                                t(errors.task ?? Object.values(errors)[0] ?? 'Item gagal dihapus.'),
                                            ),
                                    })
                                }
                            />
                        )}
                        <Button type="button" variant="outline" onClick={onClose}>
                            {editable ? t('Batal') : t('Tutup')}
                        </Button>
                        {editable && (
                            <Button type="submit" disabled={form.processing}>
                                {form.processing ? <PendingIndicator /> : <Save />} {t('Simpan item')}
                            </Button>
                        )}
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
