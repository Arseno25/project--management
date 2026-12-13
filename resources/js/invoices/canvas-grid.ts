import { invoiceBlockHasContent } from './invoice.ts';
import type { BlockId, BlockPlacement, InvoiceAssets, InvoiceCustomization, InvoiceDetails } from './invoice.ts';

export const gridColumns = 12;
export const gridGap = 8;

export interface CanvasCell {
    block: BlockPlacement;
    column: number;
    span: number;
    startsRow?: boolean;
}

export type CanvasRows = CanvasCell[][];
export type CanvasTarget = { row: BlockId | 'end'; column: number; startsRow: boolean };
export type CanvasSize = { column?: number; span?: number; minHeight?: number };

export function gridSpan(width: number) {
    return Math.max(1, Math.min(gridColumns, Math.round(width)));
}

export function gridColumn(column: number, span: number) {
    return Math.max(1, Math.min(gridColumns - span + 1, Math.round(column)));
}

export function canvasRows(
    customization: InvoiceCustomization,
    details: InvoiceDetails,
    assets: InvoiceAssets,
    placeholders?: ReadonlySet<BlockId>,
): CanvasRows {
    const visible = ({ id, hidden }: BlockPlacement) =>
        !hidden && (placeholders?.has(id) || invoiceBlockHasContent(id, customization, details, assets));

    if (!customization.blocks.some(({ grid }) => grid)) {
        const rows: BlockPlacement[][] = [];
        for (const block of customization.blocks) {
            const row = rows.at(-1);
            if (block.width === 'half' && row?.length === 1 && row[0].width === 'half') row.push(block);
            else rows.push([block]);
        }
        return rows
            .map((row) => row.filter(visible))
            .filter((row) => row.length)
            .map((row) => {
                const span = gridColumns / row.length;
                return row.map((block, index) => ({ block, column: 1 + index * span, span, startsRow: index === 0 }));
            });
    }

    const rows: CanvasRows = [];
    let nextColumn = 1;
    for (const block of customization.blocks.filter(visible)) {
        const span = gridSpan(block.grid?.span ?? (block.width === 'half' ? 6 : 12));
        const desiredColumn = gridColumn(block.grid?.column ?? 1, span);
        if (!rows.length || block.grid?.starts_row || nextColumn + span - 1 > gridColumns) {
            rows.push([]);
            nextColumn = 1;
        }
        const column = Math.max(nextColumn, desiredColumn);
        rows.at(-1)!.push({ block, column, span, startsRow: block.grid?.starts_row });
        nextColumn = column + span;
    }
    return rows;
}

function occupiedSpan(cell: CanvasCell) {
    const { block, span } = cell;
    return gridSpan(block.grid ? span : (span * (block.width_percent ?? 100)) / 100);
}

function commitRows(blocks: BlockPlacement[], rows: CanvasRows) {
    const positioned = rows.flatMap((row) => {
        const startsRow = row.some((cell) => cell.startsRow);
        return row.map((cell, index): BlockPlacement => {
            const span = occupiedSpan(cell);
            return {
                ...cell.block,
                grid: {
                    column: gridColumn(cell.column, span),
                    span,
                    starts_row: (index === 0 && startsRow) || undefined,
                },
            };
        });
    });
    const visible = new Set(positioned.map(({ id }) => id));
    let index = 0;
    return blocks.map((block) => (visible.has(block.id) ? positioned[index++] : block));
}

export function moveOnGrid(blocks: BlockPlacement[], layout: CanvasRows, id: BlockId, target: CanvasTarget) {
    const block = blocks.find((item) => item.id === id);
    const source = layout.flat().find((cell) => cell.block.id === id);
    if (!block) return blocks;
    const rows = layout.map((row) => {
        const remaining = row.filter((cell) => cell.block.id !== id);
        if (remaining[0] && row[0].startsRow) remaining[0] = { ...remaining[0], startsRow: true };
        return remaining;
    });
    const index = target.row === 'end' ? rows.length : layout.findIndex((row) => row[0].block.id === target.row);
    if (index < 0) return blocks;

    const span = source ? occupiedSpan(source) : gridSpan(block.grid?.span ?? (block.width === 'half' ? 6 : 12));
    const column = gridColumn(target.column, span);
    const moved = { block: { ...block, hidden: false, grid: { column, span } }, column, span };
    if (target.startsRow || index === rows.length) {
        const next = rows[index]?.[0];
        if (next) rows[index][0] = { ...next, startsRow: true };
        rows.splice(index, 0, [{ ...moved, startsRow: true }]);
    } else {
        const row = rows[index];
        const before = row.findIndex((cell) => cell.column + occupiedSpan(cell) > column);
        row.splice(before < 0 ? row.length : before, 0, moved);
    }
    return commitRows(blocks, rows);
}

export function resizeOnGrid(blocks: BlockPlacement[], layout: CanvasRows, id: BlockId, changes: CanvasSize) {
    if (changes.column === undefined && changes.span === undefined) {
        return blocks.map((block) => (block.id === id ? { ...block, min_height: changes.minHeight } : block));
    }
    const sourceRow = layout.find((row) => row.some((cell) => cell.block.id === id));
    if (!sourceRow) {
        return commitRows(blocks, layout).map((block) => {
            if (block.id !== id) return block;
            const span = gridSpan(changes.span ?? block.grid?.span ?? (block.width === 'half' ? 6 : 12));
            const column = gridColumn(changes.column ?? block.grid?.column ?? 1, span);
            return { ...block, grid: { ...block.grid, column, span } };
        });
    }
    const rows = layout.map((row) =>
        row.map((cell) => {
            if (cell.block.id !== id) return cell;
            const span = gridSpan(changes.span ?? occupiedSpan(cell));
            const column = gridColumn(changes.column ?? cell.column, span);
            return {
                ...cell,
                block: { ...cell.block, min_height: changes.minHeight, grid: { column, span } },
                column,
                span,
            };
        }),
    );
    if (changes.column !== undefined) {
        return moveOnGrid(blocks, rows, id, {
            row: sourceRow[0].block.id,
            column: changes.column,
            startsRow: false,
        }).map((block) => (block.id === id ? { ...block, min_height: changes.minHeight } : block));
    }
    return commitRows(blocks, rows);
}
