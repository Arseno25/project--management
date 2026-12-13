import { useLanguage } from '@/i18n/language';
import { Check } from 'lucide-react';

import { FormField, invalidField } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectItem } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AssetField } from './AssetField';
import { PanelHeading } from './BuilderWorkspace';
import { PaperSettings } from './PaperSettings';
import { invoiceFonts, invoiceFontSizes } from './invoice';
import type {
    AssetName,
    InvoiceAssets,
    InvoiceDetails,
    InvoiceLayout,
    InvoiceTypography,
    PaperDesign,
} from './invoice';
import { invoiceTemplates, paperBackgroundStyle, resolvePaper } from './paper-style';
import type { CanvasBackdrop } from './paper-style';

export type DesignSection = 'templates' | 'paper' | 'font' | 'assets';

const palette = [
    { color: '#3f4bd6', label: 'Indigo' },
    { color: '#284c3b', label: 'Hijau pinus' },
    { color: '#2e4059', label: 'Biru tinta' },
    { color: '#8e4539', label: 'Terakota' },
    { color: '#60447d', label: 'Ungu' },
];

interface Props {
    details: InvoiceDetails;
    errors: Partial<Record<AssetName | 'layout' | 'accent', string>>;
    assets: InvoiceAssets;
    section: DesignSection;
    onSectionChange: (section: DesignSection) => void;
    paper?: PaperDesign;
    onPaperChange: (paper: PaperDesign) => void;
    backdrop: CanvasBackdrop;
    onBackdropChange: (backdrop: CanvasBackdrop) => void;
    typography: InvoiceTypography;
    onTemplate: (template: InvoiceLayout, color: string) => void;
    onAccent: (color: string) => void;
    onTypography: (typography: InvoiceTypography) => void;
    onFile: (name: AssetName, file: File | null) => void;
    gallery: Record<AssetName, number | null>;
    onSelectAsset: (name: AssetName, id: number) => void;
}

const sections: { id: DesignSection; label: string }[] = [
    { id: 'templates', label: 'Template' },
    { id: 'paper', label: 'Kertas' },
    { id: 'font', label: 'Font' },
    { id: 'assets', label: 'Aset' },
];

