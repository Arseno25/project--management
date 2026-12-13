import { cn } from 'cn';
import type { ComponentProps, ReactNode } from 'react';

import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select';

type ChoiceSelectProps = Omit<ComponentProps<typeof SelectTrigger>, 'value' | 'onChange'> & {
    value: string;
    onValueChange: (value: string) => void;
    placeholder?: string;
    required?: boolean;
    children: ReactNode;
};

export function ChoiceSelect({
    value,
    onValueChange,
    placeholder,
    children,
    className,
    disabled,
    required,
    ...trigger
}: ChoiceSelectProps) {
    return (
        <Select value={value} onValueChange={onValueChange} disabled={disabled}>
            <SelectTrigger
                {...trigger}
                aria-required={required || undefined}
                className={cn('min-w-0 max-w-full', className)}
            >
                <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent position="popper" align="start" className="max-w-[min(30rem,calc(100vw-1rem))]">
                {children}
            </SelectContent>
        </Select>
    );
}
