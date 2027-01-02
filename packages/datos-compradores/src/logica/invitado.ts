/**
 * Mirar Clover sin cuenta: a quién sigue, qué rifas guarda y qué le gusta quedan en su equipo y pasan a la cuenta
 * apenas ingresa. `conInvitado` envuelve el repositorio: las pantallas llaman lo mismo con cuenta o sin ella.
 */
import { ErrorDatos, type ElementoDescubrir, type RepositorioCompradores } from '../repositorio';
import type { Categoria, Id, Rifa } from '../tipos';
import { conSeguido } from './busqueda';

export interface LoDelInvitado {
  intereses: Categoria[];
  guardadas: Id[];
  siguiendo: Id[];
}

/** Dónde queda en el equipo: un texto. */
export interface AlmacenInvitado {
  leer(): string | null;
  guardar(texto: string): void;
}

export const SIN_NADA: LoDelInvitado = { intereses: [], guardadas: [], siguiendo: [] };

const listaDe = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((y): y is string => typeof y === 'string'))] : []);

/** Con el texto dañado o vacío no hay nada guardado. */
export function leerInvitado(texto: string | null): LoDelInvitado {
  try {
    const o = JSON.parse(texto ?? '{}') as Partial<Record<keyof LoDelInvitado, unknown>> | null;
    return { intereses: listaDe(o?.intereses) as Categoria[], guardadas: listaDe(o?.guardadas), siguiendo: listaDe(o?.siguiendo) };
  } catch {
    return SIN_NADA;
  }
}

const vacio = (x: LoDelInvitado) => x.intereses.length + x.guardadas.length + x.siguiendo.length === 0;
const sinSesion = (e: unknown) => e instanceof ErrorDatos && e.codigo === 'sin_sesion';
/** La rifa ya no está o la persona cerró su cuenta: no vale la pena volver a intentar. */
const yaNoEsta = (e: unknown) => e instanceof ErrorDatos && (e.codigo === 'no_encontrado' || e.codigo === 'no_disponible');

const conOSin = (lista: Id[], id: Id, si: boolean): Id[] => (si ? [...lista.filter((x) => x !== id), id] : lista.filter((x) => x !== id));

