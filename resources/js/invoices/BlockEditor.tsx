import { useLanguage } from '@/i18n/language';
import { ArrowDown, ArrowUp, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';

import { DangerConfirmation } from '@/components/danger-confirmation';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ChoiceSelect } from '@/components/choice-select';
import { SelectGroup, SelectItem, SelectLabel } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { PanelHeading } from './BuilderWorkspace';
import { FormField } from '@/components/form-field';
import { blockLabels, defaultCustomization, defaultTable, maxBlockHeight, requiredBlocks } from './invoice';
import type { BlockId, BlockPlacement, InvoiceCustomization, InvoiceTable } from './invoice';
import { gridColumn, gridColumns, gridSpan } from './canvas-grid';
import type { CanvasRows, CanvasSize, CanvasTarget } from './canvas-grid';

type Design = Pick<InvoiceCustomization, 'blocks' | 'density' | 'table'>;

function commitSizeOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.blur();
}

export function BlockEditor({
    design,
    selected,
    layout,
    onResize,
    onPlace,
    onChange,
}: {
    design: Design;
    selected: BlockId;
    layout: CanvasRows;
    onResize: (id: BlockId, changes: CanvasSize) => void;
    onPlace: (id: BlockId, target: CanvasTarget) => void;
    onChange: (design: Design) => void;
}) {
    const { t } = useLanguage();
    const [announcement, setAnnouncement] = useState('');
    const index = design.blocks.findIndex(({ id }) => id === selected);
    const block = design.blocks[index];
    const currentRow = layout.find((row) => row.some(({ block }) => block.id === selected));
    const cell = currentRow?.find(({ block }) => block.id === selected);
    const span = cell?.span ?? block.grid?.span ?? (block.width === 'half' ? 6 : gridColumns);
    const column = cell?.column ?? block.grid?.column ?? 1;
    const table = design.table ?? defaultTable;

    function move(offset: number) {
        const destination = index + offset;
        if (destination < 0 || destination >= design.blocks.length) return;
        const blocks = [...design.blocks];
        blocks.splice(index, 1);
        blocks.splice(destination, 0, block);
        onChange({ ...design, blocks });
        setAnnouncement(`${t(blockLabels[selected])} berada di urutan ${destination + 1}.`);
    }

    function changeBlock(settings: Partial<BlockPlacement>) {
        onChange({
            ...design,
            blocks: design.blocks.map((item) => (item.id === selected ? { ...item, ...settings } : item)),
        });
    }

    function changeTable(settings: Partial<InvoiceTable>) {
        onChange({ ...design, table: { ...table, ...settings } });
    }

    return (
        <div className="grid gap-4">
            <PanelHeading title={t(blockLabels[selected])}>
                {t('Klik blok di kanvas untuk memilihnya. Atur posisi dan ukuran di grid 12 kolom.')}
            </PanelHeading>
            <div className="grid grid-cols-2 gap-2">
                <Button
                    type="button"
                    variant="outline"
                    aria-disabled={index === 0}
                    onClick={() => move(-1)}
                    className="aria-disabled:opacity-50"
                >
                    <ArrowUp /> {t('Naikkan')}
                </Button>
                <Button
                    type="button"
                    variant="outline"
                    aria-disabled={index === design.blocks.length - 1}
                    onClick={() => move(1)}
                    className="aria-disabled:opacity-50"
                >
                    <ArrowDown /> {t('Turunkan')}
                </Button>
            </div>
            <FormField name="block-row" label={t('Baris blok')}>
                <ChoiceSelect
                    id="block-row"
                    placeholder={t('Blok belum tampil')}
                    className="w-full"
                    disabled={!currentRow}
                    value={currentRow?.[0].block.id ?? ''}
                    onValueChange={(value) => {
                        const rowId = value.replace('before:', '');
                        const row = layout.find((row) => row[0].block.id === rowId);
                        if (!row && value !== 'end') return;
                        onPlace(selected, {
                            row: row?.[0].block.id ?? 'end',
                            column,
                            startsRow: value.startsWith('before:') || value === 'end',
                        });
                    }}
                >
                    <SelectGroup>
                        <SelectLabel>{t('Gabungkan ke baris')}</SelectLabel>
                        {layout.map(([{ block }], i) => (
                            <SelectItem key={block.id} value={block.id}>
                                {i + 1} · {t(blockLabels[block.id])}
                            </SelectItem>
                        ))}
                    </SelectGroup>
                    <SelectGroup>
                        <SelectLabel>{t('Buat baris baru')}</SelectLabel>
                        {layout.map(([{ block }], i) => (
                            <SelectItem key={block.id} value={`before:${block.id}`}>
                                {t('Sebelum baris')} {i + 1}
                            </SelectItem>
                        ))}
                        <SelectItem value="end">{t('Setelah baris terakhir')}</SelectItem>
                    </SelectGroup>
                </ChoiceSelect>
            </FormField>
            <div className="grid grid-cols-2 gap-3">
                <FormField name="block-column" label={t('Kolom awal')}>
                    <Input
                        key={`${selected}-${column}`}
                        id="block-column"
                        type="number"
                        min={1}
                        max={gridColumns - span + 1}
                        step={1}
                        defaultValue={column}
                        onKeyDown={commitSizeOnEnter}
                        onBlur={(event) => {
                            const next = gridColumn(event.currentTarget.valueAsNumber || column, span);
                            event.currentTarget.value = String(next);
                            if (next !== column) onResize(selected, { column: next, minHeight: block.min_height });
                        }}
                    />
                </FormField>
                <FormField name="block-span" label={t('Lebar (kolom)')}>
                    <Input
                        key={`${selected}-${span}`}
                        id="block-span"
                        type="number"
                        min={1}
                        max={gridColumns}
                        step={1}
                        defaultValue={span}
                        onKeyDown={commitSizeOnEnter}
                        onBlur={(event) => {
                            const next = gridSpan(event.currentTarget.valueAsNumber || span);
                            event.currentTarget.value = String(next);
                            if (next !== span) onResize(selected, { span: next, minHeight: block.min_height });
                        }}
                    />
                </FormField>
            </div>
            <div className="grid grid-cols-2 items-end gap-3">
                <FormField name="block-min-height" label={t('Tinggi minimum (pt)')}>
                    <Input
                        key={`${selected}-${block.min_height}`}
                        id="block-min-height"
                        type="number"
                        min={0}
                        max={maxBlockHeight}
                        step={1}
                        defaultValue={block.min_height ?? ''}
                        placeholder={t('Otomatis')}
                        onKeyDown={commitSizeOnEnter}
                        onBlur={(event) => {
                            const height = Math.max(
                                0,
                                Math.min(maxBlockHeight, Math.round(event.currentTarget.valueAsNumber || 0)),
                            );
                            event.currentTarget.value = height ? String(height) : '';
                            if (height !== (block.min_height ?? 0))
                                onResize(selected, { minHeight: height || undefined });
                        }}
                    />
                </FormField>
                <FormField name="block-align" label={t('Perataan isi')}>
                    <ChoiceSelect
                        id="block-align"
                        className="w-full"
                        value={block.align}
                        onValueChange={(value) => changeBlock({ align: value as BlockPlacement['align'] })}
                    >
                        <SelectItem value="left">{t('Kiri')}</SelectItem>
                        <SelectItem value="center">{t('Tengah')}</SelectItem>
                        <SelectItem value="right">{t('Kanan')}</SelectItem>
                    </ChoiceSelect>
                </FormField>
            </div>
            <FormField name="block-surface" label={t('Penekanan blok')}>
                <ChoiceSelect
                    id="block-surface"
                    className="w-full"
                    value={block.surface ?? 'plain'}
                    onValueChange={(value) => changeBlock({ surface: value as BlockPlacement['surface'] })}
                >
                    <SelectItem value="plain">{t('Polos')}</SelectItem>
                    <SelectItem value="tint">{t('Latar aksen')}</SelectItem>
                    <SelectItem value="rule">{t('Garis aksen')}</SelectItem>
                </ChoiceSelect>
            </FormField>
            {!requiredBlocks.has(selected) && (
                <div className="flex items-center gap-2">
                    <Checkbox
                        id="block-visible"
                        checked={!block.hidden}
                        onCheckedChange={(checked) => changeBlock({ hidden: checked !== true })}
                    />
                    <Label htmlFor="block-visible">{t('Tampilkan di invoice')}</Label>
                </div>
            )}
            {selected === 'items' && (
                <>
                    <Separator />
                    <h3 className="text-sm font-semibold">{t('Tabel rincian')}</h3>
                    <FormField name="table-style" label={t('Gaya tabel')}>
                        <ChoiceSelect
                            id="table-style"
                            className="w-full"
                            value={table.style}
                            onValueChange={(value) => changeTable({ style: value as InvoiceTable['style'] })}
                        >
                            <SelectItem value="lined">{t('Garis antarbaris')}</SelectItem>
                            <SelectItem value="striped">{t('Baris selang-seling')}</SelectItem>
                            <SelectItem value="plain">{t('Polos')}</SelectItem>
                        </ChoiceSelect>
                    </FormField>
                    <FormField name="table-description" label={t('Judul kolom rincian')}>
                        <Input
                            id="table-description"
                            maxLength={36}
                            value={table.description}
                            onChange={(event) => changeTable({ description: event.target.value })}
                            required
                        />
                    </FormField>
                    <FormField name="table-amount" label={t('Judul kolom nominal')}>
                        <Input
                            id="table-amount"
                            maxLength={36}
                            value={table.amount}
                            onChange={(event) => changeTable({ amount: event.target.value })}
                            required
                        />
                    </FormField>
                    <div className="grid gap-3">
                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="table-quantity"
                                checked={table.quantity}
                                onCheckedChange={(checked) => changeTable({ quantity: checked === true })}
                            />
                            <Label htmlFor="table-quantity">{t('Kolom jumlah')}</Label>
                        </div>
                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="table-unit-price"
                                checked={table.unit_price}
                                onCheckedChange={(checked) => changeTable({ unit_price: checked === true })}
                            />
                            <Label htmlFor="table-unit-price">{t('Kolom harga satuan')}</Label>
                        </div>
                    </div>
                </>
            )}
            <Separator />
            <FormField name="invoice-density" label={t('Jarak antarblok')}>
                <ChoiceSelect
                    id="invoice-density"
                    className="w-full"
                    value={design.density}
                    onValueChange={(value) => onChange({ ...design, density: value as Design['density'] })}
                >
                    <SelectItem value="compact">{t('Rapat')}</SelectItem>
                    <SelectItem value="comfortable">{t('Sedang')}</SelectItem>
                    <SelectItem value="spacious">{t('Lapang')}</SelectItem>
                </ChoiceSelect>
            </FormField>
            <DangerConfirmation
                title={t('Reset tata letak invoice?')}
                description={t(
                    'Susunan, ukuran, jarak blok, dan pengaturan tabel akan dikembalikan ke pengaturan awal.',
                )}
                confirmLabel={t('Reset tata letak')}
                onConfirm={() => {
                    onChange({
                        ...design,
                        blocks: defaultCustomization.blocks,
                        density: defaultCustomization.density,
                        table: defaultTable,
                    });
                    setAnnouncement(t('Tata letak dikembalikan ke susunan awal.'));
                }}
                trigger={
                    <Button type="button" variant="destructive">
                        <RotateCcw aria-hidden="true" /> {t('Reset tata letak')}
                    </Button>
                }
            />
            <p role="status" className="sr-only">
                {announcement}
            </p>
        </div>
    );
}
