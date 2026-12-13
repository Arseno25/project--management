import { cn } from 'cn';
import type { ComponentProps } from 'react';
import { NumericFormat } from 'react-number-format';

import { Input } from '@/components/ui/input';

type RupiahInputProps = Omit<ComponentProps<typeof Input>, 'value' | 'defaultValue' | 'type' | 'onChange'> & {
    value: string | number;
    maximum?: number;
    onValueChange: (digits: string) => void;
};

export function RupiahInput({
    value,
    maximum = 999_999_999_999,
    onValueChange,
    className,
    placeholder = 'Rp 0',
    ...props
}: RupiahInputProps) {
    return (
        <NumericFormat
            {...props}
            customInput={Input}
            className={cn('tabular-nums', className)}
            type="text"
            inputMode="numeric"
            placeholder={placeholder}
            value={value}
            valueIsNumericString
            prefix="Rp "
            thousandSeparator="."
            decimalSeparator=","
            decimalScale={0}
            allowNegative={false}
            isAllowed={({ floatValue }) => floatValue === undefined || floatValue <= maximum}
            onValueChange={({ value: digits }, { source }) => {
                if (source === 'event') onValueChange(digits);
            }}
        />
    );
}
