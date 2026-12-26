import type { BloqueAsistente, CharlaAsistente, DatoBloque, MensajeAsistente, PasoAsistente, ServiciosAsistente } from '../servicios/asistente';
import type { ContextoApi } from './contexto';
import { enBogota } from './fechas';

type Suelto = Record<string, unknown>;

export interface MensajeAsistenteApi {
  id: string;
  rol: string;
  texto: string;
  bloques: Suelto[];
  sugerencias: string[];
  creado_en: string | null;
}
export interface CharlaApi {
  id: string;
  titulo: string;
  actividad_en: string | null;
  creada_en?: string | null;
}
interface DetalleApi extends CharlaApi {
  mensajes: MensajeAsistenteApi[];
  hay_mas: boolean;
  cursor_antes: number | null;
}
interface ConfirmacionApi {
  mensaje?: MensajeAsistenteApi | null;
  aviso?: string | null;
  deshacer?: boolean | null;
  aplicado_en?: string | null;
}

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');
const lista = (v: unknown): Suelto[] => (Array.isArray(v) ? v.filter((x): x is Suelto => typeof x === 'object' && x !== null) : []);
const grupo = (v: unknown): Suelto => (typeof v === 'object' && v !== null ? (v as Suelto) : {});
const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const PASOS: readonly string[] = ['premio', 'numeros', 'sorteo', 'evidencias', 'poliza', 'resumen'];

/** «Valor del premio en la factura: $ 1.000» → etiqueta y valor. */
const partir = (t: string): DatoBloque => {
  const i = t.indexOf(': ');
  return i < 0 ? { etiqueta: t, valor: '' } : { etiqueta: t.slice(0, i), valor: t.slice(i + 2) };
};

/** Las tarjetas llegan sin tipo en el contrato: lo que no se reconoce no se muestra. */
export function bloqueDesdeApi(b: Suelto): BloqueAsistente | null {
  const accionId = texto(b.accion_id);
  const conf = grupo(b.confirmacion);
  switch (b.tipo) {
    case 'calculo': {
      const filas = lista(b.filas).map((f) => ({ etiqueta: texto(f.etiqueta), valor: texto(f.valor) }));
      const minimo = filas.find((f) => /m[ií]nimo/i.test(f.etiqueta));
      return {
        tipo: 'calculo',
        titulo: texto(b.titulo),
        minimo: minimo?.valor ?? '',
        detalle: filas.filter((f) => f !== minimo).map((f) => `${f.etiqueta}: ${f.valor}`).join(' · '),
        cumple: b.cumple === true,
        estado: texto(b.estado),
      };
    }
    case 'pendientes':
      return {
        tipo: 'pendientes',
        listos: Number(b.listos) || 0,
        total: Number(b.total) || 0,
        filas: lista(b.filas).map((f) => ({ texto: texto(f.texto), listo: f.listo === true, paso: (PASOS.includes(texto(f.paso)) ? f.paso : 'premio') as PasoAsistente })),
        pie: texto(b.pie) || null,
      };
    case 'sugerencia':
      return { tipo: 'sugerencia', accionId, texto: texto(b.texto), cambio: conf.despues ? { antes: texto(conf.antes), despues: texto(conf.despues) } : null };
    case 'datos_detectados':
      return {
        tipo: 'factura',
        accionId,
        filas: lista(b.filas).map((f) => ({ etiqueta: texto(f.etiqueta), valor: texto(f.valor), ...(texto(f.texto_estado) ? { nota: texto(f.texto_estado) } : {}), ...(f.estado === 'revisar' ? { revisar: true } : {}) })),
        nota: texto(b.nota),
        cambios: textos(conf.cambios).map(partir),
      };
    case 'guion':
      return { tipo: 'guion', accionId, tramos: lista(b.tramos).map((t) => ({ tiempo: texto(t.tiempo), imagen: texto(t.imagen), dices: texto(t.dices) })), resumen: texto(conf.despues) };
    case 'subtitulos':
      return { tipo: 'subtitulos', accionId, lineas: lista(b.lineas).map((l) => ({ tiempo: texto(l.tiempo), texto: texto(l.texto), alerta: l.alerta === true })), observaciones: textos(b.observaciones) };
    case 'revision_previa':
      return { tipo: 'revision', filas: lista(b.filas).map((f) => ({ regla: texto(f.regla), cumple: f.estado === 'Cumple', ...(texto(f.observacion) ? { observacion: texto(f.observacion) } : {}) })), pie: texto(b.pie) };
    case 'garantias':
      return { tipo: 'garantias', rifaId: texto(b.codigo), resumen: texto(b.resumen), aviso: texto(b.aviso) || null, filas: lista(b.filas).map((f) => ({ titulo: texto(f.titulo), cumple: f.cumple === true, explicacion: texto(f.explicacion) })) };
    case 'opciones': {
      const pausa = lista(b.opciones).find((o) => o.destino === 'pausa');
      return pausa ? { tipo: 'pausa', texto: texto(pausa.texto) } : null;
    }
    default:
      return null;
  }
}