export function BrandingEditor({
    details,
    errors,
    assets,
    section,
    onSectionChange,
    paper,
    onPaperChange,
    backdrop,
    onBackdropChange,
    typography,
    onTemplate,
    onAccent,
    onTypography,
    onFile,
    gallery,
    onSelectAsset,
}: Props) {
    const { t } = useLanguage();
    function assetField(name: AssetName) {
        return (
            <AssetField
                key={name}
                name={name}
                asset={assets[name]}
                error={errors[name]}
                selected={gallery[name]}
                onSelect={(id) => onSelectAsset(name, id)}
                onChange={(file) => onFile(name, file)}
            />
        );
    }

    return (
        <div className="grid min-w-0 gap-4">
            <PanelHeading title={t('Desain invoice')}>{t('Atur tampilan dokumen dan aset merek.')}</PanelHeading>
            <Tabs
                value={section}
                onValueChange={(value) => onSectionChange(value as DesignSection)}
                className="min-w-0 gap-4"
            >
                <TabsList aria-label={t('Bagian desain')} className="grid w-full grid-cols-4">
                    {sections.map(({ id, label }) => (
                        <TabsTrigger key={id} value={id} className="px-1.5 text-xs">
                            {t(label)}
                        </TabsTrigger>
                    ))}
                </TabsList>

                <TabsContent value="templates" className="grid gap-4">
                    <div className="grid grid-cols-2 gap-2">
                        {(Object.keys(invoiceTemplates) as InvoiceLayout[]).map((id) => {
                            const template = invoiceTemplates[id];
                            const active = details.layout === id;
                            return (
                                <Button
                                    key={id}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => onTemplate(id, template.color)}
                                    variant="outline"
                                    className="group relative grid h-auto min-w-0 gap-1.5 rounded-lg p-2 text-xs font-medium aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-primary"
                                >
                                    <span aria-hidden="true" className="grid h-17 place-items-center rounded bg-muted">
                                        <span
                                            className="relative grid h-13 w-10 content-start gap-[3px] overflow-hidden rounded-[2px] bg-white px-[4px] shadow-sm"
                                            style={paperBackgroundStyle(resolvePaper(id), null, true)}
                                        >
                                            <span
                                                className="-mx-[4px] mb-1"
                                                style={{
                                                    backgroundColor: template.color,
                                                    height: Math.max(1, template.stripe / 3),
                                                }}
                                            />
                                            <span
                                                className={`rounded-sm ${template.heading ? 'h-1.5 w-4' : 'h-1 w-5'}`}
                                                style={{ backgroundColor: template.color }}
                                            />
                                            <span className="mt-0.5 h-px bg-slate-400/40" />
                                            <span className="h-px bg-slate-400/40" />
                                            <span
                                                className="mt-0.5 ml-auto h-1.5 w-3/5"
                                                style={
                                                    template.total === 'line'
                                                        ? { borderTop: `1px solid ${template.color}` }
                                                        : { backgroundColor: `${template.color}30` }
                                                }
                                            />
                                        </span>
                                        {active && (
                                            <span className="absolute top-1.5 right-1.5 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
                                                <Check className="size-3" />
                                            </span>
                                        )}
                                    </span>
                                    {t(template.label)}
                                </Button>
                            );
                        })}
                    </div>
                    {errors.layout && (
                        <p role="alert" className="text-sm text-destructive">
                            {errors.layout}
                        </p>
                    )}
                    {paper && paper.kind !== 'template' && (
                        <p className="text-xs leading-5 text-muted-foreground">
                            {t('Untuk memakai latar bawaan, pilih Ikuti template di tab Kertas.')}
                        </p>
                    )}

                    <div className="grid gap-2 border-t pt-3">
                        <p className="text-sm font-medium">{t('Warna aksen')}</p>
                        <div className="flex flex-wrap items-center gap-2">
                            {palette.map(({ color, label }) => (
                                <Button
                                    key={color}
                                    type="button"
                                    aria-label={t(label)}
                                    aria-pressed={details.accent.toLowerCase() === color}
                                    title={t(label)}
                                    onClick={() => onAccent(color)}
                                    style={{ backgroundColor: color }}
                                    className="grid size-8 shrink-0 place-items-center rounded-full text-white outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-ring"
                                >
                                    {details.accent.toLowerCase() === color && (
                                        <Check aria-hidden="true" className="size-3.5" />
                                    )}
                                </Button>
                            ))}
                            <Input
                                id="accent"
                                aria-label={t('Warna aksen kustom')}
                                title={t('Warna aksen kustom')}
                                type="color"
                                className="h-8 w-10 cursor-pointer p-1"
                                value={details.accent}
                                onChange={(event) => onAccent(event.target.value)}
                                {...invalidField('accent', errors.accent)}
                            />
                        </div>
                        {errors.accent && (
                            <p id="accent-error" role="alert" className="text-sm text-destructive">
                                {errors.accent}
                            </p>
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="paper">
                    <PaperSettings
                        layout={details.layout}
                        paper={paper}
                        image={assets.background_image}
                        imageField={() => assetField('background_image')}
                        onChange={onPaperChange}
                        backdrop={backdrop}
                        onBackdropChange={onBackdropChange}
                    />
                </TabsContent>

                <TabsContent value="font" className="grid gap-3">
                    <FormField name="invoice-font" label={t('Jenis font')}>
                        <ChoiceSelect
                            id="invoice-font"
                            className="w-full"
                            value={typography.font}
                            onValueChange={(value) =>
                                onTypography({ ...typography, font: value as InvoiceTypography['font'] })
                            }
                        >
                            {Object.entries(invoiceFonts).map(([value, { label }]) => (
                                <SelectItem key={value} value={value}>
                                    {t(label)}
                                </SelectItem>
                            ))}
                        </ChoiceSelect>
                    </FormField>
                    <div className="grid grid-cols-2 gap-3">
                        {(Object.keys(invoiceFontSizes) as (keyof typeof invoiceFontSizes)[]).map((field) => {
                            const { label, min, max } = invoiceFontSizes[field];
                            return (
                                <FormField key={field} name={field} label={t(label)}>
                                    <Input
                                        id={field}
                                        type="number"
                                        min={min}
                                        max={max}
                                        step={1}
                                        placeholder={t('Otomatis')}
                                        value={typography[field] ?? ''}
                                        onChange={(event) =>
                                            onTypography({
                                                ...typography,
                                                [field]: event.target.value ? Number(event.target.value) : undefined,
                                            })
                                        }
                                    />
                                </FormField>
                            );
                        })}
                    </div>
                </TabsContent>

                <TabsContent value="assets" className="grid gap-3">
                    <p className="text-xs leading-5 text-muted-foreground">
                        {t('Simpan gambar ke galeri untuk dipakai di invoice lain.')}
                    </p>
                    {(['logo', 'signature', 'stamp'] as const).map(assetField)}
                </TabsContent>
            </Tabs>
        </div>
    );
}
