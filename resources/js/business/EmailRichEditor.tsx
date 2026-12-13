import { useLanguage } from '@/i18n/language';
import { Bold as BoldExtension } from '@tiptap/extension-bold';
import { Document } from '@tiptap/extension-document';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Heading } from '@tiptap/extension-heading';
import { Italic as ItalicExtension } from '@tiptap/extension-italic';
import { BulletList, ListItem, ListKeymap, OrderedList } from '@tiptap/extension-list';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Strike } from '@tiptap/extension-strike';
import { Text } from '@tiptap/extension-text';
import { Underline as UnderlineExtension } from '@tiptap/extension-underline';
import { Dropcursor, Gapcursor, TrailingNode, UndoRedo } from '@tiptap/extensions';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import type { Editor, JSONContent } from '@tiptap/react';
import { Bold, Heading2, Italic, List, ListOrdered, Redo2, Strikethrough, Underline, Undo2 } from 'lucide-react';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { EmailEditorSkeleton } from '@/components/loading-skeletons';

const extensions = [
    BoldExtension,
    BulletList,
    Document,
    Dropcursor,
    Gapcursor,
    HardBreak,
    Heading.configure({ levels: [2] }),
    UndoRedo,
    ItalicExtension,
    ListItem,
    ListKeymap,
    OrderedList,
    Paragraph,
    Strike,
    Text,
    UnderlineExtension,
    TrailingNode,
];

export default function EmailRichEditor({
    content,
    onChange,
    onReady,
    onFocus,
    error,
}: {
    content: JSONContent;
    onChange: (document: JSONContent, text: string) => void;
    onReady: (editor: Editor | null) => void;
    onFocus: () => void;
    error?: string;
}) {
    const { t } = useLanguage();
    const editor = useEditor({
        extensions,
        content,
        immediatelyRender: false,
        editorProps: {
            attributes: {
                id: 'body',
                role: 'textbox',
                'aria-labelledby': 'email-body-label',
                'aria-multiline': 'true',
                'aria-describedby': error ? 'body-error' : 'email-body-help',
                'aria-invalid': error ? 'true' : 'false',
                class: 'min-h-48 px-3 py-3 text-sm leading-relaxed outline-none wrap-anywhere',
            },
        },
        onUpdate: ({ editor }) => onChange(editor.getJSON(), editor.getText({ blockSeparator: '\n' })),
        onFocus,
    });

    useEffect(() => {
        onReady(editor);
        return () => onReady(null);
    }, [editor, onReady]);

    const active = useEditorState({
        editor,
        selector: ({ editor }) => ({
            bold: editor?.isActive('bold'),
            italic: editor?.isActive('italic'),
            underline: editor?.isActive('underline'),
            strike: editor?.isActive('strike'),
            heading: editor?.isActive('heading', { level: 2 }),
            bulletList: editor?.isActive('bulletList'),
            orderedList: editor?.isActive('orderedList'),
            undo: editor?.can().undo(),
            redo: editor?.can().redo(),
        }),
    });

    if (!editor) return <EmailEditorSkeleton />;

    const actions = [
        { label: t('Tebal'), icon: Bold, pressed: active?.bold, run: () => editor.chain().focus().toggleBold().run() },
        {
            label: t('Miring'),
            icon: Italic,
            pressed: active?.italic,
            run: () => editor.chain().focus().toggleItalic().run(),
        },
        {
            label: t('Garis bawah'),
            icon: Underline,
            pressed: active?.underline,
            run: () => editor.chain().focus().toggleUnderline().run(),
        },
        {
            label: t('Coret'),
            icon: Strikethrough,
            pressed: active?.strike,
            run: () => editor.chain().focus().toggleStrike().run(),
        },
        {
            label: t('Judul bagian'),
            icon: Heading2,
            pressed: active?.heading,
            run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        },
        {
            label: t('Daftar berpoin'),
            icon: List,
            pressed: active?.bulletList,
            run: () => editor.chain().focus().toggleBulletList().run(),
        },
        {
            label: t('Daftar bernomor'),
            icon: ListOrdered,
            pressed: active?.orderedList,
            run: () => editor.chain().focus().toggleOrderedList().run(),
        },
    ];

    return (
        <div className="min-w-0 overflow-hidden rounded-md border bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <div
                role="group"
                aria-label={t('Format isi email')}
                className="flex flex-wrap items-center gap-0.5 border-b bg-muted/45 p-1.5"
            >
                {actions.map(({ label, icon: Icon, pressed, run }) => (
                    <Button
                        key={label}
                        type="button"
                        size="icon-sm"
                        variant={pressed ? 'secondary' : 'ghost'}
                        title={t(label)}
                        aria-label={t(label)}
                        aria-pressed={Boolean(pressed)}
                        onClick={run}
                    >
                        <Icon aria-hidden="true" />
                    </Button>
                ))}
                <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
                <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('Urungkan')}
                    title={t('Urungkan')}
                    disabled={!active?.undo}
                    onClick={() => editor.chain().focus().undo().run()}
                >
                    <Undo2 aria-hidden="true" />
                </Button>
                <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t('Ulangi')}
                    title={t('Ulangi')}
                    disabled={!active?.redo}
                    onClick={() => editor.chain().focus().redo().run()}
                >
                    <Redo2 aria-hidden="true" />
                </Button>
            </div>
            <EditorContent editor={editor} className="email-copy" />
        </div>
    );
}
