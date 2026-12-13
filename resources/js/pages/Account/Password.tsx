import { useLanguage } from '@/i18n/language';
import { Form } from '@inertiajs/react';
import { KeyRound } from 'lucide-react';

import { FormField, invalidField } from '@/components/form-field';
import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { BackLink, PageHeading, WorkspaceLayout } from '@/components/workspace-layout';

const passwordFields = [
    { name: 'current_password', label: 'Kata sandi saat ini', autoComplete: 'current-password' },
    { name: 'password', label: 'Kata sandi baru', autoComplete: 'new-password' },
    { name: 'password_confirmation', label: 'Konfirmasi kata sandi baru', autoComplete: 'new-password' },
] as const;

export default function AccountPassword() {
    const { t } = useLanguage();
    return (
        <WorkspaceLayout title={t('Ubah kata sandi')}>
            <BackLink href="/" />
            <PageHeading
                title={t('Ubah kata sandi')}
                description={t('Perbarui kata sandi untuk akun Ruang Situs Anda.')}
            />
            <Card className="max-w-xl">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <KeyRound aria-hidden="true" className="size-4 text-muted-foreground" />
                        {t('Kata sandi akun')}
                    </CardTitle>
                    <CardDescription>
                        {t('Perangkat lain perlu masuk kembali setelah kata sandi diperbarui.')}
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Form
                        action="/account/password"
                        method="put"
                        className="grid gap-4"
                        resetOnError={['current_password']}
                        resetOnSuccess
                    >
                        {({ errors, processing }) => (
                            <>
                                {passwordFields.map(({ name, label, autoComplete }) => (
                                    <FormField key={name} name={name} label={label} error={errors[name]}>
                                        <Input
                                            id={name}
                                            name={name}
                                            type="password"
                                            autoComplete={autoComplete}
                                            {...invalidField(name, errors[name])}
                                            required
                                        />
                                    </FormField>
                                ))}
                                <Button type="submit" className="justify-self-end" disabled={processing}>
                                    {processing && <PendingIndicator />}
                                    {processing ? t('Menyimpan…') : t('Simpan kata sandi')}
                                </Button>
                            </>
                        )}
                    </Form>
                </CardContent>
            </Card>
        </WorkspaceLayout>
    );
}
