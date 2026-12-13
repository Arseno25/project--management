import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { CanvasBlock, CanvasDropArea, CanvasGridRow, CanvasSortContext, canvasRowClass } from './BlockNavigator';
import { canvasRows } from './canvas-grid';
import { invoiceTemplates, paperBackgroundStyle, resolvePaper } from './paper-style';
import type { CanvasSize } from './canvas-grid';
import { formatRupiah } from '../subscriptions/subscription';
import {
    assetLabels,
    blockLabels,
    defaultCustomization,
    defaultTable,
    densitySpacing,
    invoiceAdjustments,
    invoiceDate,
    invoiceBlockHasContent,
    defaultTypography,
    invoiceFonts,
    invoiceFontSize,
    invoiceLines,
    invoiceReferences,
    invoiceTotals,
    paymentLines,
} from './invoice';
import type { BlockId, InvoiceAssets, InvoiceCustomization, InvoiceDetails, InvoiceProject } from './invoice';

interface Props {
    details: InvoiceDetails;
    project: InvoiceProject;
    assets: InvoiceAssets;
    number: string;
    customization?: InvoiceCustomization | null;
    editing?: {
        selected: BlockId;
        onSelect: (id: BlockId) => void;
        onResize: (id: BlockId, size: CanvasSize) => void;
        onConfigure: (id: BlockId) => void;
        placeholders: ReadonlySet<BlockId>;
    };
}

const metadata = 'text-[.75em] font-semibold tracking-[0.105em] wrap-anywhere text-muted-foreground uppercase';
const paragraph = 'text-[1em] leading-normal wrap-anywhere whitespace-pre-line text-muted-foreground';
const alignment = { left: 'text-left', center: 'text-center', right: 'text-right' };
const imageAlignment = { left: 'mr-auto', center: 'mx-auto', right: 'ml-auto' };

