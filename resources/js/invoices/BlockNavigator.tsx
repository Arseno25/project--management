import { canUseDragSurface, dragSurfaceListeners, useSurfaceDragSensors } from '@/hooks/use-surface-drag';
import { useLanguage } from '@/i18n/language';
import { DndContext, DragOverlay, closestCenter, pointerWithin, useDndContext, useDroppable } from '@dnd-kit/core';
import type { DragEndEvent, KeyboardCoordinateGetter, UniqueIdentifier } from '@dnd-kit/core';
import {
    SortableContext,
    arrayMove,
    rectSortingStrategy,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EyeOff, GripVertical, Layers3, MoveDiagonal2, Square, Columns2 } from 'lucide-react';
import * as m from 'motion/react-m';
import { Resizable } from 're-resizable';
import { useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { blockLabels, maxBlockHeight, pixelsPerPoint } from './invoice';
import type { BlockId, BlockPlacement } from './invoice';
import { gridColumn, gridColumns, gridGap, gridSpan } from './canvas-grid';
import type { CanvasCell, CanvasSize, CanvasTarget } from './canvas-grid';

function blockId(id: UniqueIdentifier) {
    return String(id).split(':')[1] as BlockId;
}

function blockOrder(id: UniqueIdentifier, blocks: BlockPlacement[]) {
    return blocks.findIndex((block) => block.id === blockId(id));
}

const canvasEnd = 'canvas:end';
export const canvasRowClass =
    'relative grid min-w-0 grid-cols-1 items-start gap-y-4 [--invoice-grid-tracks:1] @min-[28rem]:grid-cols-12 @min-[28rem]:gap-x-2 @min-[28rem]:[--invoice-grid-tracks:12]';

function scope(id: UniqueIdentifier) {
    const origin = String(id).split(':')[0];
    return origin === 'palette' ? 'canvas' : origin;
}

export function InvoiceDragContext({
    blocks,
    children,
    onChange,
    onPlace,
    onCanvasDrop,
}: {
    blocks: BlockPlacement[];
    children: ReactNode;
    onChange: (blocks: BlockPlacement[]) => void;
    onPlace: (id: BlockId, before: BlockId | 'end') => void;
    onCanvasDrop: (id: BlockId, target: CanvasTarget) => void;
}) {
    const { t } = useLanguage();
    const [draggedElement, setDraggedElement] = useState<BlockId | null>(null);
    const keyboardCoordinates: KeyboardCoordinateGetter = (event, { active, context }) => {
        if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.code)) return;
        event.preventDefault();
        const offset = event.code === 'ArrowDown' || event.code === 'ArrowRight' ? 1 : -1;
        const prefix = scope(active);
        const destinations = blocks.map(({ id }) => `${prefix}:${id}`);
        if (prefix === 'canvas') destinations.push(canvasEnd);
        const available = destinations.filter((id) => context.droppableRects.has(id));
        const index = available.indexOf(String(context.over?.id ?? active));
        const destination = context.droppableRects.get(available[index < 0 ? 0 : index + offset]);
        const source = context.collisionRect;
        if (!destination || !source) return;

        return {
            x: destination.left + (destination.width - source.width) / 2,
            y: destination.top + (destination.height - source.height) / 2,
        };
    };
    const sensors = useSurfaceDragSensors(keyboardCoordinates);

    function drop({ active, over, collisions }: DragEndEvent) {
        setDraggedElement(null);
        if (!over) return;
        const gridTarget = collisions?.[0]?.data?.gridTarget as CanvasTarget | undefined;
        if (gridTarget) {
            onCanvasDrop(blockId(active.id), gridTarget);
            return;
        }
        if (String(active.id).startsWith('palette:')) {
            onPlace(blockId(active.id), over.id === canvasEnd ? 'end' : blockId(over.id));
            return;
        }
        const from = blockOrder(active.id, blocks);
        const to = over.id === canvasEnd ? blocks.length - 1 : blockOrder(over.id, blocks);
        if (from !== -1 && to !== -1 && from !== to) onChange(arrayMove(blocks, from, to));
    }

    return (
        <DndContext
            id="invoice-canvas-dnd"
            sensors={sensors}
            collisionDetection={(args) => {
                const prefix = `${scope(args.active.id)}:`;
                const targets = args.droppableContainers.filter(({ id }) => String(id).startsWith(prefix));
                if (args.pointerCoordinates) {
                    if (prefix === 'layers:') return pointerWithin({ ...args, droppableContainers: targets });
                    const hit = pointerWithin({
                        ...args,
                        droppableContainers: targets.filter(({ data }) => data.current?.gridTarget),
                    })[0];
                    if (!hit) return [];
                    const target = hit.data?.droppableContainer;
                    const position = target?.data.current?.gridTarget as CanvasTarget | undefined;
                    const rect = args.droppableRects.get(hit.id);
                    const node = target?.node.current;
                    if (!position || !rect || !node) return [];
                    const tracks = Number(getComputedStyle(node).getPropertyValue('--invoice-grid-tracks'));
                    const trackWidth = (rect.width + gridGap) / gridColumns;
                    const column =
                        tracks === gridColumns
                            ? 1 + Math.floor((args.pointerCoordinates.x - rect.left + gridGap / 2) / trackWidth)
                            : position.column;
                    return [{ ...hit, data: { ...hit.data, gridTarget: { ...position, column } } }];
                }
                return closestCenter({
                    ...args,
                    droppableContainers: targets.filter(
                        ({ data, id }) => !data.current?.gridTarget || id === canvasEnd,
                    ),
                });
            }}
            onDragStart={({ active }) => {
                if (scope(active.id) === 'canvas') setDraggedElement(blockId(active.id));
            }}
            onDragEnd={drop}
            onDragCancel={() => setDraggedElement(null)}
            accessibility={{
                screenReaderInstructions: {
                    draggable: t(
                        'Tekan Spasi untuk memilih blok, tombol panah untuk memindahkan, Spasi untuk meletakkan, dan Escape untuk batal.',
                    ),
                },
                announcements: {
                    onDragStart: ({ active }) => `Memindahkan ${t(blockLabels[blockId(active.id)])}.`,
                    onDragOver: ({ over }) =>
                        over?.data.current?.gridTarget
                            ? t('Tujuan berada di grid invoice.')
                            : over?.id === canvasEnd
                              ? t('Posisi tujuan di akhir dokumen.')
                              : over
                                ? `Posisi tujuan ${blockOrder(over.id, blocks) + 1}.`
                                : undefined,
                    onDragEnd: ({ over }) =>
                        over?.data.current?.gridTarget
                            ? t('Blok ditempatkan di grid invoice.')
                            : over?.id === canvasEnd
                              ? t('Elemen diletakkan di akhir dokumen.')
                              : over
                                ? `Blok diletakkan di posisi ${blockOrder(over.id, blocks) + 1}.`
                                : t('Blok kembali ke posisinya.'),
                    onDragCancel: () => t('Pemindahan dibatalkan.'),
                },
            }}
        >
            {children}
            <DragOverlay dropAnimation={null}>
                {draggedElement && (
                    <Badge variant="secondary" className="max-w-40 border bg-card p-2 text-card-foreground shadow-md">
                        {t(blockLabels[draggedElement])}
                    </Badge>
                )}
            </DragOverlay>
        </DndContext>
    );
}

