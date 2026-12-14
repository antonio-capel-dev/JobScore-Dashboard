import type { Offer } from '../types/offer';

function vieneDeAdzuna(oferta: Pick<Offer, 'fuente' | 'url_oferta'>): boolean {
    if (oferta.fuente?.trim().toLowerCase() === 'adzuna') return true;
    try {
        return /(^|\.)adzuna\.(?:es|com|co\.uk)$/i.test(new URL(oferta.url_oferta).hostname);
    } catch {
        return false;
    }
}

export function AdzunaSource({ oferta }: { oferta: Pick<Offer, 'fuente' | 'url_oferta'> }) {
    if (!vieneDeAdzuna(oferta)) return null;
    return (
        <a
            href="https://www.adzuna.es/"
            target="_blank"
            rel="noopener noreferrer"
            className="col-start-2 inline-flex min-h-[23px] w-[116px] items-center justify-center rounded-sm border border-border text-sm font-medium text-ink-secondary hover:underline"
        >
            Adzuna
        </a>
    );
}
