import { useLanguage } from '@/i18n/language';
import type { ReactNode } from 'react';

import { FormField } from '@/components/form-field';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import type { InvoiceLayout, PaperDesign } from './invoice';
import { paperBackgroundStyle, paperModes, resolvePaper } from './paper-style';
import type { CanvasBackdrop } from './paper-style';

const surfaceLabels: Record<PaperDesign['kind'], string> = {
    template: 'Ikuti template',
    plain: 'Putih polos',
    solid: 'Warna solid',
    gradient: 'Gradasi',
    pattern: 'Pola',
    image: 'Gambar',
};

interface Props {
    layout: InvoiceLayout;
    paper?: PaperDesign;
    image: string | null;
    imageField: () => ReactNode;
    onChange: (paper: PaperDesign) => void;
    backdrop: CanvasBackdrop;
    onBackdropChange: (backdrop: CanvasBackdrop) => void;
}

export function PaperSettings({
    layout,
    paper = paperModes.template,
    image,
    imageField,
    onChange,
    backdrop,
    onBackdropChange,
}: Props) {
    const { t } = useLanguage();
    const surface = resolvePaper(layout, paper);

    return (
        <div className="grid gap-4">
            <div className="grid gap-2.5">
                <FormField name="paper-kind" label={t('Latar kertas')}>
                    <ChoiceSelect
                        id="paper-kind"
                        className="w-full"
                        value={paper.kind}
                        onValueChange={(value) => onChange(paperModes[value as PaperDesign['kind']])}
                    >
                        {Object.entries(surfaceLabels).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                                {t(label)}
                            </SelectItem>
                        ))}
                    </ChoiceSelect>
                    <p className="text-xs text-muted-foreground">{t('Latar kertas tampil di pratinjau dan PDF.')}</p>
                </FormField>
                <div
                    aria-hidden="true"
                    className="h-15 rounded-md border bg-white"
                    style={paperBackgroundStyle(surface, image, true)}
                />
            </div>

            {paper.kind === 'solid' && (
                <PaperColor
                    id="paper-color"
                    label={t('Warna kertas')}
                    value={paper.color}
                    onChange={(color) => onChange({ ...paper, color })}
                />
            )}

            {paper.kind === 'gradient' && (
                <>
                    <div className="grid grid-cols-2 gap-2.5">
                        <PaperColor
                            id="paper-start"
                            label={t('Warna awal')}
                            value={paper.start}
                            onChange={(start) => onChange({ ...paper, start })}
                        />
                        <PaperColor
                            id="paper-end"
                            label={t('Warna akhir')}
                            value={paper.end}
                            onChange={(end) => onChange({ ...paper, end })}
                        />
                    </div>
                    <FormField name="paper-direction" label={t('Arah gradasi')}>
                        <ChoiceSelect
                            id="paper-direction"
                            className="w-full"
                            value={paper.direction}
                            onValueChange={(value) => {
                                onChange({ ...paper, direction: value as typeof paper.direction });
                            }}
                        >
                            <SelectItem value="horizontal">{t('Kiri ke kanan')}</SelectItem>
                            <SelectItem value="vertical">{t('Atas ke bawah')}</SelectItem>
                            <SelectItem value="diagonal">Diagonal</SelectItem>
                        </ChoiceSelect>
                    </FormField>
                </>
            )}

            {paper.kind === 'pattern' && (
                <div className="grid grid-cols-2 gap-2.5">
                    <FormField name="paper-pattern" label={t('Jenis pola')}>
                        <ChoiceSelect
                            id="paper-pattern"
                            className="w-full"
                            value={paper.pattern}
                            onValueChange={(value) => {
                                onChange({ ...paper, pattern: value as typeof paper.pattern });
                            }}
                        >
                            <SelectItem value="grid">Grid</SelectItem>
                            <SelectItem value="dots">{t('Titik')}</SelectItem>
                            <SelectItem value="lines">Diagonal</SelectItem>
                        </ChoiceSelect>
                    </FormField>
                    <PaperColor
                        id="paper-pattern-color"
                        label={t('Warna pola')}
                        value={paper.color}
                        onChange={(color) => onChange({ ...paper, color })}
                    />
                </div>
            )}

            {paper.kind === 'image' && (
                <>
                    {imageField()}
                    <FormField name="paper-fit" label={t('Penempatan gambar')}>
                        <ChoiceSelect
                            id="paper-fit"
                            className="w-full"
                            value={paper.fit}
                            onValueChange={(value) => {
                                onChange({ ...paper, fit: value as typeof paper.fit });
                            }}
                        >
                            <SelectItem value="cover">{t('Penuhi kertas')}</SelectItem>
                            <SelectItem value="contain">{t('Tampilkan seluruh gambar')}</SelectItem>
                        </ChoiceSelect>
                    </FormField>
                    <FormField name="paper-overlay" label={t('Lapisan putih')}>
                        <div className="flex items-center gap-2">
                            <Slider
                                min={78}
                                max={100}
                                value={[paper.overlay]}
                                thumbProps={{
                                    id: 'paper-overlay',
                                    'aria-label': 'Lapisan putih',
                                    'aria-valuetext': `${paper.overlay}%`,
                                }}
                                onValueChange={([overlay]) => onChange({ ...paper, overlay })}
                                className="min-h-8"
                            />
                            <span
                                aria-hidden="true"
                                className="w-9 text-right text-xs text-muted-foreground tabular-nums"
                            >
                                {paper.overlay}%
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground">{t('Naikkan nilainya agar teks lebih jelas.')}</p>
                    </FormField>
                </>
            )}

            <Separator />
            <FormField name="canvas-backdrop" label={t('Latar area kerja')}>
                <ChoiceSelect
                    id="canvas-backdrop"
                    className="w-full"
                    value={backdrop}
                    onValueChange={(value) => onBackdropChange(value as CanvasBackdrop)}
                >
                    <SelectItem value="dots">{t('Titik')}</SelectItem>
                    <SelectItem value="grid">Grid</SelectItem>
                    <SelectItem value="plain">{t('Polos')}</SelectItem>
                </ChoiceSelect>
                <p className="text-xs text-muted-foreground">{t('Tampil di luar kertas saat mengedit.')}</p>
            </FormField>
        </div>
    );
}

function PaperColor({
    id,
    label,
    value,
    onChange,
}: {
    id: string;
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const { t } = useLanguage();
    return (
        <FormField name={id} label={t(label)}>
            <Input
                id={id}
                type="color"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                className="min-w-0 cursor-pointer p-1"
            />
        </FormField>
    );
}