export function CanvasDropArea({ row = 'end', height }: { row?: BlockId | 'end'; height: number }) {
    const { t } = useLanguage();
    const { active, collisions } = useDndContext();
    const id = row === 'end' ? canvasEnd : `canvas:before:${row}`;
    const { setNodeRef } = useDroppable({
        id,
        data: { gridTarget: { row, column: 1, startsRow: true } satisfies CanvasTarget },
    });
    const target =
        collisions?.[0]?.id === id ? (collisions[0].data?.gridTarget as CanvasTarget | undefined) : undefined;
    const visible = active && scope(active.id) === 'canvas';
    return (
        <div
            ref={setNodeRef}
            aria-hidden="true"
            data-canvas-gap={row}
            style={{ height }}
            className={`${canvasRowClass} content-center ${row === 'end' && visible ? 'rounded-md border border-dashed border-primary/30 text-center text-xs text-muted-foreground' : ''}`}
        >
            {row === 'end' && visible && <span className="col-span-full py-2">{t('Letakkan di akhir invoice')}</span>}
            {target && <CanvasDropMarker column={target.column} span={active?.data.current?.span ?? 1} />}
        </div>
    );
}

export function CanvasGridRow({ row, children }: { row: CanvasCell[]; children: ReactNode }) {
    const { active, collisions } = useDndContext();
    const id = `canvas:row:${row[0].block.id}`;
    const { setNodeRef } = useDroppable({
        id,
        data: { gridTarget: { row: row[0].block.id, column: 1, startsRow: false } satisfies CanvasTarget },
    });
    const target =
        collisions?.[0]?.id === id ? (collisions[0].data?.gridTarget as CanvasTarget | undefined) : undefined;

    return (
        <div ref={setNodeRef} className={canvasRowClass} data-canvas-row={row[0].block.id}>
            {children}
            {target && <CanvasDropMarker column={target.column} span={active?.data.current?.span ?? 1} />}
        </div>
    );
}

