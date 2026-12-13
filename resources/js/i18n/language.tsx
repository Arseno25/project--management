import { usePage } from '@inertiajs/react';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { translate, type Language, type Translate } from './messages';

const cookie = 'ruang_situs_language';
const dateOptions = { dateStyle: 'medium', timeZone: 'Asia/Makassar' } as const;
const LanguageContext = createContext<{
    language: Language;
    setLanguage: (language: Language) => void;
    t: Translate;
    date: (value: string | null) => string;
    period: (months: number) => string;
} | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
    const { locale } = usePage<{ locale?: Language }>().props;
    const [language, setLanguageState] = useState<Language>(locale === 'id' ? 'id' : 'en');
    const t = useCallback<Translate>((message, ...values) => translate(language, message, ...values), [language]);

    const formatter = new Intl.DateTimeFormat(language === 'id' ? 'id-ID' : 'en-GB', dateOptions);

    function date(value: string | null) {
        return value ? formatter.format(new Date(value)) : '—';
    }

    function period(months: number) {
        const inYears = months > 0 && months % 12 === 0;
        return new Intl.NumberFormat(language, {
            style: 'unit',
            unit: inYears ? 'year' : 'month',
            unitDisplay: 'long',
        }).format(inYears ? months / 12 : months);
    }

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    function setLanguage(next: Language) {
        const secure = window.location.protocol === 'https:' ? '; Secure' : '';
        document.cookie = `${cookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
        setLanguageState(next);
    }

    return <LanguageContext value={{ language, setLanguage, t, date, period }}>{children}</LanguageContext>;
}

export function useLanguage() {
    const context = useContext(LanguageContext);
    if (!context) throw new Error('useLanguage requires LanguageProvider.');
    return context;
}
