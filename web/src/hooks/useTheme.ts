import { useEffect, useState } from 'react';

export type Tema = 'dark' | 'light';

const STORAGE_KEY = 'jobscore-theme';

function leerTemaInicial(): Tema {
    try {
        const guardado = window.localStorage.getItem(STORAGE_KEY);
        if (guardado === 'light' || guardado === 'dark') {
            return guardado;
        }
    } catch {
        // localStorage puede estar bloqueado en navegacion privada estricta
    }
    return 'dark';
}

export function useTheme() {
    const [tema, setTema] = useState<Tema>(leerTemaInicial);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', tema);
        try {
            window.localStorage.setItem(STORAGE_KEY, tema);
        } catch {
            // ignorar si no se puede persistir
        }
    }, [tema]);

    const alternarTema = () => {
        const root = document.documentElement;
        root.classList.add('theme-switching');
        setTema((actual) => (actual === 'dark' ? 'light' : 'dark'));
        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
                root.classList.remove('theme-switching');
            });
        });
    };

    return { tema, alternarTema };
}
