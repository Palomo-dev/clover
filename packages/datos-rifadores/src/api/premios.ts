/** Combos (varios premios), compra mínima, lugar de venta y respaldo: de la API al dominio y al revés. */
import type { CanalCodigo, CodigoEnviado, CompraMinima, DatosPapel, DatosPremio, Departamento, FacturaLeida, LugarVenta, Municipio, NuevaPolizaRespaldo, NuevoPremioCombo, PlanPremios, PremioCombo, Respaldo } from '../tipos';
import type * as C from './contrato';
import { instante } from './fechas';
import { nombrePropio } from '../lugar';

/** Los datos sueltos que el dominio guarda: textos y números. */
export function datosPlanos(datos: Record<string, unknown> | null | undefined): Record<string, string | number> | undefined {
  const planos = Object.fromEntries(Object.entries(datos ?? {}).filter((x): x is [string, string | number] => typeof x[1] === 'string' || typeof x[1] === 'number'));
  return Object.keys(planos).length ? planos : undefined;
}

/** Lo que se leyó de la factura; nada si nadie la leyó o no se pudo. */
export function facturaDesdeApi(l: C.LecturaFactura | null | undefined): FacturaLeida | undefined {
  if (!l || l.motivo) return undefined;
  const { numero, fecha, vendedor, total, serial, motor } = l;
  return {
    ...(numero ? { numero } : {}),
    ...(fecha ? { fecha } : {}),
    ...(vendedor ? { vendedor } : {}),
    ...(total !== null ? { total } : {}),
    ...(serial ? { serial } : {}),
    ...(motor ? { motor } : {}),
    revisiones: l.revisiones.map((r) => ({ clave: r.clave as FacturaLeida['revisiones'][number]['clave'], estado: r.estado })),
  };
}

/** Lo escrito de un papel: también las casillas y las listas («qué cubre»). */
function datosPapel(datos: Record<string, unknown> | null | undefined): DatosPapel | undefined {
  const sirve = (v: unknown): v is DatosPapel[string] => ['string', 'number', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.every((x) => typeof x === 'string'));
  const propios = Object.fromEntries(Object.entries(datos ?? {}).filter((x): x is [string, DatosPapel[string]] => sirve(x[1])));
  return Object.keys(propios).length ? propios : undefined;
}

/** Lo propio de cada premio, sin los campos que el servidor manda en `null`. */
function datosPremio(datos: Record<string, unknown> | null | undefined): DatosPremio | undefined {
  const propios = Object.fromEntries(Object.entries(datos ?? {}).filter(([, v]) => v !== null && v !== undefined));
  return Object.keys(propios).length ? (propios as DatosPremio) : undefined;
}

export function premioDesdeApi(p: C.PremioPlan): PremioCombo {
  const propios = datosPremio(p.datos);
  return {
    id: p.id,
    orden: p.orden,
    nombre: p.nombre ?? '',
    ...(p.detalle ? { detalle: p.detalle } : {}),
    categoria: p.categoria ?? '',
    valor: p.valor ?? 0,
    ...(p.descripcion ? { descripcion: p.descripcion } : {}),
    ...(propios ? { datos: propios } : {}),
    tipo: p.tipo,
    fotosRef: p.fotos,
    pruebas: p.papeles.map((x) => {
      const datos = datosPapel(x.datos);
      const leida = facturaDesdeApi(x.lectura);
      return {
        tipo: x.tipo as PremioCombo['pruebas'][number]['tipo'],
        nombre: x.nombre,
        lista: x.listo,
        ...(x.archivo_ref ? { archivo: x.archivo_ref } : {}),
        ...(datos ? { datos } : {}),
        ...(leida ? { leida } : {}),
      };
    }),
    pruebasTexto: p.papeles_texto,
    listo: p.listo,
    estado: p.estado === 'por_revisar' ? 'por revisar' : p.estado,
    ...(p.observacion ? { observacion: p.observacion } : p.motivos.length ? { observacion: p.motivos.join(' ') } : {}),
    puedeEditar: p.puede_editar,
    plazoDias: p.plazo_dias,
  };
}

export function planDesdeApi(p: C.PlanPremios): PlanPremios {
  const g = p.gastos;
  return {
    esCombo: p.es_combo,
    ...(p.nombre ? { nombre: p.nombre } : {}),
    minimo: p.minimo,
    maximo: p.maximo,
    suma: p.suma,
    ...(p.suma_texto ? { sumaTexto: p.suma_texto } : {}),
    listosTexto: p.listos_texto,
    premios: p.premios.map(premioDesdeApi),
    gastos: {
      ...(g.quien_paga ? { quienPaga: g.quien_paga } : {}),
      impuesto: g.impuesto,
      ...(g.texto ? { texto: g.texto } : {}),
      nota: g.nota,
    },
    arreglos: p.arreglos.map((a) => ({ clave: a.clave, texto: a.texto, valor: a.valor })),
  };
}

/** Lo escrito de un premio → `PremioPlanEntrada`. Solo van los campos que cambian. */
export function entradaPremio(p: NuevoPremioCombo): C.PremioPlanEntrada {
  return {
    ...(p.nombre !== undefined ? { nombre: p.nombre || null } : {}),
    ...(p.categoria !== undefined ? { categoria: p.categoria || null } : {}),
    ...(p.descripcion !== undefined ? { descripcion: p.descripcion || null } : {}),
    ...(p.valor !== undefined ? { valor: p.valor || null } : {}),
    ...(p.fotosRef ? { fotos: p.fotosRef } : {}),
    ...(p.datos ? { datos: p.datos as C.DatosPremioEntrada } : {}),
  };
}

