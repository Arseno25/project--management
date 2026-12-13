import { useLanguage } from '@/i18n/language';
import type { ReactNode } from 'react';

import { Field, FieldError, FieldLabel } from '@/components/ui/field';

export function FormField({
    name,
    label,
    error,
    children,
}: {
    name: string;
    label: ReactNode;
    error?: string;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    return (
        <Field data-invalid={Boolean(error)} className="min-w-0 gap-1.5">
            <FieldLabel htmlFor={name} className="font-semibold">
                {typeof label === 'string' ? t(label) : label}
            </FieldLabel>
            {children}
            <FieldError id={`${name}-error`}>{error ? t(error) : error}</FieldError>
        </Field>
    );
}

export function invalidField(name: string, error?: string) {
    return { 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${name}-error` : undefined };
}
