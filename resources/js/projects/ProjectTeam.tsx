import { useLanguage } from '@/i18n/language';
import { router, useForm } from '@inertiajs/react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { ProjectMember, ProjectTask } from './project';

export function ProjectTeam({
    url,
    owner,
    members,
    tasks,
    editable,
}: {
    url: string;
    owner: string;
    members: ProjectMember[];
    tasks: ProjectTask[];
    editable: boolean;
}) {
    const { t } = useLanguage();
    const [selection, setSelection] = useState<{ member?: ProjectMember } | null>(null);
    return (
        <Card>
            <CardHeader className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                    <CardTitle>{t('Tim proyek')}</CardTitle>
                    <CardDescription>{t('Daftarkan kontak yang bisa ditetapkan sebagai PIC.')}</CardDescription>
                </div>
                {editable && (
                    <Button type="button" variant="outline" onClick={() => setSelection({})}>
                        <Plus /> {t('Tambah anggota')}
                    </Button>
                )}
            </CardHeader>
            <CardContent>
                <ul className="divide-y rounded-lg border">
                    <li className="flex flex-wrap items-center justify-between gap-2 p-3">
                        <span className="font-medium wrap-anywhere">{owner}</span>
                        <Badge variant="secondary">{t('Pemilik proyek')}</Badge>
                    </li>
                    {members.map((member) => {
                        const assigned = tasks.filter((task) => task.assignee_id === member.id).length;
                        return (
                            <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                                <div className="min-w-0">
                                    <p className="font-medium wrap-anywhere">{member.name}</p>
                                    <p className="text-sm wrap-anywhere text-muted-foreground">
                                        {member.role} · {assigned} item
                                    </p>
                                </div>
                                {editable && (
                                    <div className="flex gap-1.5">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            aria-label={`Edit ${member.name}`}
                                            onClick={() => setSelection({ member })}
                                        >
                                            <Pencil />
                                        </Button>
                                        <DangerConfirmation
                                            title={t('Hapus anggota?')}
                                            description={t(
                                                '“{0}” akan dihapus dari tim. Tugasnya akan tetap ada dan perlu penanggung jawab baru.',
                                                String(member.name),
                                            )}
                                            confirmLabel={t('Hapus anggota')}
                                            trigger={
                                                <Button
                                                    type="button"
                                                    variant="destructive"
                                                    size="icon"
                                                    aria-label={t('Hapus {0}', String(member.name))}
                                                >
                                                    <Trash2 />
                                                </Button>
                                            }
                                            onConfirm={() =>
                                                router.delete(`${url}/members/${member.id}`, { preserveScroll: true })
                                            }
                                        />
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
                {selection && <MemberDialog url={url} member={selection.member} onClose={() => setSelection(null)} />}
            </CardContent>
        </Card>
    );
}

function MemberDialog({ url, member, onClose }: { url: string; member?: ProjectMember; onClose: () => void }) {
    const { t } = useLanguage();
    const form = useForm({ name: member?.name ?? '', role: member?.role ?? '' });
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) onClose();
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{member ? t('Edit anggota') : t('Tambah anggota')}</DialogTitle>
                    <DialogDescription>{t('Nama dan peran akan tampil pada tim proyek.')}</DialogDescription>
                </DialogHeader>
                <form
                    className="grid gap-4"
                    onSubmit={(event) => {
                        event.preventDefault();
                        const options = { preserveScroll: true, onSuccess: onClose };
                        if (member) form.put(`${url}/members/${member.id}`, options);
                        else form.post(`${url}/members`, options);
                    }}
                >
                    <FormField name="member-name" label={t('Nama anggota')} error={form.errors.name}>
                        <Input
                            id="member-name"
                            value={form.data.name}
                            onChange={(event) => form.setData('name', event.target.value)}
                            maxLength={100}
                            required
                            {...invalidField('member-name', form.errors.name)}
                        />
                    </FormField>
                    <FormField name="member-role" label={t('Peran')} error={form.errors.role}>
                        <Input
                            id="member-role"
                            value={form.data.role}
                            onChange={(event) => form.setData('role', event.target.value)}
                            placeholder={t('Contoh: Desainer UI')}
                            maxLength={80}
                            required
                            {...invalidField('member-role', form.errors.role)}
                        />
                    </FormField>
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={onClose}>
                            {t('Batal')}
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <PendingIndicator />} {t('Simpan anggota')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