function CanvasDropMarker({ column, span = 1 }: { column: number; span?: number }) {
    return (
        <div
            aria-hidden="true"
            data-grid-drop-preview
            className="pointer-events-none absolute inset-0 z-10 col-span-full rounded border border-dashed border-primary bg-primary/12 @min-[28rem]:[grid-column:var(--invoice-area)]"
            style={{ '--invoice-area': `${gridColumn(column, span)} / span ${span}` } as CSSProperties}
        />
    );
}

export function BlockNavigator({
    blocks,
    selected,
    onSelect,
}: {
    blocks: BlockPlacement[];
    selected: BlockId;
    onSelect: (id: BlockId) => void;
}) {
    const { t } = useLanguage();
    return (
        <section aria-label={t('Lapisan invoice')} className="grid content-start gap-3">
            <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold">
                    <Layers3 className="size-4 text-primary" /> {t('Lapisan')}
                </div>
                <Badge variant="secondary">{blocks.length} blok</Badge>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">
                {t('Seret lapisan untuk mengubah urutannya, atau klik untuk mengatur blok.')}
            </p>
            <SortableContext items={blocks.map(({ id }) => `layers:${id}`)} strategy={verticalListSortingStrategy}>
                <ol className="grid gap-1.5">
                    {blocks.map((block) => (
                        <Layer
                            key={block.id}
                            block={block}
                            selected={block.id === selected}
                            onSelect={() => onSelect(block.id)}
                        />
                    ))}
                </ol>
            </SortableContext>
        </section>
    );
}

function Layer({ block, selected, onSelect }: { block: BlockPlacement; selected: boolean; onSelect: () => void }) {
    const { t } = useLanguage();
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver } =
        useSortable({ id: `layers:${block.id}` });
    const Icon = block.hidden ? EyeOff : block.width === 'full' ? Square : Columns2;

    return (
        <li
            ref={setNodeRef}
            {...dragSurfaceListeners(listeners)}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={`flex min-w-0 cursor-grab items-center gap-0.5 rounded-md border bg-card motion-reduce:transition-none! ${selected || isOver ? 'border-primary/65 bg-accent' : ''} ${isDragging ? 'relative z-20 shadow-lg' : ''}`}
        >
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                ref={setActivatorNodeRef}
                {...attributes}
                onKeyDown={(event) => listeners?.onKeyDown?.(event)}
                data-drag-surface
                aria-label={t('Seret {0}', t(blockLabels[block.id]))}
                className="shrink-0 cursor-grab text-muted-foreground select-none active:cursor-grabbing"
            >
                <GripVertical />
            </Button>
            <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onSelect}
                data-drag-surface
                aria-pressed={selected}
                className="min-w-0 flex-1 cursor-grab active:cursor-grabbing justify-start gap-2 overflow-hidden px-1 text-left text-xs"
            >
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{t(blockLabels[block.id])}</span>
            </Button>
        </li>
    );
}

export function CanvasSortContext({ ids, children }: { ids: BlockId[]; children: ReactNode }) {
    return (
        <SortableContext items={ids.map((id) => `canvas:${id}`)} strategy={rectSortingStrategy}>
            {children}
        </SortableContext>
    );
}

