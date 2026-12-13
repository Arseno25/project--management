import type { CSSProperties } from 'react';
import type { InvoiceLayout, PaperDesign } from './invoice.ts';

export type PaperSurface = Exclude<PaperDesign, { kind: 'template' }>;
export type CanvasBackdrop = 'dots' | 'grid' | 'plain';
type Template = {
    label: string;
    color: string;
    stripe: number;
    heading?: 'serif';
    table: 'accent' | 'muted' | 'plain';
    total: 'accent' | 'line';
    surface?: PaperSurface;
};

export const invoiceTemplates: Record<InvoiceLayout, Template> = {
    modern: { label: 'Modern', color: '#3f4bd6', stripe: 7, table: 'accent', total: 'accent' },
    classic: { label: 'Klasik', color: '#284c3b', stripe: 4, heading: 'serif', table: 'muted', total: 'accent' },
    minimal: { label: 'Minimal', color: '#2e4059', stripe: 2, table: 'plain', total: 'line' },
    editorial: {
        label: 'Editorial',
        color: '#70443a',
        stripe: 12,
        heading: 'serif',
        table: 'plain',
        total: 'line',
        surface: { kind: 'solid', color: '#fde3cc' },
    },
    midnight: {
        label: 'Biru Malam',
        color: '#172d5c',
        stripe: 20,
        table: 'accent',
        total: 'accent',
        surface: { kind: 'solid', color: '#d4e2fa' },
    },
    horizon: {
        label: 'Horizon',
        color: '#6350a0',
        stripe: 7,
        table: 'accent',
        total: 'accent',
        surface: { kind: 'gradient', start: '#c6cafa', end: '#f1cbb7', direction: 'diagonal' },
    },
    ledger: {
        label: 'Buku Besar',
        color: '#215e55',
        stripe: 3,
        table: 'muted',
        total: 'line',
        surface: { kind: 'pattern', pattern: 'grid', color: '#689a8a' },
    },
    atelier: {
        label: 'Atelier',
        color: '#8d385c',
        stripe: 9,
        heading: 'serif',
        table: 'accent',
        total: 'accent',
        surface: { kind: 'pattern', pattern: 'dots', color: '#ab7b91' },
    },
};

export const paperModes = {
    template: { kind: 'template' },
    plain: { kind: 'plain' },
    solid: { kind: 'solid', color: '#dddff5' },
    gradient: { kind: 'gradient', start: '#bdc7fa', end: '#f5c1ae', direction: 'diagonal' },
    pattern: { kind: 'pattern', pattern: 'dots', color: '#6675a8' },
    image: { kind: 'image', fit: 'cover', overlay: 84 },
} satisfies Record<PaperDesign['kind'], PaperDesign>;

export const patternStep = 24;
export const gradientAngles = { horizontal: 90, vertical: 180, diagonal: 135 };

export function resolvePaper(layout: InvoiceLayout, paper?: PaperDesign): PaperSurface {
    if (paper && paper.kind !== 'template') return paper;
    return invoiceTemplates[layout].surface ?? paperModes.plain;
}

export function tintHex(color: string, amount: number) {
    const rgb = Number.parseInt(color.slice(1), 16);
    const channels = [16, 8, 0].map((shift) => {
        const component = (rgb >> shift) & 255;
        return Math.round(255 + (component - 255) * amount)
            .toString(16)
            .padStart(2, '0');
    });
    return `#${channels.join('')}`;
}

export function paperBackgroundStyle(
    surface: PaperSurface,
    image: string | null = null,
    preview = false,
): CSSProperties {
    const step = preview ? 6 : patternStep;
    switch (surface.kind) {
        case 'plain':
            return {};
        case 'solid':
            return { backgroundColor: tintHex(surface.color, 0.28) };
        case 'gradient':
            return {
                backgroundImage: `linear-gradient(${gradientAngles[surface.direction]}deg, ${tintHex(surface.start, 0.46)}, ${tintHex(surface.end, 0.46)})`,
            };
        case 'image': {
            if (!image) return {};
            const white = `rgb(255 255 255 / ${surface.overlay}%)`;
            return {
                backgroundImage: `linear-gradient(${white}, ${white}), url(${JSON.stringify(image)})`,
                backgroundSize: `auto, ${surface.fit}`,
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat',
            };
        }
        case 'pattern': {
            const color = tintHex(surface.color, 0.24);
            const backgroundImage = {
                grid: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
                dots: `radial-gradient(circle, ${color} 1px, transparent 1.25px)`,
                lines: `repeating-linear-gradient(135deg, ${color} 0 1px, transparent 1px ${step}px)`,
            };
            return {
                backgroundColor: tintHex(surface.color, 0.04),
                backgroundImage: backgroundImage[surface.pattern],
                backgroundSize: surface.pattern === 'lines' ? undefined : `${step}px ${step}px`,
            };
        }
    }
}
