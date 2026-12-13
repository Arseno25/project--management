import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { Save } from 'lucide-react';

import { ChoiceSelect } from '@/components/choice-select';
import { FormField } from '@/components/form-field';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SelectItem } from '@/components/ui/select';
import { PageHeading, WorkspaceLayout } from '@/components/workspace-layout';

const roles = { admin: 'Admin', finance: 'Finance', approver: 'Approver', viewer: 'Hanya lihat' };
type Member = { id: number; name: string; email: string; invoice_role: keyof typeof roles | null };

export default function Team({ members, currentUser }: { members: Member[]; currentUser: number }) {
    const { t } = useLanguage();
    return (
        <WorkspaceLayout title={t('Tim invoice')}>
            <PageHeading
                title={t('Tim invoice')}
                description={t('Kelola akses anggota ke piutang, penerbitan, dan persetujuan invoice perusahaan.')}
            />
            <Card>
                <CardContent className="divide-y">
                    {members.map((member) => (
                        <MemberRole key={member.id} member={member} own={member.id === currentUser} />
                    ))}
                </CardContent>
            </Card>
        </WorkspaceLayout>
    );
}

function MemberRole({ member, own }: { member: Member; own: boolean }) {
    const { t } = useLanguage();
    const form = useForm({ role: member.invoice_role ?? '' });
    return (
        <div className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] sm:items-start">
            <div className="min-w-0">
                <p className="font-semibold wrap-anywhere">{member.name}</p>
                <p className="text-sm wrap-anywhere text-muted-foreground">{member.email}</p>
            </div>
            {own ? (
                <Badge variant="secondary" className="sm:justify-self-end">
                    {t('Admin · Akun Anda')}
                </Badge>
            ) : (
                <form
                    className="flex items-start gap-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        form.patch(`/business/team/${member.id}`, {
                            preserveScroll: true,
                            onSuccess: () => form.setDefaults('role', form.data.role),
                        });
                    }}
                >
                    <div className="min-w-0 flex-1">
                        <FormField name={`role-${member.id}`} label={t('Peran')} error={form.errors.role}>
                            <ChoiceSelect
                                id={`role-${member.id}`}
                                value={form.data.role}
                                onValueChange={(value) => form.setData('role', value)}
                                placeholder={t('Belum terdaftar')}
                            >
                                {Object.entries(roles).map(([key, label]) => (
                                    <SelectItem key={key} value={key}>
                                        {t(label)}
                                    </SelectItem>
                                ))}
                            </ChoiceSelect>
                        </FormField>
                    </div>
                    <Button
                        className="mt-6"
                        aria-label={t('Simpan peran {0}', String(member.name))}
                        size="icon"
                        type="submit"
                        disabled={form.processing || !form.isDirty || !form.data.role}
                    >
                        <Save />
                    </Button>
                </form>
            )}
        </div>
    );
}