export function CanvasBlock({
    cell,
    selected,
    onSelect,
    onResize,
    children,
}: {
    cell: CanvasCell;
    selected: boolean;
    onSelect: (id: BlockId) => void;
    onResize: (id: BlockId, size: CanvasSize) => void;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const { block, column, span } = cell;
    const { id, grid, width_percent, min_height } = block;
    const [leftResize, setLeftResize] = useState(false);
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging, isOver } = useSortable({
        id: `canvas:${id}`,
        data: { span: gridSpan(grid ? span : (span * (width_percent ?? 100)) / 100) },
    });

    return (
        <m.div
            ref={setNodeRef}
            layout="position"
            layoutId={id}
            data-canvas-block={id}
            data-grid-column={column}
            data-grid-span={span}
            data-selected={selected}
            {...dragSurfaceListeners(listeners)}
            onClick={(event) => {
                if (
                    event.target instanceof Element &&
                    event.target.closest('[data-invoice-block]') &&
                    canUseDragSurface(event)
                ) {
                    onSelect(id);
                }
            }}
            style={
                {
                    '--invoice-area': `${column} / span ${span}`,
                } as CSSProperties
            }
            className={`relative min-w-0 scroll-m-6 motion-reduce:transform-none! motion-reduce:transition-none! @min-[28rem]:[grid-column:var(--invoice-area)] ${isDragging ? 'z-20 opacity-85' : ''}`}
        >
            <Resizable
                size={{
                    width: `${grid ? 100 : (width_percent ?? 100)}%`,
                    height: min_height ? min_height * pixelsPerPoint : 'auto',
                }}
                minWidth={`${100 / span}%`}
                maxWidth={`${leftResize ? (100 * (column + span - 1)) / span : (100 * (gridColumns - column + 1)) / span}%`}
                maxHeight={maxBlockHeight * pixelsPerPoint}
                handleWrapperClass="drag-ignore"
                enable={selected && !isDragging ? { bottomRight: true, bottomLeft: true, bottom: true } : false}
                handleStyles={{
                    bottomRight: { width: 28, height: 28, right: -12, bottom: -12, cursor: 'nwse-resize', zIndex: 11 },
                    bottomLeft: { width: 28, height: 28, left: -12, bottom: -12, cursor: 'nesw-resize', zIndex: 11 },
                    bottom: {
                        width: 28,
                        height: 28,
                        left: 'calc(50% - 14px)',
                        bottom: -12,
                        cursor: 'ns-resize',
                        zIndex: 11,
                    },
                }}
                handleClasses={{
                    bottomRight: 'hidden touch-none place-items-center @min-[28rem]:grid',
                    bottomLeft: 'hidden touch-none place-items-center @min-[28rem]:grid',
                    bottom: 'grid touch-none place-items-center @min-[28rem]:hidden',
                }}
                handleComponent={{
                    bottomRight: (
                        <span
                            aria-hidden="true"
                            data-block-resize={id}
                            className="grid size-6 place-items-center rounded-md border border-primary bg-card text-primary shadow-sm"
                        >
                            <MoveDiagonal2 className="size-3.5" />
                        </span>
                    ),
                    bottomLeft: (
                        <span
                            aria-hidden="true"
                            data-block-resize-left={id}
                            className="grid size-6 place-items-center rounded-md border border-primary bg-card text-primary shadow-sm"
                        >
                            <MoveDiagonal2 className="size-3.5 rotate-90" />
                        </span>
                    ),
                    bottom: (
                        <span
                            aria-hidden="true"
                            data-block-resize-height={id}
                            className="grid size-6 place-items-center rounded-md border border-primary bg-card text-primary shadow-sm"
                        >
                            <GripVertical className="size-3.5" />
                        </span>
                    ),
                }}
                onResizeStart={(_event, direction) => setLeftResize(direction === 'bottomLeft')}
                onResize={(_event, direction, element, delta) => {
                    if (direction === 'bottomLeft') element.style.translate = `${-delta.width}px 0`;
                }}
                onResizeStop={(event, direction, element, delta) => {
                    element.style.translate = '';
                    setLeftResize(false);
                    const row = element.parentElement?.parentElement;
                    if (!row || event.type === 'touchcancel' || (!delta.width && !delta.height)) return;
                    const tracks = Number(getComputedStyle(row).getPropertyValue('--invoice-grid-tracks'));
                    const trackSize = (row.clientWidth + gridGap) / gridColumns;
                    const nextSpan =
                        delta.width && tracks === gridColumns
                            ? gridSpan((element.offsetWidth + gridGap) / trackSize)
                            : undefined;
                    onResize(id, {
                        column:
                            nextSpan !== undefined && direction === 'bottomLeft' ? column + span - nextSpan : undefined,
                        span: nextSpan,
                        minHeight: delta.height
                            ? Math.min(maxBlockHeight, Math.round(element.offsetHeight / pixelsPerPoint))
                            : min_height,
                    });
                }}
                className={`group min-h-min rounded-sm border border-transparent [&>[data-invoice-block]]:h-full [&>[data-invoice-block]]:cursor-grab [&>[data-invoice-block]]:active:cursor-grabbing ${selected || isOver ? 'border-primary/70 ring-2 ring-ring/15' : 'hover:border-border'} ${isDragging ? 'bg-card shadow-lg' : ''}`}
            >
                <div
                    className={`pointer-events-none absolute inset-x-0 -top-3 z-10 flex justify-end gap-1 px-1 ${selected ? 'opacity-100 [&>button]:pointer-events-auto' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 group-hover:[&>button]:pointer-events-auto group-focus-within:[&>button]:pointer-events-auto'}`}
                >
                    <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        aria-pressed={selected}
                        onClick={() => onSelect(id)}
                        className="min-w-0 max-w-full border bg-card shadow-sm"
                        aria-label={t('Atur {0} di kanvas', t(blockLabels[id]))}
                    >
                        <span className="truncate">{t(blockLabels[id])}</span>
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        ref={setActivatorNodeRef}
                        {...attributes}
                        onKeyDown={(event) => listeners?.onKeyDown?.(event)}
                        data-drag-surface
                        aria-label={t('Pindahkan {0} di kanvas', t(blockLabels[id]))}
                        className="shrink-0 cursor-grab select-none active:cursor-grabbing"
                    >
                        <GripVertical />
                    </Button>
                </div>
                {children}
            </Resizable>
        </m.div>
    );
}
