import type { Content, Margins, TDocumentDefinitions } from 'pdfmake/interfaces';

import { formatRupiah } from '../subscriptions/subscription.ts';
import { canvasRows, gridColumns, gridGap } from './canvas-grid.ts';
import type { PaperSurface } from './paper-style.ts';
import { invoiceTemplates, resolvePaper, tintHex } from './paper-style.ts';
import {
    defaultCustomization,
    defaultTable,
    defaultTypography,
    densitySpacing,
    invoiceAdjustments,
    invoiceDate,
    invoiceFonts,
    invoiceFontSize,
    invoiceLines,
    invoiceReferences,
    invoiceTotals,
    paymentLines,
} from './invoice.ts';
import type { BlockPlacement, InvoiceDocument } from './invoice.ts';

const textSpacing: Margins = [0, 4, 0, 0];

function pdfTypography(invoice: InvoiceDocument) {
    const typography = invoice.customization?.typography ?? defaultTypography;
    const bodySize = invoiceFontSize(typography, 'body_size') ?? 10.5;
    const scale = bodySize / 10.5;
    const ansi = /^[\t\n\r -~\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022]*$/;
    const copy = [
        invoice.title,
        invoice.sender_name,
        invoice.sender_details,
        invoice.client_details,
        invoice.notes,
        ...invoiceReferences(invoice),
        invoice.project.project_name,
        invoice.project.client_name,
        invoice.project.domain,
        invoice.project.hosting,
        invoice.customization?.table?.description,
        invoice.customization?.table?.amount,
        ...(invoice.customization?.payments ?? []).flatMap((payment) => Object.values(payment)),
        ...(invoice.project.extra_charges ?? []).map(({ label }) => label),
        ...(invoice.customization?.billing?.extras ?? []).map(({ label }) => label),
    ];
    const customFont = invoiceFonts[typography.font].pdf;
    const font = customFont && copy.every((text) => !text || ansi.test(text)) ? customFont : 'Roboto';
    const titleFont =
        !customFont && invoiceTemplates[invoice.layout].heading === 'serif' && ansi.test(invoice.title)
            ? 'Times'
            : font;

    return {
        bodySize,
        font,
        titleFont,
        scale,
        titleSize: invoiceFontSize(typography, 'title_size'),
        label: { fontSize: 8.5 * scale, bold: true, color: '#4F5970', characterSpacing: 0.35 },
    };
}

export async function invoiceDefinition(
    invoice: InvoiceDocument,
    number: string,
    renderPaperImage: (
        paper: PaperSurface,
        file: string | null,
        width: number,
        height: number,
    ) => Promise<string | null>,
    draft = false,
) {
    const settings = invoice.customization ?? defaultCustomization;
    const { padding, gap } = densitySpacing[settings.density];
    const rows = canvasRows(settings, invoice, invoice);
    const typography = pdfTypography(invoice);
    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const paper = await renderPaperImage(
        resolvePaper(invoice.layout, settings.paper),
        invoice.background_image,
        pageWidth,
        pageHeight,
    );
    const columnGap = settings.blocks.some(({ grid }) => grid) ? gridGap : 18;
    const track = (pageWidth - 2 * padding + columnGap) / gridColumns;

    const document: TDocumentDefinitions = {
        pageSize: 'A4',
        pageMargins: [padding, padding + 13, padding, 38],
        defaultStyle: { font: typography.font, fontSize: typography.bodySize, lineHeight: 1.13, color: '#20283B' },
        info: { title: `${invoice.title} ${number}`, author: invoice.sender_name },
        watermark: draft ? { text: 'DRAF', color: '#64739A', opacity: 0.14, bold: true } : undefined,
        background: [
            ...(paper
                ? [{ image: 'invoicePaper', width: pageWidth, height: pageHeight, absolutePosition: { x: 0, y: 0 } }]
                : []),
            {
                canvas: [
                    {
                        type: 'rect',
                        x: 0,
                        y: 0,
                        w: pageWidth,
                        h: invoiceTemplates[invoice.layout].stripe,
                        color: invoice.accent,
                    },
                ],
                absolutePosition: { x: 0, y: 0 },
            },
        ],
        images: paper ? { invoicePaper: paper } : undefined,
        footer: (page, pages) => ({
            text: `${number}   •   ${page} / ${pages}`,
            ...typography.label,
            margin: [padding, 10, padding, 0],
            alignment: 'right',
        }),
        content: rows.map((row, index) => {
            let cursor = 0;
            const columns = row.flatMap(({ block, column, span }) => {
                const start = (column - 1) * track;
                const columnWidth = span * track - columnGap;
                const widthPercent = block.grid ? undefined : block.width_percent;
                const blockWidth = columnWidth * ((widthPercent ?? 100) / 100);
                const content = blockSurface(
                    invoice.accent,
                    block,
                    pdfBlock(invoice, number, block, span <= 6, typography, blockWidth),
                );
                const space = start - cursor;
                cursor = start + columnWidth;
                return [
                    ...(space > 0 ? [{ width: space, text: '' }] : []),
                    {
                        width: columnWidth,
                        stack: [widthPercent ? { columns: [{ width: blockWidth, stack: [content] }] } : content],
                    },
                ];
            });
            return { columns, columnGap: 0, margin: [0, index === 0 ? 0 : gap, 0, 0] };
        }),
    };

    return document;
}

