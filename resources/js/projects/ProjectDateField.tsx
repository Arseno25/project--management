import { useLanguage } from '@/i18n/language';
import { format } from 'date-fns';
import { enGB, id as indonesian } from 'date-fns/locale';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';

import { FormField, invalidField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function ProjectDateField({
    id,
    label,
    value,
    onChange,
    error,
    min,
    required,
    readOnly,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
    min?: string;
    required?: boolean;
    readOnly?: boolean;
}) {
    const { language, t } = useLanguage();
    const [open, setOpen] = useState(false);
    const selected = value ? new Date(`${value}T00:00:00`) : undefined;
    const minimum = min ? new Date(`${min}T00:00:00`) : undefined;
    return (
        <FormField name={id} label={label} error={error}>
            <div className="flex min-w-0 gap-1.5">
                <Input
                    id={id}
                    type="date"
                    className="min-w-0 flex-1 [&::-webkit-calendar-picker-indicator]:hidden"
                    min={min || undefined}
                    value={value}
                    required={required}
                    readOnly={readOnly}
                    onChange={(event) => onChange(event.target.value)}
                    {...invalidField(id, error)}
                />
                {!readOnly && (
                    <Popover open={open} onOpenChange={setOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label={t('Buka kalender {0}', String(label.toLowerCase()))}
                            >
                                <CalendarDays />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            aria-label={t('Kalender {0}', String(label.toLowerCase()))}
                            align="end"
                            collisionPadding={8}
                            className="max-h-(--radix-popover-content-available-height) w-auto overflow-auto p-0"
                        >
                            <Calendar
                                mode="single"
                                selected={selected}
                                defaultMonth={selected ?? minimum}
                                locale={language === 'id' ? indonesian : enGB}
                                disabled={minimum ? { before: minimum } : undefined}
                                showOutsideDays={false}
                                autoFocus
                                onSelect={(date) => {
                                    if (date || !required) onChange(date ? format(date, 'yyyy-MM-dd') : '');
                                    setOpen(false);
                                }}
                            />
                        </PopoverContent>
                    </Popover>
                )}
            </div>
        </FormField>
    );
}
