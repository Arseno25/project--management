import pdfMake from 'pdfmake/build/pdfmake';
import courier from 'pdfmake/build/standard-fonts/Courier';
import times from 'pdfmake/build/standard-fonts/Times';
import fonts from 'pdfmake/build/vfs_fonts';
import { invoiceDefinition } from './pdf-definition';
import { renderPaperImage } from './paper-pdf';
import type { InvoiceDocument } from './invoice';

pdfMake.addVirtualFileSystem(fonts);
pdfMake.addFontContainer(times);
pdfMake.addFontContainer(courier);

export async function downloadInvoice(invoice: InvoiceDocument, number: string, draft = false) {
    const document = await invoiceDefinition(invoice, number, renderPaperImage, draft);
    await pdfMake.createPdf(document).download(draft ? 'Invoice-draf.pdf' : `${number}.pdf`);
}
