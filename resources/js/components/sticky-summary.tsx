import { useEffect, useRef, useState, type ReactNode } from 'react';

import './sticky-summary.css';

export function StickySummary({ children }: { children: ReactNode }) {
    const content = useRef<HTMLDivElement>(null);
    const [fits, setFits] = useState(false);

    useEffect(() => {
        const element = content.current;
        if (!element) return;

        const update = () => {
            const root = document.documentElement;
            const margin = 3 * Number.parseFloat(getComputedStyle(root).fontSize);
            setFits(element.getBoundingClientRect().height + margin <= root.clientHeight);
        };
        const observer = new ResizeObserver(update);
        observer.observe(element);
        window.addEventListener('resize', update);
        update();
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', update);
        };
    }, []);

    return (
        <div className="workspace-sticky-summary min-w-0 self-start" data-fits={fits}>
            <div ref={content} className="workspace-sticky-summary-content grid min-w-0 gap-4">
                {children}
            </div>
        </div>
    );
}
