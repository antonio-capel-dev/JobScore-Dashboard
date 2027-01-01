/** Proyección explícita para el cliente de ingesta (nunca para visitantes).
 * Una nueva columna en la base no puede convertirse en dato expuesto por error.
 */
const CAMPOS_INGESTA = [
    'id','fecha_scrape','fuente','empresa','titulo_puesto','categoria','ubicacion',
    'modalidad','salario_min','salario_max','experiencia_requerida','fecha_publicacion',
    'stack_tecnologico','nivel_ingles','url_oferta','created_at',
] as const;
export function vistaIngesta(oferta: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(CAMPOS_INGESTA.filter(k => Object.hasOwn(oferta,k)).map(k => [k,oferta[k]]));
}
