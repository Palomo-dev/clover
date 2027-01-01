/** «Lo que te gusta», «Por qué te sale este video», «No me interesa» y «Para ti»: tipos y lógica pura. */
import type { ElementoDescubrir } from './repositorio';
import type { Id, Rifa } from './tipos';

export type NivelGusto = 'mucho' | 'bastante' | 'algo' | 'poco' | 'nunca';
export type AjusteGusto = 'mas' | 'normal' | 'menos' | 'nunca';

export interface Gusto {
  codigo: string;
  nombre: string;
  nivel: NivelGusto;
  /** «Viste 14 videos hasta el final y guardaste 3» */
  motivo: string;
  /** La eligió la persona. */
  elegida: boolean;
  ajuste: AjusteGusto;
  /** Los productos y las marcas de esa categoría que más ve: «Moto deportiva», «Yamaha». Cada uno se puede quitar. */
  detalles?: DetalleGusto[];
}

export type TipoDetalleGusto = 'producto' | 'marca' | 'formato' | 'tema';
export interface DetalleGusto {
  tipo: TipoDetalleGusto;
  codigo: string;
  nombre: string;
}

/** Cómo salió de un video: pasó al siguiente, o cualquier otra cosa (abrió la rifa, cerró la app…). */
export type SalidaVideo = 'deslizo' | 'otra';
export interface VistaVideo {
  segundos: number;
  salida: SalidaVideo;
  /** En un combo, el premio al que saltó: la vista cuenta solo para ese. */
  premioId?: Id;
}
/** «Has visto varias motos, ¿quieres ver más?» */
export interface PropuestaGusto {
  categoria: string;
  nombre: string;
  texto: string;
}
/** `ignorada`: la cerró sin contestar. */
export type RespuestaPropuesta = 'si' | 'no' | 'ignorada';

export interface Gustos {
  /** false: solo cuenta lo que la persona eligió. */
  aprender: boolean;
  categorias: Gusto[];
  /** Las que puede agregar. */
  agregar: { codigo: string; nombre: string }[];
  /** Los tipos de video que más ve: «Una persona explica». */
  contenidos?: DetalleGusto[];
  /** Para qué le gustan los premios, por lo que se dice en los videos que ve: «Para trabajar». */
  temas?: DetalleGusto[];
  mostrar: { cierranPronto: boolean; nuevas: boolean; distinto: boolean };
  usamos: string[];
  noUsamos: string[];
  /** Hay algo aprendido que se puede borrar. */
  hayAprendido: boolean;
  /** Lo que pidió ver menos por precio o por traer varios premios. */
  mostramosMenos?: string[];
}

export type CambiosGustos = Partial<{ aprender: boolean; cierranPronto: boolean; nuevas: boolean; distinto: boolean }>;

/** Lo que se puede decir en «No me interesa». */
export type MotivoNoInteresa = 'categoria' | 'precio' | 'repetido' | 'rifador' | 'video' | 'varios_premios';

export interface PremioDelVideo {
  id: Id;
  /** «Trae una moto» */
  titulo: string;
  /** «Es lo que más miras» */
  detalle?: string;
  /** «Mucho», «Bastante», «Nuevo» */
  nivel?: string;
  /** «Las motos» */
  categoria: string;
}

export interface PorQueVideo {
  videoId: Id;
  razones: { icono: 'gusto' | 'tema' | 'lugar' | 'persona' | 'reloj' | 'nuevo'; titulo: string; detalle?: string }[];
  /** «El rifador no pagó para salir aquí.» */
  regla: string;
  /** En un combo, la razón de cada premio. */
  premios?: PremioDelVideo[];
  /** «las motos» */
  categoria?: string;
  rifador?: { id: Id; nombre: string };
  /** Motivos que quien guarda los datos sabe atender. Solo esos se ofrecen. */
  motivos: MotivoNoInteresa[];
  /** De cada video se guarda una sola razón: el precio y «varios premios» no se combinan con otra. */
  unaSolaRazon?: boolean;
  /** Con sesión se pueden cambiar los gustos. */
  puedeAjustar: boolean;
}

export interface PedidoNoInteresa {
  motivo: MotivoNoInteresa;
  /** En un combo: los premios que no le interesan (`PremioDelVideo.id`). */
  premios?: Id[];
}

export interface RespuestaNoInteresa {
  mensaje: string;
  /** Si se puede deshacer, con `deshacerNoInteresa`. */
  deshacer?: string;
}

