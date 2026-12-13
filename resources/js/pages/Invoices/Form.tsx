import { useLanguage } from '@/i18n/language';
import { useForm } from '@inertiajs/react';
import { toast } from 'sonner';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import { assetImageUrl } from '../../invoices/AssetGallery';
import { BillingEditor } from '../../invoices/BillingEditor';
import { BlockEditor } from '../../invoices/BlockEditor';
import { InvoiceDragContext } from '../../invoices/BlockNavigator';
import { canvasRows, moveOnGrid, resizeOnGrid } from '../../invoices/canvas-grid';
import type { CanvasSize, CanvasTarget } from '../../invoices/canvas-grid';
import { BrandingEditor } from '../../invoices/BrandingEditor';
import type { DesignSection } from '../../invoices/BrandingEditor';
import { BuilderWorkspace } from '../../invoices/BuilderWorkspace';
import type { BuilderSection, MobileView } from '../../invoices/BuilderWorkspace';
import { DocumentEditor } from '../../invoices/DocumentEditor';
import { ElementsPanel } from '../../invoices/ElementsPanel';
import { InvoicePaper } from '../../invoices/InvoicePaper';
import { PaymentEditor } from '../../invoices/PaymentEditor';
import type { CanvasBackdrop } from '../../invoices/paper-style';
import {
    defaultCustomization,
    defaultTypography,
    emptyBilling,
    invoiceBlockHasContent,
    invoiceLabel,
    invoicesUrl,
} from '../../invoices/invoice';
import type { AssetName, BlockId, Invoice, InvoiceDetails, InvoiceProject } from '../../invoices/invoice';
import { subscriptionsUrl } from '../../subscriptions/subscription';

interface Props {
    invoice: Invoice | null;
    subscription_id: number | null;
    project: InvoiceProject;
    sender_name: string;
    sender_details?: string | null;
    client_details?: string | null;
    payment_note?: string | null;
    issued_on: string;
    due_on?: string | null;
}

type InvoiceFormData = InvoiceDetails &
    Record<AssetName, File | null> &
    Record<`${AssetName}_asset_id`, number | null> &
    Record<`remove_${AssetName}`, boolean> & { customization: string };

const canvasBackdropKey = 'ruang-situs.invoice-canvas-backdrop';