export function compraMinimaDesdeApi(c: C.CompraMinimaSalida): CompraMinima {
  return {
    cantidad: c.cantidad,
    maximo: c.maximo,
    ...(c.pago_minimo !== null ? { pagoMinimo: c.pago_minimo } : {}),
    texto: c.texto,
    ...(c.mensaje ? { mensaje: c.mensaje } : {}),
  };
}

export function lugarDesdeApi(l: C.LugarSalida): LugarVenta {
  return { tipo: l.tipo, codigos: l.codigos, texto: l.texto, ...(l.lugares.length ? { lugares: l.lugares } : {}) };
}

/** `GET /rifador/rifas/{codigo}/respaldo`. El contrato no detalla la forma: se escribe aquí la que devuelve. */
export interface RespaldoApi {
  rifa_codigo: string;
  nombre: string;
  codigo: string;
  estado: string;
  estado_texto: string;
  aviso: string;
  costo_texto: string;
  cubre_hasta: number;
  dias_entrega: number;
  compromiso: { texto: string; firmante: string | null; firmado_en: string | null };
  cumple?: 'poliza' | 'respaldo' | null;
  tope: { valor?: number; superado: boolean; texto: string | null; pedido_en?: string | null };
  poliza?: { aseguradora: string; numero: string; valor_asegurado: number; vigente_hasta: string; documento_ref: string; estado: string } | null;
  enlace?: string | null;
  acciones: { firmar: boolean; hablar_con_clover?: boolean; subir_poliza?: boolean };
}

const ESTADO_POLIZA: Record<string, string> = { en_revision: 'En revisión', aceptada: 'Aceptada', rechazada: 'Rechazada' };

export function respaldoDesdeApi(r: RespaldoApi): Respaldo {
  const firmado = instante(r.compromiso.firmado_en);
  const pedido = instante(r.tope.pedido_en ?? null);
  return {
    rifaId: r.rifa_codigo,
    nombre: r.nombre,
    codigo: r.codigo,
    estado: r.estado,
    estadoTexto: r.estado_texto,
    aviso: r.aviso,
    costoTexto: r.costo_texto,
    cubreHasta: r.cubre_hasta,
    diasEntrega: r.dias_entrega,
    compromiso: {
      texto: r.compromiso.texto,
      ...(r.compromiso.firmante ? { firmante: r.compromiso.firmante } : {}),
      ...(firmado ? { firmado } : {}),
    },
    puedeFirmar: r.acciones.firmar,
    topeSuperado: r.tope.superado,
    ...(r.tope.texto ? { topeTexto: r.tope.texto } : {}),
    ...(r.tope.valor ? { tope: r.tope.valor } : {}),
    ...(pedido ? { topePedido: pedido } : {}),
    ...(r.cumple ? { cumple: r.cumple } : {}),
    ...(r.poliza
      ? {
          poliza: {
            aseguradora: r.poliza.aseguradora,
            numero: r.poliza.numero,
            valorAsegurado: r.poliza.valor_asegurado,
            vigenteHasta: r.poliza.vigente_hasta.slice(0, 10),
            documentoRef: r.poliza.documento_ref,
            estado: ESTADO_POLIZA[r.poliza.estado] ?? r.poliza.estado,
          },
        }
      : {}),
    puedeSubirPoliza: r.acciones.subir_poliza ?? false,
    puedePedirTope: r.acciones.hablar_con_clover ?? false,
    ...(r.enlace ? { enlace: r.enlace } : {}),
  };
}

export const polizaParaApi = (p: NuevaPolizaRespaldo) => ({
  aseguradora: p.aseguradora,
  numero: p.numero,
  valor_asegurado: p.valorAsegurado,
  vigente_hasta: p.vigenteHasta,
  documento_ref: p.documentoRef,
});

/** `POST /rifador/cuenta-bancaria/codigo` y `POST …/respaldo/codigo`. */
export interface CodigoApi {
  canal?: string;
  destino: string;
  otros_canales?: string[];
  cifras?: number;
  vence_en?: string;
  reenviar_en_segundos?: number;
}

const canalDesdeApi = (c: string): CanalCodigo => (c === 'celular' || c === 'sms' ? 'celular' : 'correo');

export function codigoDesdeApi(c: CodigoApi): CodigoEnviado {
  const vence = instante(c.vence_en ?? null);
  return {
    enviadoA: c.destino,
    ...(c.canal ? { canal: canalDesdeApi(c.canal) } : {}),
    ...(c.otros_canales ? { otrosCanales: c.otros_canales.map(canalDesdeApi) } : {}),
    ...(c.cifras ? { cifras: c.cifras } : {}),
    ...(c.reenviar_en_segundos !== undefined ? { segundosParaReenviar: c.reenviar_en_segundos } : {}),
    ...(vence ? { vence } : {}),
  };
}

export const municipioDesdeApi = (m: C.MunicipioSalida): Municipio => ({ codigo: m.codigo, nombre: nombrePropio(m.nombre), departamentoCodigo: m.departamento_codigo, departamento: nombrePropio(m.departamento) });
export const departamentoDesdeApi = (d: C.DepartamentoSalida): Departamento => ({ codigo: d.codigo, nombre: nombrePropio(d.nombre), municipios: d.municipios });