export interface MetodosGustos {
  gustos(): Promise<Gustos>;
  guardarGustos(cambios: CambiosGustos): Promise<Gustos>;
  /** `ajuste: null` deja la categoría como si no la hubiera tocado. */
  ajustarGusto(codigo: string, cambio: { ajuste?: AjusteGusto | null; elegida?: boolean }): Promise<Gustos>;
  /** Olvida lo aprendido; queda lo que eligió. No se deshace. */
  borrarGustos(): Promise<Gustos>;
  /** Quita un producto, una marca, un tipo de video o un tema de lo aprendido. No se vuelve a aprender hasta que borre todo. */
  quitarDetalleGusto(tipo: TipoDetalleGusto, codigo: string): Promise<Gustos>;
  /** Hasta qué segundo vio un video, y a qué premio del combo saltó. Sin cuenta no se guarda nada. Puede traer una propuesta para mostrar. */
  registrarVista(videoId: Id, vista: VistaVideo): Promise<PropuestaGusto | null>;
  /** Contesta la propuesta y devuelve qué decirle: «Listo. Te mostraremos más motos.» */
  responderPropuesta(categoria: string, respuesta: RespuestaPropuesta): Promise<string>;
  /** Compartió el video de verdad. */
  registrarCompartido(videoId: Id): Promise<void>;
  porQueVideo(videoId: Id): Promise<PorQueVideo>;
  noMeInteresa(videoId: Id, pedidos: PedidoNoInteresa[]): Promise<RespuestaNoInteresa>;
  deshacerNoInteresa(marca: string): Promise<void>;
}

const NIVELES: Record<NivelGusto, { texto: string; parte: number }> = {
  mucho: { texto: 'Mucho', parte: 4 },
  bastante: { texto: 'Bastante', parte: 3 },
  algo: { texto: 'Algo', parte: 2 },
  poco: { texto: 'Poco', parte: 1 },
  nunca: { texto: 'No te mostramos', parte: 0 },
};
export const textoNivelGusto = (n: NivelGusto): string => NIVELES[n].texto;
/** De 0 a 4, para la barra. */
export const parteNivelGusto = (n: NivelGusto): number => NIVELES[n].parte;

/** Une con comas y «y»: «Motos, Hogar y Viajes». */
export function unirNombres(partes: string[]): string {
  if (partes.length < 2) return partes[0] ?? '';
  const ultimo = partes[partes.length - 1] as string;
  return `${partes.slice(0, -1).join(', ')} ${/^(i|hi(?!e))/i.test(ultimo) ? 'e' : 'y'} ${ultimo}`;
}

export interface ParaTi {
  destacada?: Rifa;
  cierran: Rifa[];
  nuevas: { rifa: Rifa; etiqueta: 'Nueva' | 'Algo distinto' }[];
}

/**
 * Arma «Para ti» con lo que ya entrega el repositorio, sin repetir rifas:
 * la primera de Descubrir, lo que cierra pronto de lo que le gusta, y lo recién publicado con algo distinto.
 * Respeta los interruptores de «Qué más te mostramos» y nunca saca una categoría que pidió no ver.
 */
export function armarParaTi(p: {
  descubrir: ElementoDescubrir[];
  cercanas: Rifa[];
  recientes: Rifa[];
  gustos: Gustos | null;
}): ParaTi {
  const gustos = p.gustos?.categorias ?? [];
  // Un gusto puede ser una categoría de la lista única o un grupo.
  const principal = (r: Rifa, g: Gusto) => r.categoriaCodigo === g.codigo || r.grupo === g.codigo || r.categoria === g.nombre;
  const es = (r: Rifa, g: Gusto) => principal(r, g) || (r.premios ?? []).some((x) => x.categoria === g.nombre);
  const vetada = (r: Rifa) => gustos.some((g) => g.nivel === 'nunca' && principal(r, g));
  const leGusta = (r: Rifa) => gustos.length === 0 || gustos.some((g) => g.nivel !== 'nunca' && g.nivel !== 'poco' && es(r, g));
  const mostrar = p.gustos?.mostrar ?? { cierranPronto: true, nuevas: true, distinto: true };
  const usadas = new Set<Id>();
  const tomar = (r: Rifa): boolean => {
    if (usadas.has(r.id) || r.estado !== 'en_venta' || vetada(r)) return false;
    usadas.add(r.id);
    return true;
  };
  const orden = p.descubrir.map((x) => x.rifa);
  const destacada = orden.find((r) => leGusta(r) && tomar(r)) ?? p.cercanas.find((r) => leGusta(r) && tomar(r)) ?? p.cercanas.find(tomar);
  const cierran = mostrar.cierranPronto ? p.cercanas.filter((r) => leGusta(r) && tomar(r)).slice(0, 3) : [];
  const nuevas: ParaTi['nuevas'] = [];
  for (const r of p.recientes) {
    if (nuevas.length === 3) break;
    const distinta = !leGusta(r);
    if (distinta ? !mostrar.distinto || nuevas.some((n) => n.etiqueta === 'Algo distinto') : !mostrar.nuevas) continue;
    if (tomar(r)) nuevas.push({ rifa: r, etiqueta: distinta ? 'Algo distinto' : 'Nueva' });
  }
  return { ...(destacada ? { destacada } : {}), cierran, nuevas };
}