export function mensajeAsistenteDesdeApi(m: MensajeAsistenteApi): MensajeAsistente {
  return {
    id: m.id,
    autor: m.rol === 'usuario' ? 'yo' : m.rol === 'equipo' ? 'equipo' : 'asistente',
    texto: m.texto,
    bloques: m.bloques.map(bloqueDesdeApi).filter((b): b is BloqueAsistente => b !== null),
    sugerencias: m.sugerencias,
    instante: m.creado_en ? enBogota(m.creado_en).instante : '',
  };
}

const charlaDesdeApi = (c: CharlaApi): CharlaAsistente => {
  const cuando = c.actividad_en ?? c.creada_en;
  return { id: c.id, titulo: c.titulo, actividad: cuando ? enBogota(cuando).instante : '' };
};

export function crearAsistenteApi({ conSesion, subir }: ContextoApi): ServiciosAsistente {
  const charla = (id: string) => `/asistente/conversaciones/${encodeURIComponent(id)}`;
  const accion = (id: string) => `/asistente/acciones/${encodeURIComponent(id)}`;
  return {
    crearCharlaAsistente: async (c) =>
      charlaDesdeApi(
        await conSesion<CharlaApi>('/asistente/conversaciones', {
          method: 'POST',
          json: { app: 'rifadores', ...(c?.rifaId ? { contexto: { rifa_codigo: c.rifaId, ...(c.paso ? { paso: c.paso } : {}) } } : {}) },
        }),
      ),
    listarCharlasAsistente: async () => (await conSesion<{ items: CharlaApi[] }>('/asistente/conversaciones?app=rifadores&por_pagina=50')).items.map(charlaDesdeApi),
    obtenerCharlaAsistente: async (id, antes) => {
      const c = await conSesion<DetalleApi>(`${charla(id)}?limite=50${antes ? `&antes=${antes}` : ''}`);
      return { ...charlaDesdeApi(c), mensajes: c.mensajes.map(mensajeAsistenteDesdeApi), antes: c.hay_mas ? c.cursor_antes : null };
    },
    borrarCharlaAsistente: async (id) => {
      await conSesion(charla(id), { method: 'DELETE' });
    },
    enviarAlAsistente: async (id, t, archivo) => {
      const ref = archivo ? (await subir(archivo.proposito ?? 'evidencia', archivo.archivo, archivo.nombre)).referencia : null;
      return mensajeAsistenteDesdeApi(await conSesion<MensajeAsistenteApi>(`${charla(id)}/mensajes`, { method: 'POST', json: { texto: t, ...(ref ? { adjuntos: [ref] } : {}) } }));
    },
    confirmarCambioAsistente: async (id) => {
      const r = await conSesion<ConfirmacionApi>(`${accion(id)}/confirmacion`, { method: 'POST', json: { confirmo: true } });
      return { donde: r.aplicado_en === 'app' ? 'app' : 'rifa', aviso: r.mensaje?.texto ?? r.aviso ?? 'Listo.', puedeDeshacer: r.deshacer === true };
    },
    descartarCambioAsistente: async (id) => {
      await conSesion(`${accion(id)}/cancelacion`, { method: 'POST' });
    },
    deshacerCambioAsistente: async (id) => (await conSesion<{ aviso?: string }>(`${accion(id)}/deshacer`, { method: 'POST' })).aviso ?? 'Deshicimos el cambio.',
    pausarAsistente: async () => (await conSesion<{ mensaje: string }>('/asistente/pausa', { method: 'POST' })).mensaje,
  };
}
