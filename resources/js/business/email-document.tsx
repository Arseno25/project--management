import type { JSONContent } from '@tiptap/react';
import { Fragment, createElement, type ReactNode } from 'react';

const blockTags = { paragraph: 'p', heading: 'h2', bulletList: 'ul', orderedList: 'ol', listItem: 'li' };
const markTags = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' };

export function plainEmailDocument(text: string): JSONContent {
    return {
        type: 'doc',
        content: text.split(/\r?\n/).map((line) => ({
            type: 'paragraph',
            content: line ? [{ type: 'text', text: line }] : [],
        })),
    };
}

export function EmailCopy({ document, render }: { document: JSONContent; render: (value: string) => string }) {
    return <div className="email-copy text-sm wrap-anywhere whitespace-pre-wrap">{renderNode(document, render)}</div>;
}

function renderNode(node: JSONContent, render: (value: string) => string): ReactNode {
    if (node.type === 'hardBreak') return <br />;
    if (node.type === 'text') {
        return (node.marks ?? []).reduce<ReactNode>(
            (text, mark) => {
                const tag = markTags[mark.type as keyof typeof markTags];
                return tag ? createElement(tag, null, text) : text;
            },
            render(node.text ?? ''),
        );
    }
    const children = node.content?.map((child, index) => <Fragment key={index}>{renderNode(child, render)}</Fragment>);
    const tag = blockTags[node.type as keyof typeof blockTags];
    return tag ? createElement(tag, null, children) : children;
}
