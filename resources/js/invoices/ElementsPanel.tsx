import { dragSurfaceListeners } from '@/hooks/use-surface-drag';
import { useLanguage } from '@/i18n/language';
import { useDraggable } from '@dnd-kit/core';
import { gridSpan } from './canvas-grid';
import {
    Banknote,
    Building2,
    CalendarClock,
    CalendarDays,
    FileText,
    FolderOpen,
    GripVertical,
    Image,
    NotebookPen,
    Plus,
    ReceiptText,
    Signature,
    Stamp,
    Type,
    UserRound,
    Check,
} from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/search-field';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BlockNavigator } from './BlockNavigator';
import { blockLabels } from './invoice';
import type { BlockId, BlockPlacement } from './invoice';

const groups = [
    {
        label: 'Identitas',
        elements: [
            { id: 'title', icon: Type },
            { id: 'logo', icon: Image },
            { id: 'sender', icon: Building2 },
            { id: 'client', icon: UserRound },
            { id: 'project', icon: FolderOpen },
        ],
    },
    {
        label: 'Tagihan',
        elements: [
            { id: 'items', icon: ReceiptText },
            { id: 'total', icon: Banknote },
            { id: 'issued_on', icon: CalendarDays },
            { id: 'due_on', icon: CalendarClock },
            { id: 'payments', icon: FileText },
        ],
    },
    {
        label: 'Pelengkap',
        elements: [
            { id: 'notes', icon: NotebookPen },
            { id: 'signature', icon: Signature },
            { id: 'stamp', icon: Stamp },
        ],
    },
] as const;

export function ElementsPanel({
    blocks,
    selected,
    visible,
    onSelect,
    onPlace,
}: {
    blocks: BlockPlacement[];
    selected: BlockId;
    visible: ReadonlySet<BlockId>;
    onSelect: (id: BlockId) => void;
    onPlace: (id: BlockId) => void;
}) {
    const { t } = useLanguage();
    const [query, setQuery] = useState('');
    const matches = groups
        .map(({ label, elements }) => ({
            label: t(label),
            elements: elements.filter(({ id }) =>
                `${t(label)} ${t(blockLabels[id])}`.toLowerCase().includes(query.trim().toLowerCase()),
            ),
        }))
        .filter(({ elements }) => elements.length);

    return (
        <Tabs defaultValue="elements" className="gap-4">
            <TabsList aria-label={t('Panel kiri invoice')} className="grid w-full grid-cols-2">
                <TabsTrigger value="elements">{t('Elemen')}</TabsTrigger>
                <TabsTrigger value="layers">{t('Lapisan')}</TabsTrigger>
            </TabsList>
            <TabsContent value="elements" className="grid content-start gap-4">
                <SearchField
                    aria-label={t('Cari elemen')}
                    placeholder={t('Cari elemen…')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                <p className="text-xs leading-5 text-muted-foreground">
                    {t('Pilih + untuk menambah elemen atau ✓ untuk mengaturnya.')}
                    <span className="hidden lg:inline"> {t('Seret ubin elemen untuk menempatkannya di kanvas.')}</span>
                </p>
                {matches.length ? (
                    matches.map(({ label, elements }) => (
                        <section key={label} className="grid gap-2">
                            <h2 className="text-xs font-semibold text-sidebar-foreground">{label}</h2>
                            <div className="grid grid-cols-2 gap-2">
                                {elements.map(({ id, icon }) => {
                                    const block = blocks.find((item) => item.id === id);
                                    const span = gridSpan(block?.grid?.span ?? (block?.width === 'full' ? 12 : 6));
                                    return (
                                        <ElementTile
                                            key={id}
                                            id={id}
                                            icon={icon}
                                            span={span}
                                            placed={visible.has(id)}
                                            onClick={() => (visible.has(id) ? onSelect(id) : onPlace(id))}
                                        />
                                    );
                                })}
                            </div>
                        </section>
                    ))
                ) : (
                    <p role="status" className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                        {t('Elemen tidak ditemukan.')}
                    </p>
                )}
            </TabsContent>
            <TabsContent value="layers">
                <BlockNavigator blocks={blocks} selected={selected} onSelect={onSelect} />
            </TabsContent>
        </Tabs>
    );
}

function ElementTile({
    id,
    icon: Icon,
    span,
    placed,
    onClick,
}: {
    id: BlockId;
    icon: typeof Type;
    span: number;
    placed: boolean;
    onClick: () => void;
}) {
    const { t } = useLanguage();
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
        id: `palette:${id}`,
        data: { span },
    });
    const StatusIcon = placed ? Check : Plus;
    return (
        <div
            ref={setNodeRef}
            {...dragSurfaceListeners(listeners)}
            className={`relative min-w-0 ${isDragging ? 'opacity-55' : ''}`}
        >
            <Button
                type="button"
                variant="outline"
                onClick={onClick}
                data-drag-surface
                aria-label={`${placed ? t('Atur') : t('Tambahkan')} ${t(blockLabels[id])}`}
                className="grid h-auto min-h-[4.5rem] w-full cursor-grab content-end justify-items-start gap-2 px-2.5 py-2.5 text-left text-xs whitespace-normal"
            >
                <Icon aria-hidden="true" className="size-4 text-primary" />
                <span className="leading-tight">{t(blockLabels[id])}</span>
                <StatusIcon
                    aria-hidden="true"
                    className={`absolute top-1.5 left-2.5 size-3 ${placed ? 'text-primary' : 'text-muted-foreground'}`}
                />
            </Button>
            <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                ref={setActivatorNodeRef}
                {...attributes}
                onKeyDown={(event) => listeners?.onKeyDown?.(event)}
                data-drag-surface
                aria-label={t('Seret {0} ke kanvas', String(blockLabels[id]))}
                className="absolute top-1 right-1 hidden cursor-grab text-muted-foreground select-none active:cursor-grabbing lg:inline-flex"
            >
                <GripVertical />
            </Button>
        </div>
    );
}
