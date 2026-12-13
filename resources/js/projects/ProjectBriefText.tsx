type BriefBlock = { kind: 'paragraph' | 'list'; lines: string[] };

export function ProjectBriefText({ text }: { text: string | null | undefined }) {
    const blocks: BriefBlock[] = [];
    let block: BriefBlock | undefined;

    for (const line of text?.trim().split(/\r?\n/) ?? []) {
        const trimmed = line.trim();
        if (!trimmed) {
            block = undefined;
            continue;
        }

        const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
        const kind = bullet ? 'list' : 'paragraph';
        if (block?.kind !== kind) {
            block = { kind, lines: [] };
            blocks.push(block);
        }
        block.lines.push(bullet ? bullet[1] : line);
    }

    return (
        <div className="grid min-w-0 gap-2 text-sm leading-relaxed wrap-anywhere text-muted-foreground">
            {blocks.length === 0 && <p>—</p>}
            {blocks.map(({ kind, lines }, index) =>
                kind === 'list' ? (
                    <ul key={index} className="list-disc space-y-1 ps-5">
                        {lines.map((line, position) => (
                            <li key={position}>{line}</li>
                        ))}
                    </ul>
                ) : (
                    <p key={index} className="whitespace-pre-wrap">
                        {lines.join('\n')}
                    </p>
                ),
            )}
        </div>
    );
}
