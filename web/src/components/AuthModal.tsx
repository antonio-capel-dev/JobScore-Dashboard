import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { supabase } from '../api/supabaseClient';

interface AuthModalProps {
    onClose: () => void;
}

// Solo inicio de sesión: el dashboard es público y la edición queda reservada al propietario
export function AuthModal({ onClose }: AuthModalProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [cargando, setCargando] = useState(false);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [onClose]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setCargando(true);

        try {
            if(!supabase)throw new Error('El acceso de propietario no está configurado en esta demo.');
            const { error } = await supabase.auth.signInWithPassword({ email, password });
            if (error) throw error;
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Error al iniciar sesión');
        } finally {
            setCargando(false);
        }
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-modal-title"
            className="fixed inset-0 bg-canvas/75 backdrop-blur-xs flex items-center justify-center p-4 z-50"
        >
            <div className="bg-surface rounded-lg border border-border-strong p-6 max-w-sm w-full space-y-5 relative">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar ventana de acceso"
                    className="absolute top-3 right-3 w-9 h-9 rounded-md inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors"
                >
                    <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>

                <div className="space-y-1 pr-8">
                    <h2 id="auth-modal-title" className="text-base font-semibold text-ink">
                        Iniciar sesión
                    </h2>
                    <p className="text-xs text-ink-secondary">
                        Acceso del propietario para gestionar candidaturas, notas y subidas CSV.
                    </p>
                </div>

                {errorMsg && (
                    <div
                        role="alert"
                        className="rounded-md border border-danger-border bg-danger-bg text-danger-ink text-xs p-3"
                    >
                        {errorMsg}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3.5">
                    <div className="space-y-1">
                        <label htmlFor="auth-email" className="block text-xs font-medium text-ink-secondary">
                            Correo electrónico
                        </label>
                        <input
                            id="auth-email"
                            type="email"
                            required
                            autoComplete="email"
                            placeholder="tu@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full min-h-10 px-3 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                        />
                    </div>

                    <div className="space-y-1">
                        <label htmlFor="auth-password" className="block text-xs font-medium text-ink-secondary">
                            Contraseña
                        </label>
                        <input
                            id="auth-password"
                            type="password"
                            required
                            autoComplete="current-password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full min-h-10 px-3 rounded-md border border-border-strong bg-surface text-sm text-ink placeholder:text-ink-muted"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={cargando}
                        className="w-full h-10 rounded-md bg-accent hover:bg-accent-hover text-accent-on-solid text-sm font-medium transition-colors disabled:opacity-50"
                    >
                        {cargando ? 'Entrando…' : 'Entrar'}
                    </button>
                </form>
            </div>
        </div>
    );
}
