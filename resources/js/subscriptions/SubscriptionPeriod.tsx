import { useLanguage } from '@/i18n/language';
import { addMonths, format, parseISO } from 'date-fns';
import { enGB, id } from 'date-fns/locale';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';

import { FormField, invalidField } from '@/components/form-field';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const presets = [1, 3, 6, 12, 24, 36];
const maxMonths = 120;

export function initialDuration(months?: number) {
    return {
        preset: !months || presets.includes(months) ? (months?.toString() ?? '') : 'custom',
        quantity: months && !presets.includes(months) ? String(months % 12 === 0 ? months / 12 : months) : '',
        unit: months && months % 12 === 0 ? 'years' : 'months',
    };
}

type Duration = ReturnType<typeof initialDuration>;

export function durationMonths(duration: Duration) {
    if (duration.preset !== 'custom') return Number(duration.preset);
    const quantity = Number(duration.quantity);
    const months = quantity * (duration.unit === 'years' ? 12 : 1);
    return Number.isInteger(quantity) && months >= 1 && months <= maxMonths ? months : 0;
}

export function SubscriptionPeriod({
    duration,
    onDurationChange,
    today,
    liveOn,
    onLiveOnChange,
    coveredMonths,
    errors,
}: {
    duration: Duration;
    onDurationChange: (value: Duration) => void;
    today: string;
    liveOn: string;
    onLiveOnChange: (value: string) => void;
    coveredMonths: number;
    errors: { period_months?: string; live_on?: string };
}) {
    const { date, language, period, t } = useLanguage();
    const [calendarOpen, setCalendarOpen] = useState(false);
    const months = durationMonths(duration);
    const selected = liveOn ? parseISO(liveOn) : undefined;
    const current = parseISO(today);
    const start = selected ? format(addMonths(selected, coveredMonths), 'yyyy-MM-dd') : null;
    const renewal = selected && months ? format(addMonths(selected, coveredMonths + months), 'yyyy-MM-dd') : null;

    return (
        <FieldSet className="gap-4">
            <FieldLegend className="text-lg font-semibold tracking-tight">{t('Periode langganan')}</FieldLegend>
            <div className="grid items-start gap-4 sm:grid-cols-2">
                <div className="grid gap-3">
                    <FormField name="period_months" label={t('Durasi langganan')} error={errors.period_months}>
                        <ChoiceSelect
                            id="period_months"
                            placeholder={t('Pilih durasi')}
                            value={duration.preset}
                            className="w-full"
                            required
                            {...invalidField('period_months', errors.period_months)}
                            onValueChange={(value) => onDurationChange({ ...duration, preset: value })}
                        >
                            {presets.map((value) => (
                                <SelectItem key={value} value={String(value)}>
                                    {period(value)}
                                </SelectItem>
                            ))}
                            <SelectItem value="custom">{t('Durasi kustom')}</SelectItem>
                        </ChoiceSelect>
                    </FormField>
                    {duration.preset === 'custom' && (
                        <div className="grid grid-cols-2 gap-3">
                            <FormField name="period_quantity" label={t('Lama periode')}>
                                <Input
                                    id="period_quantity"
                                    type="number"
                                    inputMode="numeric"
                                    min={1}
                                    max={duration.unit === 'years' ? maxMonths / 12 : maxMonths}
                                    step={1}
                                    value={duration.quantity}
                                    placeholder={t('Contoh: 5')}
                                    required
                                    onChange={(event) =>
                                        onDurationChange({ ...duration, quantity: event.target.value })
                                    }
                                />
                            </FormField>
                            <FormField name="period_unit" label={t('Satuan')}>
                                <ChoiceSelect
                                    id="period_unit"
                                    className="w-full"
                                    value={duration.unit}
                                    onValueChange={(value) => onDurationChange({ ...duration, unit: value })}
                                >
                                    <SelectItem value="months">{t('Bulan')}</SelectItem>
                                    <SelectItem value="years">{t('Tahun')}</SelectItem>
                                </ChoiceSelect>
                            </FormField>
                        </div>
                    )}
                </div>
                <FormField name="live_on" label={t('Tanggal website mulai live')} error={errors.live_on}>
                    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                id="live_on"
                                type="button"
                                variant="outline"
                                className={`w-full justify-start font-normal ${selected ? '' : 'text-muted-foreground'}`}
                                aria-invalid={Boolean(errors.live_on)}
                                aria-describedby={t(
                                    'live_on_value live-on-hint{0}',
                                    String(errors.live_on ? ' live_on-error' : ''),
                                )}
                            >
                                <CalendarDays aria-hidden="true" />
                                <span id="live_on_value">{selected ? date(liveOn) : t('Pilih tanggal')}</span>
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            aria-label={t('Kalender mulai live')}
                            align="start"
                            collisionPadding={8}
                            className="max-h-(--radix-popover-content-available-height) w-auto overflow-auto p-0"
                            onOpenAutoFocus={(event) => event.preventDefault()}
                        >
                            <Calendar
                                mode="single"
                                selected={selected}
                                defaultMonth={selected ?? current}
                                today={current}
                                locale={language === 'id' ? id : enGB}
                                captionLayout="dropdown"
                                autoFocus
                                showOutsideDays={false}
                                startMonth={new Date(Math.min(1900, selected?.getFullYear() ?? 1900), 0, 1)}
                                endMonth={
                                    new Date(Math.max(current.getFullYear() + 20, selected?.getFullYear() ?? 0), 11, 1)
                                }
                                formatters={{
                                    formatMonthDropdown: (date) =>
                                        format(date, 'MMM', { locale: language === 'id' ? id : enGB }),
                                }}
                                labels={{
                                    labelMonthDropdown: () => 'Bulan kalender',
                                    labelYearDropdown: () => 'Tahun kalender',
                                    labelNext: () => 'Bulan berikutnya',
                                    labelPrevious: () => 'Bulan sebelumnya',
                                }}
                                onSelect={(date) => {
                                    onLiveOnChange(date ? format(date, 'yyyy-MM-dd') : '');
                                    setCalendarOpen(false);
                                }}
                            />
                            {selected && (
                                <div className="border-t px-3 py-2">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            onLiveOnChange('');
                                            setCalendarOpen(false);
                                        }}
                                    >
                                        {t('Kosongkan tanggal')}
                                    </Button>
                                </div>
                            )}
                        </PopoverContent>
                    </Popover>
                    <p id="live-on-hint" className="text-xs text-muted-foreground">
                        {t('Jadwal dihitung setelah tanggal diisi.')}
                    </p>
                </FormField>
            </div>
            <div aria-live="polite">
                {renewal && (
                    <Card className="rounded-lg bg-muted/35 py-3">
                        <CardContent className="flex items-start gap-2.5 px-3 sm:px-4">
                            <CalendarDays aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                            <div>
                                <p className="text-sm font-medium">
                                    {coveredMonths ? t('Jadwal periode berikutnya') : t('Jadwal periode pertama')}
                                </p>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    {date(start)} – {date(renewal)} · {period(months)}
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>
        </FieldSet>
    );
}