export function InvoicePaper({
    details,
    project,
    assets,
    number,
    customization = defaultCustomization,
    editing,
}: Props) {
    const settings = customization ?? defaultCustomization;
    const spacing = densitySpacing[settings.density];
    const accent = details.accent;
    const template = invoiceTemplates[details.layout];
    const linedTotal = template.total === 'line';
    const paperSurface = resolvePaper(details.layout, settings.paper);
    const highlight = `color-mix(in srgb, ${accent} 12%, white)`;
    const rows = canvasRows(settings, details, assets, editing?.placeholders);
    const typography = settings.typography ?? defaultTypography;
    const fontFamily = invoiceFonts[typography.font].css;
    const serifTitle = typography.font === 'serif' || (typography.font === 'template' && template.heading === 'serif');
    const titleSize = invoiceFontSize(typography, 'title_size');
    const bodySize = invoiceFontSize(typography, 'body_size') ?? 10.5;
    const totals = invoiceTotals(project, settings.billing);
    const table = settings.table ?? defaultTable;
    const lines = invoiceLines(project, settings.billing);
    const adjustments = invoiceAdjustments(project, settings.billing);
    const blocks: Partial<Record<BlockId, ReactNode>> = {
        title: (
            <>
                <h2
                    className={`text-[clamp(1rem,12cqi,3.25rem)] leading-[1.06] tracking-tight wrap-anywhere ${serifTitle ? 'font-serif font-normal' : 'font-semibold'}`}
                    style={{ fontFamily, fontSize: titleSize ? `${titleSize}pt` : undefined }}
                >
                    {details.title || 'Invoice'}
                </h2>
                <p className="mt-3 inline-block rounded border bg-muted px-2 py-1 text-[.86em] font-medium text-muted-foreground tabular-nums">
                    {number}
                </p>
                {invoiceReferences(details).map((line) => (
                    <p key={line} className="mt-1 text-[.86em] wrap-anywhere text-muted-foreground">
                        {line}
                    </p>
                ))}
            </>
        ),
        sender: (
            <DocumentText
                label="Diterbitkan oleh"
                title={details.sender_name || 'Nama penerbit'}
                text={details.sender_details}
            />
        ),
        client: <DocumentText label="Ditagihkan kepada" title={project.client_name} text={details.client_details} />,
        issued_on: <DocumentText label="Tanggal terbit" title={invoiceDate(details.issued_on)} />,
        due_on: <DocumentText label="Jatuh tempo" title={invoiceDate(details.due_on ?? '')} />,
        project: (
            <DocumentText
                label="Proyek"
                title={project.project_name}
                text={[project.domain, project.hosting].filter(Boolean).join(' · ')}
            />
        ),
        items: (
            <div className="@container/items min-w-0">
                <dl className="grid gap-2 text-[.86em] wrap-anywhere @min-[12rem]/items:hidden">
                    {lines.map(({ label, amount, quantity, unit_price }, index) => (
                        <div className="grid gap-0.5 border-b pb-2 last:border-b-0" key={index}>
                            <dt className="font-medium">{label || 'Item tambahan'}</dt>
                            <dd>
                                {(table.quantity || table.unit_price || quantity > 1) && (
                                    <span className="block text-muted-foreground">
                                        {quantity} × {formatRupiah(unit_price)}
                                    </span>
                                )}
                                <span className="block font-semibold tabular-nums">{formatRupiah(amount)}</span>
                            </dd>
                        </div>
                    ))}
                </dl>
                <div className="hidden @min-[12rem]/items:block">
                    <Table aria-label="Rincian biaya invoice" className="table-fixed text-[.86em] sm:text-[1em]">
                        <colgroup>
                            <col />
                            {table.quantity && <col className="w-[12%]" />}
                            {table.unit_price && <col className="w-[23%]" />}
                            <col className="w-[29%]" />
                        </colgroup>
                        <TableHeader
                            className={metadata}
                            style={
                                template.table === 'plain' || table.style === 'plain'
                                    ? undefined
                                    : { backgroundColor: template.table === 'accent' ? highlight : 'var(--muted)' }
                            }
                        >
                            <TableRow className={table.style === 'plain' ? 'border-transparent' : undefined}>
                                <TableHead
                                    scope="col"
                                    className="h-auto px-2 py-2.5 text-inherit wrap-anywhere whitespace-normal"
                                >
                                    {table.description || 'Rincian layanan'}
                                </TableHead>
                                {table.quantity && (
                                    <TableHead
                                        scope="col"
                                        className="h-auto px-1 text-right text-inherit wrap-anywhere whitespace-normal"
                                    >
                                        Jml.
                                    </TableHead>
                                )}
                                {table.unit_price && (
                                    <TableHead
                                        scope="col"
                                        className="h-auto px-1 text-right text-inherit wrap-anywhere whitespace-normal"
                                    >
                                        Harga
                                    </TableHead>
                                )}
                                <TableHead
                                    scope="col"
                                    className="h-auto px-2 text-right text-inherit wrap-anywhere whitespace-normal"
                                >
                                    {table.amount || 'Nominal'}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {lines.map(({ label, amount, quantity, unit_price }, index) => (
                                <TableRow
                                    key={index}
                                    className={
                                        table.style === 'lined'
                                            ? ''
                                            : table.style === 'striped'
                                              ? 'border-transparent even:bg-muted'
                                              : 'border-transparent'
                                    }
                                >
                                    <TableHead
                                        scope="row"
                                        className="h-auto px-2 py-2.5 text-inherit wrap-anywhere whitespace-normal"
                                    >
                                        {label || 'Item tambahan'}
                                        {!table.quantity && !table.unit_price && quantity > 1 && (
                                            <span className="mt-0.5 block text-[.86em] font-normal text-muted-foreground">
                                                {quantity} × {formatRupiah(unit_price)}
                                            </span>
                                        )}
                                    </TableHead>
                                    {table.quantity && (
                                        <TableCell className="px-1 text-right [overflow-wrap:anywhere] whitespace-normal tabular-nums">
                                            {quantity}
                                        </TableCell>
                                    )}
                                    {table.unit_price && (
                                        <TableCell className="px-1 text-right [overflow-wrap:anywhere] whitespace-normal tabular-nums">
                                            {formatRupiah(unit_price)}
                                        </TableCell>
                                    )}
                                    <TableCell className="px-2 text-right font-semibold [overflow-wrap:anywhere] whitespace-normal tabular-nums">
                                        {formatRupiah(amount)}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </div>
        ),
        total: (
            <div
                className={
                    linedTotal ? 'border-t px-[min(0.625rem,5cqi)] pt-3' : 'rounded-lg px-[min(1rem,5cqi)] py-3.5'
                }
                style={linedTotal ? { borderColor: accent } : { backgroundColor: highlight }}
            >
                {adjustments.length > 0 && (
                    <dl className="mb-3 grid gap-1 border-b border-foreground/12 pb-3 text-[.91em] text-muted-foreground">
                        {adjustments.map(({ label, amount }) => (
                            <div className="flex flex-wrap justify-between gap-x-2" key={label}>
                                <dt>{label}</dt>
                                <dd className="font-medium tabular-nums">{formatRupiah(amount)}</dd>
                            </div>
                        ))}
                    </dl>
                )}
                <p className={metadata}>Total tagihan</p>
                <p className="mt-1 text-[1.71em] font-semibold tracking-[-0.035em] wrap-anywhere tabular-nums">
                    {formatRupiah(totals.total)}
                </p>
            </div>
        ),
        payments: (
            <div className="rounded-lg border bg-muted/75 px-[min(0.875rem,5cqi)] py-3.5">
                <h3 className={metadata}>Metode pembayaran</h3>
                <div className="mt-2.5 grid gap-2.5">
                    {settings.payments
                        .filter((payment) => payment.method.trim())
                        .map((payment, index) => (
                            <div key={index}>
                                <p className="font-semibold wrap-anywhere">{payment.method}</p>
                                {paymentLines(payment).map((line, index) => (
                                    <p
                                        key={index}
                                        className="text-[1em] leading-normal wrap-anywhere text-muted-foreground tabular-nums"
                                    >
                                        {line}
                                    </p>
                                ))}
                            </div>
                        ))}
                </div>
            </div>
        ),
        notes: <DocumentText label="Catatan" text={details.notes} />,
    };

    const paper = (
        <article
            aria-label="Dokumen invoice"
            data-paper-background={paperSurface.kind}
            className="invoice-paper @container min-w-0 overflow-hidden rounded-md bg-card text-card-foreground"
            style={{
                fontFamily,
                fontSize: `${bodySize}pt`,
                ...paperBackgroundStyle(paperSurface, assets.background_image),
            }}
        >
            <div aria-hidden="true" style={{ backgroundColor: accent, height: template.stripe }} />
            <div
                className="grid content-start px-[min(var(--invoice-padding),5cqi)] @min-[32rem]:min-h-[calc(100cqi*297/210)]"
                style={
                    {
                        '--invoice-padding': `${spacing.padding}px`,
                        gap: editing ? 0 : spacing.gap,
                        paddingBlock: spacing.padding,
                    } as React.CSSProperties
                }
            >
                {rows.map((row, index) => {
                    const rowId = row[0].block.id;
                    const blocksInRow = row.map((cell) => {
                        const { column, span, block } = cell;
                        const { id, align, surface, width_percent, min_height, grid } = block;
                        const content = (
                            <section
                                key={id}
                                aria-label={blockLabels[id]}
                                data-invoice-block={id}
                                className={`@container/block min-w-0 ${editing ? '' : '@min-[28rem]:[grid-column:var(--invoice-area)]'} ${alignment[align]} ${surface === 'tint' ? 'rounded-md p-2.5' : surface === 'rule' ? 'border-t pt-2' : ''}`}
                                style={
                                    {
                                        '--invoice-area': `${column} / span ${span}`,
                                        backgroundColor: surface === 'tint' ? highlight : undefined,
                                        borderColor: surface === 'rule' ? accent : undefined,
                                        width: !editing && !grid && width_percent ? `${width_percent}%` : undefined,
                                        minHeight: !editing && min_height ? `${min_height}pt` : undefined,
                                    } as CSSProperties
                                }
                            >
                                {editing && !invoiceBlockHasContent(id, settings, details, assets) ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-auto min-h-10 w-full border-dashed whitespace-normal text-muted-foreground"
                                        onClick={() => editing.onConfigure(id)}
                                    >
                                        Isi {blockLabels[id].toLowerCase()}
                                    </Button>
                                ) : id === 'logo' || id === 'signature' || id === 'stamp' ? (
                                    <img
                                        src={assets[id] ?? undefined}
                                        alt={assetLabels[id]}
                                        draggable={false}
                                        className={`block h-auto max-h-20 max-w-full object-contain ${width_percent || min_height ? 'w-full' : id === 'logo' ? 'w-36' : 'w-32'} ${imageAlignment[align]}`}
                                        style={{
                                            maxHeight: min_height ? `${min_height}pt` : undefined,
                                            objectPosition: align,
                                        }}
                                    />
                                ) : (
                                    blocks[id]
                                )}
                            </section>
                        );
                        return editing ? (
                            <CanvasBlock
                                key={id}
                                cell={cell}
                                selected={editing.selected === id}
                                onSelect={editing.onSelect}
                                onResize={editing.onResize}
                            >
                                {content}
                            </CanvasBlock>
                        ) : (
                            content
                        );
                    });
                    return editing ? (
                        <Fragment key={rowId}>
                            <CanvasDropArea row={rowId} height={index === 0 ? 8 : spacing.gap} />
                            <CanvasGridRow row={row}>{blocksInRow}</CanvasGridRow>
                        </Fragment>
                    ) : (
                        <div key={rowId} className={canvasRowClass} data-canvas-row={rowId}>
                            {blocksInRow}
                        </div>
                    );
                })}
                {editing && <CanvasDropArea height={48} />}
            </div>
        </article>
    );

    return editing ? (
        <CanvasSortContext ids={rows.flatMap((row) => row.map(({ block }) => block.id))}>{paper}</CanvasSortContext>
    ) : (
        paper
    );
}

function DocumentText({ label, title, text }: { label: string; title?: string; text?: string | null }) {
    return (
        <>
            <p className={metadata}>{label}</p>
            {title && <p className="mt-1 font-semibold wrap-anywhere">{title}</p>}
            {text && <p className={`mt-1 ${paragraph}`}>{text}</p>}
        </>
    );
}
