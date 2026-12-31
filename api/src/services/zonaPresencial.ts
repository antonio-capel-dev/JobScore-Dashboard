// Zona donde Antonio puede ir presencial o en híbrido: Málaga capital y alrededores con buena conexión
const ZONA_PRESENCIAL = [
    'malaga',
    'málaga',
    'campanillas',
    'parque tecnológico',
    'parque tecnologico',
    'torremolinos',
    'benalmádena',
    'benalmadena',
    'rincón de la victoria',
    'rincon de la victoria',
    'alhaurín de la torre',
    'alhaurin de la torre',
];

export function estaEnZonaPresencial(ubicacion: string): boolean {
    const texto = (ubicacion || '').toLowerCase();
    return ZONA_PRESENCIAL.some(lugar => texto.includes(lugar));
}
