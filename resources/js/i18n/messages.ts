import english from './en.json';
import indonesian from './id.json';

export type Language = 'en' | 'id';
export type Translate = (message: string, ...values: Array<string | number>) => string;

const messages = { en: new Map(Object.entries(english)), id: new Map(Object.entries(indonesian)) };

export function translate(language: Language, message: string, ...values: Array<string | number>) {
    const text = messages[language].get(message) ?? message;
    return values.length
        ? text.replace(/\{(\d+)\}/g, (match, index: string) => String(values[Number(index)] ?? match))
        : text;
}