export function conInvitado<R extends RepositorioCompradores>(repo: R, almacen: AlmacenInvitado): R {
  const leer = () => leerInvitado(almacen.leer());
  const cambiar = (f: (x: LoDelInvitado) => LoDelInvitado) => almacen.guardar(JSON.stringify(f(leer())));

  /** Prueba con la cuenta; si no hay sesión, queda en el equipo. Lo que ya está en la cuenta se olvida aquí. */
  async function cuentaOEquipo(enCuenta: () => Promise<void>, enEquipo: (x: LoDelInvitado) => LoDelInvitado, olvidar: (x: LoDelInvitado) => LoDelInvitado): Promise<void> {
    try {
      await enCuenta();
    } catch (e) {
      if (!sinSesion(e)) throw e;
      cambiar(enEquipo);
      return;
    }
    if (!vacio(leer())) cambiar(olvidar);
  }

  let pasando: Promise<void> | null = null;
  /** Al abrir la app se intenta una vez; al ingresar, siempre. */
  let intentado = false;
  /** Lleva a la cuenta lo que había en el equipo. Lo que falle queda para la próxima; nunca frena el ingreso. */
  function pasarACuenta(): Promise<void> {
    intentado = true;
    pasando ??= (async () => {
      const antes = leer();
      if (vacio(antes)) return;
      const intentar = async (tarea: () => Promise<unknown>, quitar: (x: LoDelInvitado) => LoDelInvitado) => {
        try {
          await tarea();
        } catch (e) {
          if (!yaNoEsta(e)) return;
        }
        cambiar(quitar);
      };
      if (antes.intereses.length > 0) {
        await intentar(
          async () => {
            const suyos = (await repo.sesion())?.intereses ?? [];
            await repo.guardarIntereses([...new Set([...suyos, ...antes.intereses])]);
          },
          (x) => ({ ...x, intereses: [] }),
        );
      }
      for (const id of antes.guardadas) await intentar(() => repo.guardarRifa(id, true), (x) => ({ ...x, guardadas: conOSin(x.guardadas, id, false) }));
      for (const id of antes.siguiendo) await intentar(() => repo.seguir(id, true), (x) => ({ ...x, siguiendo: conOSin(x.siguiendo, id, false) }));
    })().finally(() => {
      pasando = null;
    });
    return pasando;
  }

  /** Lo que le gusta va primero; lo demás conserva su orden. */
  const primeroLoSuyo = <T>(lista: T[], rifaDe: (x: T) => Rifa): T[] => {
    const { intereses } = leer();
    if (intereses.length === 0) return lista;
    const gusta = (x: T) => intereses.includes(rifaDe(x).categoria);
    return [...lista.filter(gusta), ...lista.filter((x) => !gusta(x))];
  };

  const conLoSuyo = (x: ElementoDescubrir): ElementoDescubrir => {
    const { siguiendo, guardadas } = leer();
    return { ...x, siguiendo: x.siguiendo || siguiendo.includes(x.rifador.id), guardada: x.guardada || guardadas.includes(x.rifa.id) };
  };

  const propios: Partial<RepositorioCompradores> = {
    async sesion() {
      const c = await repo.sesion();
      if (!c || intentado || vacio(leer())) return c;
      await pasarACuenta();
      return repo.sesion();
    },
    async verificarCodigo(contacto, codigo) {
      const r = await repo.verificarCodigo(contacto, codigo);
      if (r.existe) await pasarACuenta();
      return r;
    },
    async registrar(datos) {
      const c = await repo.registrar(datos);
      if (vacio(leer())) return c;
      await pasarACuenta();
      return (await repo.sesion().catch(() => null)) ?? c;
    },

    guardarIntereses: (intereses) => cuentaOEquipo(() => repo.guardarIntereses(intereses), (x) => ({ ...x, intereses: [...new Set(intereses)] }), (x) => ({ ...x, intereses: [] })),
    guardarRifa: (id, si) => cuentaOEquipo(() => repo.guardarRifa(id, si), (x) => ({ ...x, guardadas: conOSin(x.guardadas, id, si) }), (x) => ({ ...x, guardadas: conOSin(x.guardadas, id, false) })),
    seguir: (id, si) => cuentaOEquipo(() => repo.seguir(id, si), (x) => ({ ...x, siguiendo: conOSin(x.siguiendo, id, si) }), (x) => ({ ...x, siguiendo: conOSin(x.siguiendo, id, false) })),

    async rifasGuardadas() {
      try {
        return await repo.rifasGuardadas();
      } catch (e) {
        if (sinSesion(e)) return leer().guardadas;
        throw e;
      }
    },
    async descubrir(desde) {
      return primeroLoSuyo((await repo.descubrir(desde)).map(conLoSuyo), (x) => x.rifa);
    },
    // Aquí no se reordena: el servidor mezcla con sus intereses y la lista va por páginas.
    async descubrirPagina(pedido = {}) {
      const { intereses, siguiendo } = leer();
      const suya = { ...(intereses.length ? { intereses } : {}), ...pedido };
      try {
        const p = await repo.descubrirPagina(suya);
        return { ...p, items: p.items.map(conLoSuyo) };
      } catch (e) {
        if (pedido.pestana !== 'siguiendo' || !sinSesion(e)) throw e;
      }
      // Sin cuenta, a quién sigue solo lo sabe este equipo: se elige aquí de la lista general.
      if (!siguiendo.length) return { items: [] };
      const p = await repo.descubrirPagina({ ...suya, pestana: 'para_ti' });
      return { ...p, items: p.items.map(conLoSuyo).filter((x) => x.siguiendo) };
    },
    videoDescubrir: async (id) => conLoSuyo(await repo.videoDescubrir(id)),
    async rifas(filtro) {
      const lista = await repo.rifas(filtro);
      return (filtro?.orden ?? 'recomendadas') === 'recomendadas' ? primeroLoSuyo(lista, (x) => x) : lista;
    },
    async buscar(q, opciones) {
      const h = await repo.buscar(q, opciones);
      return leer().siguiendo.reduce((x, id) => conSeguido(x, id, true), h);
    },
    async rifador(id) {
      const r = await repo.rifador(id);
      return leer().siguiendo.includes(id) ? { ...r, loSigo: true } : r;
    },
    async enVivo(id) {
      const p = await repo.enVivo(id);
      return p.mio || p.mioPendiente ? p : { ...p, loSigo: leer().siguiendo.includes(p.rifador.id) };
    },
    async perfilComprador(id) {
      const p = await repo.perfilComprador(id);
      return leer().siguiendo.includes(p.id) ? { ...p, loSigo: true } : p;
    },
  };
  return { ...repo, ...propios };
}