function pdfBlock(
    invoice: InvoiceDocument,
    number: string,
    { id, align, width_percent, min_height, surface }: BlockPlacement,
    halfWidth: boolean,
    { label, scale, titleFont, titleSize }: ReturnType<typeof pdfTypography>,
    blockWidth: number,
): Content {
    const { project } = invoice;
    const template = invoiceTemplates[invoice.layout];
    const linedTotal = template.total === 'line';
    const highlight = tintHex(invoice.accent, 0.12);
    const textBlock = (caption: string, title?: string, text?: string | null): Content => ({
        alignment: align,
        stack: [
            { text: caption.toUpperCase(), ...label },
            ...(title ? [{ text: title, bold: true, margin: textSpacing }] : []),
            ...(text ? [{ text, color: '#4F5970', margin: textSpacing }] : []),
        ],
    });

    switch (id) {
        case 'title': {
            return {
                alignment: align,
                unbreakable: true,
                stack: [
                    {
                        text: invoice.title,
                        font: titleFont,
                        fontSize: titleSize ?? (halfWidth ? 27 : 34),
                        bold: titleFont !== 'Times',
                    },
                    { text: number, margin: [0, 6, 0, 0], ...label },
                    ...invoiceReferences(invoice).map((reference): Content => ({
                        text: reference,
                        margin: textSpacing,
                        color: '#4F5970',
                    })),
                ],
            };
        }
        case 'logo':
        case 'signature':
        case 'stamp': {
            const padding = surface && surface !== 'plain' ? 8 : 0;
            const width = Math.min(
                blockWidth - padding,
                width_percent || min_height ? blockWidth : id === 'logo' ? 112 : 100,
            );
            return {
                image: invoice[id] ?? '',
                fit: [width, min_height ?? (id === 'logo' ? 62 : 56)],
                alignment: align,
            };
        }
        case 'sender':
            return textBlock('Diterbitkan oleh', invoice.sender_name, invoice.sender_details);
        case 'client':
            return textBlock('Ditagihkan kepada', project.client_name, invoice.client_details);
        case 'issued_on':
            return textBlock('Tanggal terbit', invoiceDate(invoice.issued_on));
        case 'due_on':
            return textBlock('Jatuh tempo', invoiceDate(invoice.due_on ?? ''));
        case 'project':
            return textBlock(
                'Proyek',
                project.project_name,
                [project.domain, project.hosting].filter(Boolean).join(' · '),
            );
        case 'notes':
            return textBlock('Catatan', undefined, invoice.notes);
        case 'payments':
            return {
                alignment: align,
                stack: (invoice.customization?.payments ?? []).map((payment, index): Content => ({
                    unbreakable: true,
                    margin: [0, index === 0 ? 0 : 6, 0, 0],
                    stack: [
                        ...(index === 0 ? [{ text: 'METODE PEMBAYARAN', ...label }] : []),
                        { text: payment.method, bold: true, margin: index === 0 ? textSpacing : undefined },
                        { text: paymentLines(payment).join('\n'), color: '#4F5970' },
                    ],
                })),
            };
        case 'items': {
            const table = invoice.customization?.table ?? defaultTable;
            const lines = invoiceLines(project, invoice.customization?.billing);
            if (blockWidth < 144) {
                return {
                    alignment: align,
                    fontSize: 9 * scale,
                    stack: lines.map(({ label, quantity, unit_price, amount }) => ({
                        unbreakable: true,
                        margin: [0, 0, 0, 6],
                        stack: [
                            { text: label || 'Item tambahan' },
                            ...(table.quantity || table.unit_price || quantity > 1
                                ? [{ text: `${quantity} × ${formatRupiah(unit_price)}`, color: '#4F5970' }]
                                : []),
                            { text: formatRupiah(amount), bold: true },
                        ],
                    })),
                };
            }
            return {
                layout: {
                    hLineWidth: () => (table.style === 'lined' ? 0.6 : 0),
                    vLineWidth: () => 0,
                    hLineColor: () => '#E2E6ED',
                    fillColor: (row) => {
                        if (table.style === 'plain') return null;
                        if (row === 0 && template.table !== 'plain')
                            return template.table === 'accent' ? highlight : '#F2F4F6';
                        return table.style === 'striped' && row % 2 === 0 ? '#F4F5FA' : null;
                    },
                    paddingTop: () => 6,
                    paddingBottom: () => 6,
                    paddingLeft: () => 6,
                    paddingRight: () => 6,
                },
                table: {
                    headerRows: 1,
                    keepWithHeaderRows: 1,
                    dontBreakRows: true,
                    widths: [
                        '*',
                        ...(table.quantity ? [halfWidth ? 22 : 32] : []),
                        ...(table.unit_price ? [halfWidth ? '24%' : '23%'] : []),
                        halfWidth ? '30%' : '28%',
                    ],
                    body: [
                        [
                            {
                                text: (table.description || defaultTable.description).toUpperCase(),
                                ...label,
                                alignment: align,
                            },
                            ...(table.quantity ? [{ text: 'JML.', ...label, alignment: 'right' as const }] : []),
                            ...(table.unit_price ? [{ text: 'HARGA', ...label, alignment: 'right' as const }] : []),
                            { text: (table.amount || defaultTable.amount).toUpperCase(), ...label, alignment: 'right' },
                        ],
                        ...lines.map(({ label, quantity, unit_price, amount }) => [
                            {
                                stack: [
                                    { text: label || 'Item tambahan' },
                                    ...(!table.quantity && !table.unit_price && quantity > 1
                                        ? [
                                              {
                                                  text: `${quantity} × ${formatRupiah(unit_price)}`,
                                                  fontSize: 8.5 * scale,
                                                  color: '#4F5970',
                                              },
                                          ]
                                        : []),
                                ],
                                alignment: align,
                            },
                            ...(table.quantity ? [{ text: String(quantity), alignment: 'right' as const }] : []),
                            ...(table.unit_price
                                ? [{ text: formatRupiah(unit_price), alignment: 'right' as const }]
                                : []),
                            { text: formatRupiah(amount), alignment: 'right' as const },
                        ]),
                    ],
                },
            };
        }
        case 'total':
            return {
                unbreakable: true,
                layout: {
                    hLineWidth: (index) => (linedTotal && index === 0 ? 1 : 0),
                    hLineColor: () => invoice.accent,
                    vLineWidth: () => 0,
                    fillColor: () => (linedTotal ? null : highlight),
                    paddingTop: () => 7,
                    paddingBottom: () => 7,
                    paddingLeft: () => Math.min(9, blockWidth * 0.05),
                    paddingRight: () => Math.min(9, blockWidth * 0.05),
                },
                table: {
                    widths: ['*'],
                    body: [
                        [
                            {
                                alignment: align,
                                stack: [
                                    ...invoiceAdjustments(project, invoice.customization?.billing).map(
                                        ({ label, amount }) => ({
                                            text: `${label}  ${formatRupiah(amount)}`,
                                            color: '#4F5970',
                                            fontSize: 9 * scale,
                                            margin: [0, 0, 0, 3] as Margins,
                                        }),
                                    ),
                                    { text: 'TOTAL TAGIHAN', ...label },
                                    {
                                        text: formatRupiah(
                                            invoiceTotals(project, invoice.customization?.billing).total,
                                        ),
                                        fontSize: 17 * scale,
                                        bold: true,
                                        margin: [0, 4, 0, 0],
                                    },
                                ],
                            },
                        ],
                    ],
                },
            };
    }
}

function blockSurface(accent: string, block: BlockPlacement, content: Content): Content {
    const hasSurface = Boolean(block.surface && block.surface !== 'plain');
    if (!hasSurface && !block.min_height) return content;

    return {
        layout: {
            hLineWidth: (index) => (block.surface === 'rule' && index === 0 ? 1.2 : 0),
            hLineColor: () => accent,
            vLineWidth: () => 0,
            fillColor: () => (block.surface === 'tint' ? tintHex(accent, 0.1) : null),
            paddingLeft: () => (hasSurface ? 4 : 0),
            paddingRight: () => (hasSurface ? 4 : 0),
            paddingTop: () => (hasSurface ? 6 : 0),
            paddingBottom: () => (hasSurface ? 6 : 0),
        },
        table: { widths: ['*'], heights: block.min_height, body: [[content]] },
    };
}
