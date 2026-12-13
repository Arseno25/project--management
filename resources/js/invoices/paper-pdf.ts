import { gradientAngles, patternStep, tintHex } from './paper-style.ts';
import type { PaperSurface } from './paper-style.ts';

export async function renderPaperImage(paper: PaperSurface, file: string | null, width: number, height: number) {
    if (paper.kind === 'plain' || (paper.kind === 'image' && !file)) return null;

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width * paperScale);
    canvas.height = Math.ceil(height * paperScale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Latar PDF tidak dapat dibuat.');
    context.scale(paperScale, paperScale);

    if (paper.kind === 'image' && file) {
        const image = new Image();
        image.src = file;
        await image.decode();
        const box = paperImageBox(paper.fit, width, height, image.naturalWidth, image.naturalHeight);
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, ...box);
        paintPaperOverlay(context, width, height, paper.overlay);
        return canvas.toDataURL('image/jpeg', 0.87);
    }

    paintPaper(context, paper, width, height);
    return canvas.toDataURL();
}

export const paperScale = 1.5;

export function paperImageBox(
    fit: 'cover' | 'contain',
    width: number,
    height: number,
    originalWidth: number,
    originalHeight: number,
): [number, number, number, number] {
    const ratio = (fit === 'cover' ? Math.max : Math.min)(width / originalWidth, height / originalHeight);
    const imageWidth = originalWidth * ratio;
    const imageHeight = originalHeight * ratio;
    return [(width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight];
}

export function paintPaperOverlay(
    context: Pick<CanvasRenderingContext2D, 'globalAlpha' | 'fillStyle' | 'fillRect'>,
    width: number,
    height: number,
    opacity: number,
) {
    context.fillStyle = '#ffffff';
    context.globalAlpha = opacity / 100;
    context.fillRect(0, 0, width, height);
}

type PaperContext = Pick<
    CanvasRenderingContext2D,
    | 'fillRect'
    | 'fillStyle'
    | 'createLinearGradient'
    | 'beginPath'
    | 'arc'
    | 'moveTo'
    | 'lineTo'
    | 'fill'
    | 'stroke'
    | 'strokeStyle'
    | 'lineWidth'
>;

export function paintPaper(context: PaperContext, paper: PaperSurface, width: number, height: number) {
    context.fillStyle = '#ffffff';
    if (paper.kind === 'solid') {
        context.fillStyle = tintHex(paper.color, 0.28);
    } else if (paper.kind === 'gradient') {
        const angle = (gradientAngles[paper.direction] * Math.PI) / 180;
        const x = Math.sin(angle);
        const y = -Math.cos(angle);
        const extent = (Math.abs(x * width) + Math.abs(y * height)) / 2;
        const gradient = context.createLinearGradient(
            width / 2 - extent * x,
            height / 2 - extent * y,
            width / 2 + extent * x,
            height / 2 + extent * y,
        );
        gradient.addColorStop(0, tintHex(paper.start, 0.46));
        gradient.addColorStop(1, tintHex(paper.end, 0.46));
        context.fillStyle = gradient;
    } else if (paper.kind === 'pattern') {
        context.fillStyle = tintHex(paper.color, 0.04);
    }
    context.fillRect(0, 0, width, height);

    if (paper.kind === 'pattern') {
        const step = patternStep * 0.75;
        const stroke = 0.75;
        context.fillStyle = tintHex(paper.color, 0.24);
        if (paper.pattern === 'dots') {
            context.beginPath();
            for (let x = step / 2; x < width; x += step) {
                for (let y = step / 2; y < height; y += step) {
                    context.moveTo(x + stroke, y);
                    context.arc(x, y, stroke, 0, Math.PI * 2);
                }
            }
            context.fill();
        } else if (paper.pattern === 'grid') {
            for (let x = 0; x < width; x += step) context.fillRect(x, 0, stroke, height);
            for (let y = 0; y < height; y += step) context.fillRect(0, y, width, stroke);
        } else {
            context.strokeStyle = context.fillStyle;
            context.lineWidth = stroke;
            context.beginPath();
            for (let x = 0; x < width + height; x += step * Math.SQRT2) {
                context.moveTo(x, 0);
                context.lineTo(x - height, height);
            }
            context.stroke();
        }
    }
}
