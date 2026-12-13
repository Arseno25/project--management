import { Languages } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useLanguage } from './language';

export function LanguageOptions() {
    const { language, setLanguage, t } = useLanguage();
    return (
        <DropdownMenuRadioGroup
            aria-label={t('Bahasa')}
            value={language}
            onValueChange={(value) => {
                if (value === 'id' || value === 'en') setLanguage(value);
            }}
        >
            <DropdownMenuRadioItem value="en">
                <span lang="en">English</span>
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="id">
                <span lang="id">Bahasa Indonesia</span>
            </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
    );
}

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
    const { language, t } = useLanguage();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    type="button"
                    size={compact ? 'icon-sm' : 'sm'}
                    variant="outline"
                    aria-label={t('Ganti bahasa')}
                >
                    <Languages aria-hidden="true" />
                    {!compact &&
                        (language === 'en' ? <span lang="en">English</span> : <span lang="id">Bahasa Indonesia</span>)}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
                <LanguageOptions />
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
