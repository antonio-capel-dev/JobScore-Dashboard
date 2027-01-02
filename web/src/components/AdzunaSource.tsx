import type { Offer } from '../types/offer';

import { esFuenteAdzuna } from '../utils/fuentesOfertas';

export function AdzunaSource({ oferta }: { oferta: Pick<Offer, 'fuente' | 'url_oferta'> }) {
    if (!esFuenteAdzuna(oferta)) return null;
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
