import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createRequire } from 'node:module';
import { stdin, stdout } from 'node:process';
import { text } from 'node:stream/consumers';
import pdfMake from 'pdfmake';

import { invoiceNumber } from './invoice.ts';
import type { Invoice } from './invoice.ts';
import { invoiceDefinition } from './pdf-definition.ts';
import { paintPaper, paintPaperOverlay, paperImageBox, paperScale } from './paper-pdf.ts';
import type { PaperSurface } from './paper-style.ts';

const require = createRequire(import.meta.url);
const roboto = (file: string): string => require.resolve(`pdfmake/build/fonts/Roboto/Roboto-${file}.ttf`);
const robotoFonts = {
    normal: roboto('Regular'),
    bold: roboto('Medium'),
    italics: roboto('Italic'),
    bolditalics: roboto('MediumItalic'),
};

const fonts = {
    Roboto: robotoFonts,
    Times: { normal: 'Times-Roman', bold: 'Times-Bold', italics: 'Times-Italic', bolditalics: 'Times-BoldItalic' },
    Courier: {
        normal: 'Courier',
        bold: 'Courier-Bold',
        italics: 'Courier-Oblique',
        bolditalics: 'Courier-BoldOblique',
    },
};
const fontResources = new Set(Object.values(fonts).flatMap((family) => Object.values(family)));
pdfMake.setUrlAccessPolicy(() => false);
pdfMake.setLocalAccessPolicy((path) => fontResources.has(path));
pdfMake.setFonts(fonts);

const invoice = JSON.parse(await text(stdin)) as Invoice;
const definition = await invoiceDefinition(invoice, invoice.number ?? invoiceNumber(invoice.id), renderPaper);
stdout.write(await pdfMake.createPdf(definition).getBuffer());

async function renderPaper(paper: PaperSurface, file: string | null, width: number, height: number) {
    if (paper.kind === 'plain' || (paper.kind === 'image' && !file)) return null;
    const canvas = createCanvas(Math.ceil(width * paperScale), Math.ceil(height * paperScale));
    const context = canvas.getContext('2d');
    context.scale(paperScale, paperScale);

    if (paper.kind === 'image' && file) {
        const data = /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(file)?.[1];
        if (!data) throw new Error('Latar invoice harus berupa PNG atau JPEG.');
        const image = await loadImage(Buffer.from(data, 'base64'));
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image, ...paperImageBox(paper.fit, width, height, image.width, image.height));
        paintPaperOverlay(context, width, height, paper.overlay);
        return canvas.toDataURL('image/jpeg', 0.87);
    }

    paintPaper(context, paper, width, height);
    return canvas.toDataURL();
}
