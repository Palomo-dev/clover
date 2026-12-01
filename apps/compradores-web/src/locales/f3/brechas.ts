/**
 * Datos que la pantalla necesita y el repositorio todavía no ofrece (pedidos a la sesión principal).
 * Cuando `@clover/datos-compradores` los traiga, se borra este archivo y se leen de allí.
 *
 * - C19 · Entregas: fecha y ciudad de cada entrega (`RifaPasada` solo trae el sorteo y el ganador).
 */

const ENTREGAS: Record<string, { fecha: string; ciudad: string }> = {
  'honda-cb190r': { fecha: '12/11/2026', ciudad: 'Medellín' },
  'suzuki-gixxer-250': { fecha: '09/09/2026', ciudad: 'Cali' },
  'bajaj-pulsar-ns200': { fecha: '08/07/2026', ciudad: 'Palmira' },
};

export function entregaDe(rifaPasadaId: string): { fecha: string; ciudad: string } | undefined {
  return ENTREGAS[rifaPasadaId];
}

/**
 * - C21 · Cifra «Seguidores»: el repositorio no la trae para compradores.
 */
const SEGUIDORES: Record<string, number> = { 'laura-r': 6 };
export function seguidoresDe(compradorId: string): number {
  return SEGUIDORES[compradorId] ?? 0;
}

/**
 * - C21 · «Siguiendo»: el perfil público trae nombres, sin id ni tipo. Los rifadores se reconocen por
 *   la razón social y su id sale del nombre («Motos del Valle S.A.S.» → «motos-del-valle»).
 */
export function siguiendoDe(perfil: { siguiendo?: string[] }): { nombre: string; rifadorId?: string }[] {
  return (perfil.siguiendo ?? []).map((nombre) =>
    /S\.A\.S\.?$/i.test(nombre)
      ? {
          nombre,
          rifadorId: nombre
            .replace(/S\.A\.S\.?$/i, '')
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[̀-ͯ]/g, '')
            .replace(/\s+/g, '-'),
        }
      : { nombre },
  );
}
