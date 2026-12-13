import { useLanguage } from '@/i18n/language';
import { Form, Head } from '@inertiajs/react';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';

import { LanguagePicker } from '@/i18n/LanguagePicker';
import { BrandMark } from '@/components/brand-mark';

import { PendingIndicator } from '@/components/loading-skeletons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField, invalidField } from '@/components/form-field';

// Login-03 from the shadcn registry, wired to the Laravel for Rust session.
export default function Login() {
    const { t } = useLanguage();
    const [visible, setVisible] = useState(false);

    return (
        <main className="grid min-h-svh place-items-center bg-background p-5 md:p-10">
            <Head title={t('Masuk · Ruang Situs')} />
            <div className="flex w-full max-w-[25rem] flex-col gap-6">
                <div className="self-end">
                    <LanguagePicker />
                </div>
                <div className="flex items-center gap-2 self-center text-lg font-semibold tracking-tight">
                    <BrandMark className="size-9" />
                    Ruang Situs
                </div>
                <Card className="gap-5 sm:py-7">
                    <CardHeader className="text-center">
                        <CardTitle className="text-[1.4rem] tracking-tight">
                            <h1>{t('Selamat datang kembali')}</h1>
                        </CardTitle>
                        <CardDescription>{t('Masuk untuk mengelola proyek, langganan, dan invoice.')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Form method="post" action="/login" resetOnError={['password']} className="grid gap-4">
                            {({ errors, processing }) => (
                                <>
                                    <FormField name="email" label="Email" error={errors.email}>
                                        <Input
                                            id="email"
                                            name="email"
                                            type="email"
                                            autoComplete="username"
                                            placeholder={t('nama@email.com')}
                                            {...invalidField('email', errors.email)}
                                            required
                                        />
                                    </FormField>
                                    <FormField name="password" label={t('Kata sandi')} error={errors.password}>
                                        <div className="relative">
                                            <Input
                                                id="password"
                                                name="password"
                                                type={visible ? 'text' : 'password'}
                                                autoComplete="current-password"
                                                placeholder={t('Masukkan kata sandi')}
                                                className="pr-10"
                                                {...invalidField('password', errors.password)}
                                                required
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label={t('Tampilkan kata sandi')}
                                                aria-pressed={visible}
                                                onClick={() => setVisible((current) => !current)}
                                                className="absolute top-0.5 right-0.5 text-muted-foreground"
                                            >
                                                {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                                            </Button>
                                        </div>
                                    </FormField>
                                    <Button type="submit" size="lg" disabled={processing}>
                                        {processing && <PendingIndicator />}
                                        {processing ? t('Masuk…') : t('Masuk')}
                                    </Button>
                                </>
                            )}
                        </Form>
                    </CardContent>
                </Card>
            </div>
        </main>
    );
}