export default function Form({
    invoice,
    subscription_id,
    project: originalProject,
    sender_name,
    sender_details,
    client_details,
    payment_note,
    issued_on,
    due_on,
}: Props) {
    const { t } = useLanguage();
    const [section, setSection] = useState<BuilderSection>('document');
    const [designSection, setDesignSection] = useState<DesignSection>('templates');
    const [backdrop, setBackdrop] = useState<CanvasBackdrop>('dots');
    const [mobileView, setMobileView] = useState<MobileView>('settings');
    const [selected, setSelected] = useState<BlockId>('title');
    const [placeholders, setPlaceholders] = useState<ReadonlySet<BlockId>>(() => new Set());
    const [exporting, setExporting] = useState(false);
    const [saveFailed, setSaveFailed] = useState(false);
    const startingDesign = invoice?.customization ?? defaultCustomization;
    const [customization, setCustomization] = useState(startingDesign);
    const form = useForm<InvoiceFormData>({
        title: invoice?.title ?? 'Invoice',
        sender_name: invoice?.sender_name ?? sender_name,
        sender_details: invoice ? (invoice.sender_details ?? '') : (sender_details ?? ''),
        client_details: invoice ? (invoice.client_details ?? '') : (client_details ?? ''),
        issued_on: invoice?.issued_on ?? issued_on,
        due_on: (invoice ? invoice.due_on : due_on) ?? '',
        notes: invoice ? (invoice.notes ?? '') : (payment_note ?? ''),
        order_reference: invoice?.order_reference ?? '',
        tax_reference: invoice?.tax_reference ?? '',
        base_label: originalProject.domain
            ? null
            : (originalProject.extra_charges?.[0]?.label ?? originalProject.project_name),
        base_amount: originalProject.domain ? null : String(originalProject.total),
        layout: invoice?.layout ?? 'modern',
        accent: invoice?.accent ?? '#3f4bd6',
        logo: null,
        signature: null,
        stamp: null,
        background_image: null,
        logo_asset_id: null,
        signature_asset_id: null,
        stamp_asset_id: null,
        background_image_asset_id: null,
        remove_logo: false,
        remove_signature: false,
        remove_stamp: false,
        remove_background_image: false,
        customization: '',
    });
    const project = originalProject.domain
        ? originalProject
        : {
              ...originalProject,
              project_name: form.data.base_label || originalProject.project_name,
              total: Number(form.data.base_amount ?? 0),
              extra_charges: [
                  {
                      label: form.data.base_label || originalProject.project_name,
                      quantity: 1,
                      unit_price: Number(form.data.base_amount ?? 0),
                  },
              ],
          };
    const logo = useImagePreview(form.data.logo);
    const signature = useImagePreview(form.data.signature);
    const stamp = useImagePreview(form.data.stamp);
    const background = useImagePreview(form.data.background_image);
    const gallery = {
        logo: form.data.logo_asset_id,
        signature: form.data.signature_asset_id,
        stamp: form.data.stamp_asset_id,
        background_image: form.data.background_image_asset_id,
    };
    function resolveAsset(name: AssetName, local: string | null) {
        const id = gallery[name];
        if (id !== null) return assetImageUrl(id);
        return local ?? (form.data[`remove_${name}`] ? null : (invoice?.[name] ?? null));
    }
    const assets = {
        logo: resolveAsset('logo', logo),
        signature: resolveAsset('signature', signature),
        stamp: resolveAsset('stamp', stamp),
        background_image: resolveAsset('background_image', background),
    };
    const subscriptionUrl = `${subscriptionsUrl}/${subscription_id}`;
    const backUrl = invoice ? `${invoicesUrl}/${invoice.id}` : subscriptionUrl;
    const title = invoice ? 'Edit invoice' : t('Buat invoice');
    const dirty = form.isDirty || JSON.stringify(customization) !== JSON.stringify(startingDesign);
    const layout = canvasRows(customization, form.data, assets, placeholders);
    const cells = layout.flat();
    const visible = new Set(cells.map(({ block }) => block.id));

    useEffect(() => {
        if (window.matchMedia('(width < 550px)').matches) setMobileView('preview');
        try {
            const value = window.localStorage.getItem(canvasBackdropKey);
            if (value === 'grid' || value === 'plain') setBackdrop(value);
        } catch {
            // The canvas can still be styled for this session when storage is unavailable.
        }
    }, []);

    function changeBackdrop(value: CanvasBackdrop) {
        setBackdrop(value);
        try {
            window.localStorage.setItem(canvasBackdropKey, value);
        } catch {
            // The current canvas already has the selected background.
        }
    }

    function change<K extends keyof InvoiceFormData>(field: K, value: InvoiceFormData[K]) {
        form.setData((current) => ({ ...current, [field]: value }));
        form.clearErrors(field);
    }

    function changeAsset(name: AssetName, file: File | null) {
        if (file && (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 512 * 1024)) {
            form.setError(name, 'Pilih gambar PNG atau JPEG maksimal 512 KB.');
            return;
        }
        form.setData((current) => ({
            ...current,
            [name]: file,
            [`${name}_asset_id`]: null,
            [`remove_${name}`]: file === null,
        }));
        form.clearErrors(name);
    }

    function selectAsset(name: AssetName, id: number) {
        form.setData((current) => ({
            ...current,
            [name]: null,
            [`${name}_asset_id`]: id,
            [`remove_${name}`]: false,
        }));
        form.clearErrors(name);
    }

    function reveal(panel: BuilderSection, field?: HTMLInputElement) {
        setSection(panel);
        setMobileView('settings');
        if (field) requestAnimationFrame(() => field.reportValidity());
    }

    function selectBlock(id: BlockId) {
        setSelected(id);
        reveal('layout');
    }

    function resizeBlock(id: BlockId, changes: CanvasSize) {
        setCustomization((current) => ({
            ...current,
            blocks: resizeOnGrid(current.blocks, layout, id, changes),
        }));
        form.clearErrors('customization');
    }

    function configureBlockContent(id: BlockId) {
        if (id === 'logo' || id === 'signature' || id === 'stamp') {
            setDesignSection('assets');
            reveal('design');
        } else if (id === 'notes' || id === 'payments') reveal('billing');
        else reveal('document');
        const input = id === 'payments' ? '[data-add-payment]' : `#${id}`;
        requestAnimationFrame(() => document.querySelector<HTMLElement>(input)?.focus());
    }

    function placeBlock(id: BlockId, before?: BlockId | 'end', target?: CanvasTarget) {
        const needsContent = !invoiceBlockHasContent(id, customization, form.data, assets);
        setCustomization((current) => {
            if (target) return { ...current, blocks: moveOnGrid(current.blocks, layout, id, target) };
            const blocks = current.blocks.map((block) => (block.id === id ? { ...block, hidden: false } : block));
            const index = blocks.findIndex((block) => block.id === id);
            if (before && before !== id && index >= 0) {
                const [block] = blocks.splice(index, 1);
                const destination = blocks.findIndex((item) => item.id === before);
                blocks.splice(destination < 0 ? blocks.length : destination, 0, block);
            }
            return { ...current, blocks };
        });
        form.clearErrors('customization');
        setSelected(id);
        if (needsContent) {
            setPlaceholders((current) => new Set([...current, id]));
            configureBlockContent(id);
        } else if (target) {
            setSection('layout');
        } else {
            reveal('layout');
        }
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setSaveFailed(false);
        const invalid = event.currentTarget.querySelector<HTMLInputElement>('input:invalid, textarea:invalid');
        if (invalid) {
            setSaveFailed(true);
            toast.error(t('Invoice belum bisa disimpan.'), {
                id: 'invoice-save',
                description: t('Lengkapi kolom yang ditandai.'),
            });
            const panel = invalid.closest<HTMLElement>('[data-builder-panel]')?.dataset.builderPanel as BuilderSection;
            reveal(panel, invalid);
            return;
        }

        form.transform((data) => ({ ...data, customization: JSON.stringify(customization) }));
        const options = {
            preserveScroll: 'errors' as const,
            onSuccess: () => {
                toast.dismiss('invoice-save');
            },
            onError: (errors: typeof form.errors) => {
                setSaveFailed(true);
                toast.error(t('Invoice gagal disimpan.'), {
                    id: 'invoice-save',
                    description: errors.customization ?? t('Periksa data invoice dan coba lagi.'),
                    duration: errors.customization ? Infinity : undefined,
                });
                if (errors.background_image) {
                    setDesignSection('paper');
                    reveal('design');
                } else if (errors.logo || errors.signature || errors.stamp || errors.accent || errors.layout) {
                    setDesignSection(errors.accent || errors.layout ? 'templates' : 'assets');
                    reveal('design');
                } else if (errors.notes) reveal('billing');
                else if (errors.customization) reveal(section);
                else reveal('document');
            },
        };

        if (invoice) form.put(backUrl, options);
        else form.post(`${subscriptionUrl}/invoices`, options);
    }

    async function downloadDraft() {
        setExporting(true);
        const id = toast.loading(t('Menyiapkan PDF draf…'), { id: 'invoice-draft-pdf' });
        try {
            const [logo, signature, stamp, background_image, { downloadInvoice }] = await Promise.all([
                embeddedImage(form.data.logo, assets.logo),
                embeddedImage(form.data.signature, assets.signature),
                embeddedImage(form.data.stamp, assets.stamp),
                embeddedImage(form.data.background_image, assets.background_image),
                import('../../invoices/pdf'),
            ]);
            await downloadInvoice(
                {
                    ...form.data,
                    title: form.data.title.trim() || 'Invoice',
                    logo,
                    signature,
                    stamp,
                    background_image,
                    project,
                    customization,
                },
                'DRAF',
                true,
            );
            toast.success(t('Unduhan PDF draf dimulai.'), { id });
        } catch {
            toast.error(t('PDF draf gagal disiapkan.'), {
                id,
                description: t('Periksa gambar yang diunggah, lalu coba lagi.'),
            });
        } finally {
            setExporting(false);
        }
    }

    return (
        <InvoiceDragContext
            blocks={customization.blocks}
            onChange={(blocks) => setCustomization((current) => ({ ...current, blocks }))}
            onPlace={placeBlock}
            onCanvasDrop={(id, target) => placeBlock(id, undefined, target)}
        >
            <BuilderWorkspace
                title={title}
                projectName={project.project_name}
                backUrl={backUrl}
                section={section}
                setSection={setSection}
                mobileView={mobileView}
                setMobileView={setMobileView}
                backdrop={backdrop}
                navigator={
                    <ElementsPanel
                        blocks={customization.blocks}
                        selected={selected}
                        visible={visible}
                        onSelect={selectBlock}
                        onPlace={placeBlock}
                    />
                }
                panels={{
                    document: (
                        <DocumentEditor
                            details={form.data}
                            errors={form.errors}
                            number={invoice?.status === 'legacy' ? invoiceLabel(invoice) : null}
                            onChange={change}
                        />
                    ),
                    billing: (
                        <>
                            <BillingEditor
                                project={project}
                                billing={customization.billing ?? emptyBilling}
                                onChange={(billing) => {
                                    setCustomization((current) => ({ ...current, billing }));
                                    form.clearErrors('customization');
                                }}
                            />
                            <PaymentEditor
                                payments={customization.payments}
                                notes={form.data.notes ?? ''}
                                notesError={form.errors.notes}
                                onChange={(payments) => {
                                    setCustomization((current) => ({ ...current, payments }));
                                    form.clearErrors('customization');
                                }}
                                onNotesChange={(notes) => change('notes', notes)}
                            />
                        </>
                    ),
                    design: (
                        <BrandingEditor
                            details={form.data}
                            errors={form.errors}
                            assets={assets}
                            section={designSection}
                            onSectionChange={setDesignSection}
                            backdrop={backdrop}
                            onBackdropChange={changeBackdrop}
                            paper={customization.paper}
                            onPaperChange={(paper) => {
                                setCustomization((current) => ({ ...current, paper }));
                                form.clearErrors('customization');
                            }}
                            onTemplate={(layout, accent) => {
                                form.setData((current) => ({ ...current, layout, accent }));
                                form.clearErrors('layout', 'accent');
                            }}
                            onAccent={(color) => change('accent', color)}
                            typography={customization.typography ?? defaultTypography}
                            onTypography={(typography) => {
                                setCustomization((current) => ({ ...current, typography }));
                                form.clearErrors('customization');
                            }}
                            onFile={changeAsset}
                            gallery={gallery}
                            onSelectAsset={selectAsset}
                        />
                    ),
                    layout: (
                        <BlockEditor
                            design={customization}
                            selected={selected}
                            layout={layout}
                            onResize={resizeBlock}
                            onPlace={(id, target) => placeBlock(id, undefined, target)}
                            onChange={(design) => {
                                setCustomization((current) => ({ ...current, ...design }));
                                form.clearErrors('customization');
                            }}
                        />
                    ),
                }}
                documentPreview={
                    <InvoicePaper
                        details={form.data}
                        project={project}
                        assets={assets}
                        number={invoice ? invoiceLabel(invoice) : t('Draf invoice')}
                        customization={customization}
                    />
                }
                preview={
                    <InvoicePaper
                        details={form.data}
                        project={project}
                        assets={assets}
                        number={invoice ? invoiceLabel(invoice) : t('Draf invoice')}
                        customization={customization}
                        editing={{
                            selected,
                            onSelect: (id) => {
                                setSelected(id);
                                setSection('layout');
                            },
                            onResize: resizeBlock,
                            placeholders,
                            onConfigure: configureBlockContent,
                        }}
                    />
                }
                dirty={dirty}
                saving={form.processing}
                saveFailed={saveFailed}
                exporting={exporting}
                progress={form.progress?.percentage}
                onSubmit={submit}
                onDownload={() => void downloadDraft()}
            />
        </InvoiceDragContext>
    );
}

function useImagePreview(file: File | null) {
    const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);

    useEffect(() => {
        if (!file) return;
        const url = URL.createObjectURL(file);
        setPreview({ file, url });
        return () => URL.revokeObjectURL(url);
    }, [file]);

    return preview?.file === file ? preview.url : null;
}

async function embeddedImage(file: File | null, fallback: string | null) {
    let source: Blob | null = file;
    if (!source && fallback?.startsWith('/invoice-assets/')) {
        const response = await fetch(fallback);
        if (!response.ok || !['image/png', 'image/jpeg'].includes(response.headers.get('content-type') ?? '')) {
            throw new Error('Gambar dari galeri tidak dapat dibaca.');
        }
        source = await response.blob();
    }
    if (!source) return fallback;

    return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
            typeof reader.result === 'string'
                ? resolve(reader.result)
                : reject(new Error('Gambar tidak dapat dibaca.'));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(source);
    });
}
