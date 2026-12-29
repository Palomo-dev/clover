/**
 * A12 Fiscalización: franja, filtros, tablas de las pestañas y ficha de una rifa. Solo lectura:
 * ninguna pieza ofrece una acción que cambie datos.
 */
import { Acciones, Cifra, Datos, Detalle, PestanasPanel, Pliegue, SeccionDetalle, type FilaDatos } from "@clover/ui-web";
import type { ReactNode } from "react";
import type { Loteria } from "@/datos/tipos/comun";
import type {
  ComprobanteFiscal, DatosComprador, EstadoNumero, FichaFiscal, FilaFiscalDerechos, FilaFiscalResultado, FilaFiscalRifa, FilaFiscalVenta,
  ResumenFiscalizacion, TipoComprobante, TotalesFiscales, UsuarioBreve,
} from "@/datos/tipos/dinero";
import { ESTADO_NUMERO, ETIQUETA_DESEMBOLSO, ORDEN_ESTADO_NUMERO, TEXTO_COMPROBANTE, TEXTO_GENERO, TEXTO_TIPO_DOCUMENTO } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";
import { ColaVacia } from "@/locales/estados";
import { boleto, fechaHora, NOMBRE_LOTERIA, numero, pesos, porcentaje } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { BotonEnlace, Cola, EnlaceQuieto, Fila, Herramientas, type Filtro } from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { EtiquetaNivel } from "@/locales/operacion/documentos";
import { Flecha } from "@/locales/operacion/sorteos";
import { dia, pesosConSigno } from "@/locales/dinero/piezas";
import { BotonDescarga } from "./BotonDescarga";
import { CamposFechas } from "./CamposFechas";
import {
  aDia, PESTANAS_FISCAL, PESTANAS_TRANSPARENCIA, plano, puestosFiscal, TEXTO_PESTANA_FISCAL, TEXTO_PESTANA_TRANSPARENCIA, urlLista, type FiltroPuesto,
  type FiltrosFiscalUrl, type PestanaFiscal,
} from "./filtros";
import { BarraFiltros, DialogoFiltros, Dos, EnlaceTabla, ESTADOS_FILTRO_FISCAL, EtiquetaEstadoRifa, ListaFiltro, textoEstadoRifa } from "./piezas";

/** La autoridad que consulta. Hoy todas las rifas del panel las autoriza Coljuegos. */
export const AUTORIDAD = "Coljuegos";
/** Pie de todo detalle: abrirlo ya quedó registrado. */
export const CONSULTA_REGISTRADA = "Tu consulta queda en la bitácora.";

const LOTERIAS: Loteria[] = ["medellin", "manizales", "bogota", "boyaca"];

/** A-10: «V 640 · D 360» con los estados que no están en cero, en el orden de la norma. */
export function resumenNumeros(n: Record<EstadoNumero, number>): string {
  return ORDEN_ESTADO_NUMERO.filter((e) => (n[e] ?? 0) > 0).map((e) => `${ESTADO_NUMERO[e].codigo} ${numero(n[e])}`).join(" · ");
}
/** Lo mismo con las palabras: «Vendida: 640 · Disponible: 360». */
export function tituloNumeros(n: Record<EstadoNumero, number>): string {
  return ORDEN_ESTADO_NUMERO.filter((e) => (n[e] ?? 0) > 0).map((e) => `${ESTADO_NUMERO[e].texto}: ${numero(n[e])}`).join(" · ");
}

// ───────────────────────────── Marco ─────────────────────────────

/** Franja fija de solo lectura: Pino para la autoridad, Menta cuando la mira el equipo. */
export function FranjaFiscal({ equipo, exporta }: { equipo: boolean; exporta: boolean }) {
  return (
    <div className={`pn-franja${equipo ? " is-equipo" : ""}`}>
      <Icono nombre="ojo" tam={20} />
      <p>
        <b>Vista de la autoridad · Solo lectura</b>
        <span className="pn-ct-franja">
          {exporta
            ? "Puedes consultar, filtrar, ver comprobantes y exportar. Nada cambia datos. Tus consultas y exportaciones quedan en la bitácora."
            : "Puedes consultar, filtrar y ver comprobantes. Nada cambia datos. Tus consultas quedan en la bitácora."}
        </span>
      </p>
    </div>
  );
}

/** Al lado del título: de quién es la vista. */
export function MarcaFiscal({ equipo }: { equipo: boolean }) {
  return equipo ? (
    <span className="cl-etiqueta cl-etiqueta--neutra">
      <Icono nombre="ojo" tam={16} />
      Así lo ve cada autoridad
    </span>
  ) : (
    <span className="cl-etiqueta cl-etiqueta--exito">
      <Icono nombre="banco" tam={16} />
      {AUTORIDAD}
    </span>
  );
}

/** Las ocho vistas dentro de la página, para el equipo: su menú solo tiene «Fiscalización». */
export function PestanasEquipo({ actual }: { actual: string }) {
  const todas: [string, string][] = [
    ...PESTANAS_FISCAL.map((x): [string, string] => [x, TEXTO_PESTANA_FISCAL[x]]),
    ...PESTANAS_TRANSPARENCIA.map((x): [string, string] => [x, TEXTO_PESTANA_TRANSPARENCIA[x]]),
  ];
  return (
    <PestanasPanel
      etiqueta="Pestañas de fiscalización"
      activa={actual}
      comoEnlace={EnlaceQuieto}
      pestanas={todas.map(([clave, etiqueta]) => ({ clave, etiqueta, href: `/fiscalizacion/${clave}` }))}
    />
  );
}

/** Los totales de lo que autoriza la entidad, arriba de la tabla de rifas. */
export function CifrasFiscales({ r, derechos, sorteos, conActa }: { r: ResumenFiscalizacion; derechos: number; sorteos: number; conActa: number }) {
  const actas = sorteos === 0 ? "Todavía ninguno" : conActa === sorteos ? "Todos con acta" : `${numero(conActa)} con acta`;
  return (
    <div className="pn-cifras pn-ct-cifras">
      <Cifra etiqueta="Rifas autorizadas" valor={numero(r.rifasAutorizadas)} detalle={`Por ${AUTORIDAD}`} />
      <Cifra etiqueta="Vendido" valor={pesos(r.ventas)} detalle="Todas las rifas" />
      <Cifra etiqueta="Derechos pagados" valor={pesos(r.derechosPagados)} detalle={`${porcentaje(derechos)} de lo emitido`} />
      <Cifra className="pn-cifra-menta" etiqueta="Sorteos realizados" valor={numero(sorteos)} detalle={actas} />
    </div>
  );
}

// ───────────────────────────── Filtros ─────────────────────────────

type Rifador = { id: string; nombre: string };

const opcionesLoteria = LOTERIAS.map((l) => ({ valor: l as string, texto: NOMBRE_LOTERIA[l] }));
const opcionesEstado = ESTADOS_FILTRO_FISCAL.map((e) => ({ valor: e as string, texto: textoEstadoRifa(e) }));
const opcionesRifador = (rifadores: Rifador[]) => rifadores.map((r) => ({ valor: r.id, texto: r.nombre }));

function puestosDe(ruta: string, p: Parametros, f: FiltrosFiscalUrl, rifadores: Rifador[]): FiltroPuesto[] {
  const x = f.filtro;
  const rifador = rifadores.find((r) => r.id === x.rifador)?.nombre;
  return puestosFiscal(ruta, p, x, {
    ...(x.loteria ? { loteria: NOMBRE_LOTERIA[x.loteria] } : {}),
    ...(x.estado ? { estado: textoEstadoRifa(x.estado) } : {}),
    ...(rifador ? { rifador } : {}),
  });
}

export function BarraFiscal({ ruta, parametros, f, rifadores }: { ruta: string; parametros: Parametros; f: FiltrosFiscalUrl; rifadores: Rifador[] }) {
  return (
    <BarraFiltros
      ruta={ruta}
      parametros={plano(parametros, ["comprobante", "desde_ficha"])}
      buscar="Rifa o número de autorización"
      conservar={["desde", "hasta", "loteria", "estado", "rifador"]}
      botones={[{ texto: `${aDia(f.filtro.desde)} – ${aDia(f.filtro.hasta)}`, icono: "fecha" }, { texto: "Lotería" }, { texto: "Estado" }, { texto: "Rifador" }]}
      puestos={puestosDe(ruta, parametros, f, rifadores)}
    />
  );
}

export function FiltrosFiscal({ ruta, parametros, f, rifadores }: { ruta: string; parametros: Parametros; f: FiltrosFiscalUrl; rifadores: Rifador[] }) {
  const x = f.filtro;
  return (
    <DialogoFiltros ruta={ruta} parametros={parametros} conservar={["q"]} hrefLimpiar={ruta} textoVer="Ver las rifas">
      <div>
        <CamposFechas desde={x.desde} hasta={x.hasta} idBase="filtros" />
        <p className="cl-campo__ayuda pn-ct-ayuda">Entran las rifas creadas antes de «Hasta» que se sortean después de «Desde».</p>
      </div>
      <div className="pn-rejilla-2">
        <ListaFiltro nombre="loteria" etiqueta="Lotería" todas="Todas" valor={x.loteria ?? ""} opciones={opcionesLoteria} />
        <ListaFiltro nombre="estado" etiqueta="Estado" todas="Todos" valor={x.estado ?? ""} opciones={opcionesEstado} />
        <ListaFiltro nombre="rifador" etiqueta="Rifador" todas="Todos" valor={x.rifador ?? ""} opciones={opcionesRifador(rifadores)} />
      </div>
    </DialogoFiltros>
  );
}

// ───────────────────────────── Cola, con una ficha abierta ─────────────────────────────

/** Lo que cada pestaña muestra de una rifa en la cola angosta. */
export interface FilaFicha {
  id: string;
  nombre: string;
  detalle: string;
  dato: string;
  datoDetalle: string;
}

export const ROTULOS: Record<Exclude<PestanaFiscal, "bitacora">, readonly [string, string]> = {
  rifas: ["Rifa", "Emitido"],
  ventas: ["Rifa", "Vendido"],
  resultados: ["Rifa", "Premio mayor"],
  derechos: ["Rifa", "Derechos"],
};

const deRifa = (r: { id: string; nombre: string; rifador: string }) => ({ id: r.id, nombre: r.nombre, detalle: `${r.id} · ${r.rifador}` });
export const colaRifas = (l: FilaFiscalRifa[]): FilaFicha[] => l.map((f) => ({ ...deRifa(f.rifa), dato: pesos(f.totalEmitido), datoDetalle: textoEstadoRifa(f.estado) }));
export const colaVentas = (l: FilaFiscalVenta[]): FilaFicha[] =>
  l.map((f) => ({ ...deRifa(f.rifa), dato: pesos(f.valor), datoDetalle: f.estado === "conciliado" ? "Conciliado" : "Con diferencia" }));
export const colaResultados = (l: FilaFiscalResultado[]): FilaFicha[] =>
  l.map((f) => ({ ...deRifa(f.rifa), dato: f.premioMayor ?? "—", datoDetalle: f.premioMayor ? textoEstadoRifa(f.estado) : "Por confirmar" }));
export const colaDerechos = (l: FilaFiscalDerechos[]): FilaFicha[] =>
  l.map((f) => ({ ...deRifa(f.rifa), dato: pesos(f.derechos), datoDetalle: f.girado ? "Girados" : f.pagado ? "Pagados" : "Sin pagar" }));

export function ColaFiscal({
  pestana,
  filas,
  total,
  pagina,
  porPagina,
  ruta,
  parametros,
  elegido,
  rifadores,
}: {
  pestana: Exclude<PestanaFiscal, "bitacora">;
  filas: FilaFicha[];
  total: number;
  pagina: number;
  porPagina: number;
  ruta: string;
  parametros: Parametros;
  elegido: string;
  rifadores: Rifador[];
}) {
  const p = plano(parametros, ["comprobante", "desde_ficha"]);
  const filtros: Filtro[] = [
    { nombre: "loteria", etiqueta: "Lotería", opciones: opcionesLoteria },
    { nombre: "estado", etiqueta: "Estado", opciones: opcionesEstado },
    { nombre: "rifador", etiqueta: "Rifador", opciones: opcionesRifador(rifadores) },
  ];
  return (
    <Cola
      etiqueta={TEXTO_PESTANA_FISCAL[pestana]}
      ruta={ruta}
      parametros={p}
      herramientas={<Herramientas ruta={ruta} parametros={p} buscar="Rifa o autorización" filtros={filtros} conservar={["desde", "hasta"]} />}
      rotulos={ROTULOS[pestana]}
      total={total}
      pagina={pagina}
      porPagina={porPagina}
      vacia={<ColaVacia icono="buscar" titulo="Ninguna rifa coincide" texto={`Solo aparecen las rifas que autoriza ${AUTORIDAD}.`} />}
    >
      {filas.map((f) => (
        <Fila
          key={f.id}
          href={urlLista(ruta, p, { id: f.id, accion: undefined })}
          elegida={f.id === elegido}
          titulo={f.nombre}
          detalle={f.detalle}
          dato={f.dato}
          datoDetalle={f.datoDetalle}
        />
      ))}
    </Cola>
  );
}

// ───────────────────────────── Tablas ─────────────────────────────

interface PropsTabla<T> {
  filas: T[];
  ruta: string;
  parametros: Parametros;
}

const abrir = (ruta: string, p: Parametros, id: string) => urlLista(ruta, plano(p, ["accion", "comprobante", "desde_ficha"]), { id });

function CeldaRifa({ rifa, detalle, ruta, parametros }: { rifa: { id: string; nombre: string }; detalle?: string; ruta: string; parametros: Parametros }) {
  return (
    <td>
      <EnlaceTabla href={abrir(ruta, parametros, rifa.id)} etiqueta={`Ver la ficha de ${rifa.nombre}, ${rifa.id}`}>
        <span className="cl-tabla__principal">{rifa.nombre}</span>
      </EnlaceTabla>
      <span className="cl-tabla__sub">{detalle ?? rifa.id}</span>
    </td>
  );
}

const celdaSorteo = (r: { sorteo: string; loteria: Loteria }) => (
  <td>
    <Dos principal={fechaHora(r.sorteo)} detalle={NOMBRE_LOTERIA[r.loteria]} />
  </td>
);

/** Rifa · Sorteo · Total emitido · Vendidos · Estado. */
export function TablaRifas({ filas, ruta, parametros }: PropsTabla<FilaFiscalRifa>) {
  return (
    <table className="cl-tabla pn-ct-fiscal is-rifas">
      <caption className="cl-oculto">Rifas autorizadas</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col">Sorteo</th>
          <th scope="col" className="cl-tabla__num">
            Total emitido
          </th>
          <th scope="col">Vendidos</th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id}>
            <CeldaRifa rifa={f.rifa} detalle={`${f.rifa.id} · ${f.rifa.rifador}`} ruta={ruta} parametros={parametros} />
            {celdaSorteo(f.rifa)}
            <td className="cl-tabla__num">{pesos(f.totalEmitido)}</td>
            <td>
              {numero(f.vendidos)} de {numero(f.boletos)}
              {f.numeros && resumenNumeros(f.numeros) && <span className="cl-oculto"> · {tituloNumeros(f.numeros)}</span>}
            </td>
            <td>
              <EtiquetaEstadoRifa estado={f.estado} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rifa · Boletos · Vendido · Pasarela · Diferencia · Estado, con «Total de esta página». */
export function TablaVentas({ filas, ruta, parametros, totales }: PropsTabla<FilaFiscalVenta> & { totales?: TotalesFiscales }) {
  return (
    <table className="cl-tabla pn-ct-fiscal is-ventas">
      <caption className="cl-oculto">Ventas por rifa: lo vendido en Clover frente a la pasarela</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col">Boletos</th>
          <th scope="col" className="cl-tabla__num">
            Vendido
          </th>
          <th scope="col" className="cl-tabla__num">
            Pasarela
          </th>
          <th scope="col" className="cl-tabla__num">
            Diferencia
          </th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id}>
            <CeldaRifa rifa={f.rifa} ruta={ruta} parametros={parametros} />
            <td>
              {numero(f.vendidos)} de {numero(f.boletos)}
            </td>
            <td className="cl-tabla__num">{pesos(f.valor)}</td>
            <td className="cl-tabla__num">{pesos(f.pasarela)}</td>
            <td className={`cl-tabla__num${f.diferencia ? " pn-fuerte" : ""}`}>{pesosConSigno(f.diferencia)}</td>
            <td>
              {f.estado === "conciliado" ? (
                <span className="cl-etiqueta cl-etiqueta--exito">
                  <Icono nombre="check" tam={16} />
                  Conciliado
                </span>
              ) : (
                <span className="cl-etiqueta cl-etiqueta--activa">Con diferencia</span>
              )}
              {f.nota && <span className="cl-tabla__sub">{f.nota}</span>}
            </td>
          </tr>
        ))}
      </tbody>
      {totales && (
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>
              Total de esta página
            </th>
            <td className="cl-tabla__num">{pesos(totales.valor ?? 0)}</td>
            <td className="cl-tabla__num">{pesos(totales.pasarela ?? 0)}</td>
            <td className="cl-tabla__num">{pesosConSigno(totales.diferencia ?? 0)}</td>
            <td />
          </tr>
        </tfoot>
      )}
    </table>
  );
}

/** El premio mayor con las cifras que juegan resaltadas. */
export function PremioMayor({ mayor, cifras, grande = false }: { mayor: string; cifras: number; grande?: boolean }) {
  const n = Math.min(cifras, mayor.length);
  return (
    <span className={`pn-ct-mayor${grande ? " is-grande" : ""}`}>
      <span className="cl-oculto">{mayor}</span>
      <span aria-hidden="true">
        {mayor.slice(0, mayor.length - n)}
        <mark>{mayor.slice(mayor.length - n)}</mark>
      </span>
    </span>
  );
}

const verComprobante = (ruta: string, p: Parametros, id: string, tipo: TipoComprobante) =>
  urlLista(ruta, plano(p, ["accion", "desde_ficha"]), { id, comprobante: tipo });

/** Rifa · Sorteo · Premio mayor · Boleto ganador · Fuentes · Estado · acta. */
export function TablaResultados({ filas, ruta, parametros, boletosDe }: PropsTabla<FilaFiscalResultado> & { boletosDe: (id: string) => number }) {
  return (
    <table className="cl-tabla pn-ct-fiscal is-resultados">
      <caption className="cl-oculto">Resultados de los sorteos, del más reciente al más antiguo</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col">Sorteo</th>
          <th scope="col">Premio mayor</th>
          <th scope="col">Boleto ganador</th>
          <th scope="col">Fuentes</th>
          <th scope="col">Estado</th>
          <th scope="col">
            <span className="cl-oculto">Acta</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id}>
            <CeldaRifa rifa={f.rifa} ruta={ruta} parametros={parametros} />
            {celdaSorteo(f.rifa)}
            <td>{f.premioMayor ? <PremioMayor mayor={f.premioMayor} cifras={f.cifras} /> : "Por confirmar"}</td>
            <td>{f.boletoGanador !== undefined ? <span className="pn-boleto pn-ct-gana">{boleto(f.boletoGanador, boletosDe(f.rifa.id))}</span> : "—"}</td>
            <td>{f.fuentes} de 2</td>
            <td>
              <EtiquetaEstadoRifa estado={f.estado} />
            </td>
            <td className="pn-ct-ver">
              {f.actaDisponible ? (
                <BotonEnlace compacto href={verComprobante(ruta, parametros, f.rifa.id, "acta_resultado")} aria-label={`Ver el acta del resultado de ${f.rifa.id}`}>
                  Ver acta
                </BotonEnlace>
              ) : (
                <span className="pn-tenue">Sin acta todavía</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Rifa · Total emitido · Derechos · pagos · comprobante, con «Total de esta página». */
export function TablaDerechos({
  filas,
  ruta,
  parametros,
  totales,
  porcentajeDerechos,
}: PropsTabla<FilaFiscalDerechos> & { totales?: TotalesFiscales; porcentajeDerechos: number }) {
  return (
    <table className="cl-tabla pn-ct-fiscal is-derechos">
      <caption className="cl-oculto">Derechos de explotación por rifa</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col" className="cl-tabla__num">
            Total emitido
          </th>
          <th scope="col" className="cl-tabla__num">
            Derechos, {porcentaje(porcentajeDerechos)}
          </th>
          <th scope="col">Los pagó el rifador</th>
          <th scope="col">Se giraron</th>
          <th scope="col">
            <span className="cl-oculto">Comprobante</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id}>
            <CeldaRifa rifa={f.rifa} ruta={ruta} parametros={parametros} />
            <td className="cl-tabla__num">{pesos(f.totalEmitido)}</td>
            <td className="cl-tabla__num pn-fuerte">{pesos(f.derechos)}</td>
            <td>{f.pagado ? dia(f.pagado) : "—"}</td>
            <td>{f.girado ? dia(f.girado) : "—"}</td>
            <td className="pn-ct-ver">
              {f.comprobante ? (
                <BotonEnlace compacto href={verComprobante(ruta, parametros, f.rifa.id, "pago_derechos")} aria-label={`Ver el comprobante del pago de derechos de ${f.rifa.id}`}>
                  Ver comprobante
                </BotonEnlace>
              ) : (
                <span className="pn-tenue">Sin comprobante todavía</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
      {totales && (
        <tfoot>
          <tr>
            <th scope="row">Total de esta página</th>
            <td className="cl-tabla__num">{pesos(totales.totalEmitido ?? 0)}</td>
            <td className="cl-tabla__num">{pesos(totales.derechos ?? 0)}</td>
            <td colSpan={3} />
          </tr>
        </tfoot>
      )}
    </table>
  );
}

// ───────────────────────────── Ficha ─────────────────────────────

const ICONO_COMPROBANTE: Record<TipoComprobante, NombreIcono> = {
  resolucion: "autorizacion",
  poliza: "poliza",
  factura: "factura",
  pago_derechos: "derechos-pagados",
  giro_operador: "banco",
  reporte_previo: "documento",
  acta_resultado: "sorteo",
  acta_entrega: "entregas",
  declaracion: "documento",
};

/** A-10: los seis estados de los números de la norma, con su código y cantidad (también los que están en 0). */
export function NumerosPorEstado({ numeros }: { numeros: Record<EstadoNumero, number> }) {
  return (
    <Datos
      filas={ORDEN_ESTADO_NUMERO.map((e) => ({ etiqueta: `${ESTADO_NUMERO[e].texto} (${ESTADO_NUMERO[e].codigo})`, valor: numero(numeros[e] ?? 0) }))}
    />
  );
}

const unir = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(" ");
const conLugar = (fechaIso: string | undefined, lugar: string | undefined) => [fechaIso && dia(fechaIso), lugar].filter(Boolean).join(" · ") || "—";

/**
 * A-05: registro del jugador ganador. El documento llega enmascarado («•••• 5530») y la
 * dirección nunca se muestra: solo si está registrada.
 */
export function SeccionGanador({ usuario, datos, entrega }: { usuario: UsuarioBreve; datos?: DatosComprador; entrega?: FichaFiscal["entrega"] }) {
  const filas: FilaDatos[] = datos
    ? [
        { etiqueta: "Nombres", valor: unir(datos.primerNombre, datos.segundoNombre) },
        { etiqueta: "Apellidos", valor: unir(datos.primerApellido, datos.segundoApellido) },
        { etiqueta: "Género", valor: datos.genero ? TEXTO_GENERO[datos.genero] : "—" },
        { etiqueta: TEXTO_TIPO_DOCUMENTO[datos.tipoDocumento], valor: datos.documento },
        { etiqueta: "Expedición", valor: conLugar(datos.fechaExpedicion, datos.lugarExpedicion) },
        { etiqueta: "Nacimiento", valor: conLugar(datos.fechaNacimiento, datos.lugarNacimiento) },
        { etiqueta: "Residencia", valor: [datos.municipio, datos.departamento].filter(Boolean).join(", ") || "—" },
        { etiqueta: "Dirección", valor: datos.direccionRegistrada ? "Registrada" : "No registrada" },
      ]
    : [];
  if (entrega) {
    filas.push({ etiqueta: "Entrega", valor: entrega.cerrada ? `Cerrada ${fechaHora(entrega.cerrada)}` : entrega.acta ? `Acta firmada ${dia(entrega.acta)}` : "Pendiente" });
  }
  return (
    <SeccionDetalle titulo="Ganador" accion={<span className="pn-tenue">{`${usuario.alias} · ${usuario.id}`}</span>}>
      {!datos && <p className="pn-ct-falta">Quien ganó todavía no completó su registro.</p>}
      {filas.length > 0 && <Datos filas={filas} />}
    </SeccionDetalle>
  );
}

/** Cuántos se vendieron, con su barra. */
function BarraVendidos({ vendidos, boletos }: { vendidos: number; boletos: number }) {
  return <progress className="pn-ct-vendidos" value={vendidos} max={boletos} aria-label={`Vendidos ${numero(vendidos)} de ${numero(boletos)}`} />;
}

function Comprobantes({ lista, href }: { lista: ComprobanteFiscal[]; href: (t: TipoComprobante) => string }) {
  return (
    <ul role="list" className="cl-documentos">
      {lista.map((c) => (
        <li key={c.tipo}>
          <Icono nombre={ICONO_COMPROBANTE[c.tipo]} tam={20} />
          <span className="cl-documentos__nombre">
            {TEXTO_COMPROBANTE[c.tipo]}
            <span> · {c.fecha ? dia(c.fecha) : "todavía no existe"}</span>
          </span>
          {c.disponible && (
            <BotonEnlace compacto href={href(c.tipo)} aria-label={`Ver ${TEXTO_COMPROBANTE[c.tipo].toLowerCase()}`}>
              Ver
            </BotonEnlace>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Ficha completa de una rifa (A12 §5): autorización, boletos, resultado, ganador, derechos, liquidación y documentos. */
export function FichaRifa({
  f,
  hrefCerrar,
  hrefComprobante,
  hrefExportar,
}: {
  f: FichaFiscal;
  hrefCerrar: string;
  hrefComprobante: (t: TipoComprobante) => string;
  /** Solo con permiso de exportar. */
  hrefExportar?: string;
}) {
  const l = f.legales;
  const q = f.liquidacion;
  const desembolso = f.desembolso ? `${ETIQUETA_DESEMBOLSO[f.desembolso.estado].texto}${f.desembolso.estado === "aprobacion_1" ? " · pendiente" : ""}` : "Sin pedir";
  return (
    <Detalle
      estado={
        <>
          <EtiquetaEstadoRifa estado={f.estado} />
          <EtiquetaNivel />
          <EnlaceQuieto className="cl-btn-icono pn-cerrar" href={hrefCerrar} aria-label="Cerrar la ficha">
            <Icono nombre="cerrar" tam={16} />
          </EnlaceQuieto>
        </>
      }
      inicio={<MiniPremio nombre={f.rifa.nombre} lado={64} />}
      titulo={f.rifa.nombre}
      referencia={`${f.rifa.id} · ${f.rifa.rifador} · NIT ${f.nit}`}
      acciones={
        <Acciones responsable={CONSULTA_REGISTRADA}>
          {hrefExportar && (
            <BotonDescarga href={hrefExportar} clase="cl-btn">
              Exportar ficha
            </BotonDescarga>
          )}
        </Acciones>
      }
    >
      <SeccionDetalle titulo={f.verificada ? "Datos de la rifa" : "Autorización"}>
        <Datos
          filas={[
            ...(f.verificada
              ? [{ etiqueta: "Nivel", valor: "Verificada por Clover" }]
              : [
                  { etiqueta: "Número", valor: l.autorizacion || "—" },
                  { etiqueta: "Autoridad", valor: AUTORIDAD },
                ]),
            { etiqueta: "Lotería", valor: (NOMBRE_LOTERIA[f.rifa.loteria] ?? "Número al azar").replace("Lotería de ", "") },
            { etiqueta: "Sorteo", valor: fechaHora(f.rifa.sorteo) },
            ...(l.polizaHasta ? [{ etiqueta: "Póliza", valor: `Hasta el ${dia(l.polizaHasta)}` }] : []),
            { etiqueta: "Boletos", valor: `${numero(l.boletos)} × ${pesos(l.precio)}` },
            { etiqueta: "Total emitido", valor: pesos(l.totalEmitido) },
            { etiqueta: "Premio", valor: `${pesos(l.premio)} · ${porcentaje(l.premioPorcentaje, 2)}` },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Boletos">
        <BarraVendidos vendidos={f.ventas.vendidos} boletos={l.boletos} />
        <Datos
          filas={[
            { etiqueta: "Vendidos", valor: `${numero(f.ventas.vendidos)} de ${numero(l.boletos)}` },
            { etiqueta: "Sin vender", valor: numero(l.boletos - f.ventas.vendidos) },
            { etiqueta: "Boleto ganador", valor: f.resultado ? boleto(f.resultado.boleto, l.boletos) : "—" },
          ]}
        />
        {f.numeros && (
          <Pliegue className="pn-ct-numeros" titulo="Números por estado" detalle={resumenNumeros(f.numeros)} icono={null}>
            <NumerosPorEstado numeros={f.numeros} />
          </Pliegue>
        )}
      </SeccionDetalle>
      <SeccionDetalle titulo="Resultado">
        {f.resultado ? (
          <Resultado mayor={f.resultado.premioMayor} cifras={f.resultado.cifras} ganador={boleto(f.resultado.boleto, l.boletos)}>
            <span>Confirmado</span>
            <b>{fechaHora(f.resultado.confirmado)}</b>
            <span>{f.resultado.fuentes} de 2 fuentes</span>
          </Resultado>
        ) : (
          <p className="pn-ct-falta">Todavía no hay resultado confirmado.</p>
        )}
      </SeccionDetalle>
      {f.premios && (
        <SeccionDetalle titulo={`Los ${f.premios.length} premios`}>
          <Datos filas={f.premios.map((x) => ({ etiqueta: x.nombre, valor: pesos(x.valor), ...(x.entrega ? { nota: x.entrega } : {}) }))} />
        </SeccionDetalle>
      )}
      {f.ganador && (
        <SeccionGanador usuario={f.ganador.usuario} {...(f.ganador.datos ? { datos: f.ganador.datos } : {})} {...(f.entrega ? { entrega: f.entrega } : {})} />
      )}
      <SeccionDetalle titulo="Derechos">
        <Datos
          filas={[
            { etiqueta: `Derechos, ${porcentaje(f.derechos.porcentaje)}`, valor: pesos(f.derechos.valor) },
            { etiqueta: "Pagados", valor: f.derechos.pagados ? dia(f.derechos.pagados) : "—" },
            { etiqueta: "Girados", valor: f.derechos.girados ? dia(f.derechos.girados) : "—" },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Liquidación">
        <Datos
          filas={[
            ...(q
              ? [
                  { etiqueta: "Vendido", valor: pesos(q.vendido) },
                  { etiqueta: `Comisión de Clover, ${porcentaje(q.comisionPorcentaje)}`, valor: `− ${pesos(q.comision)}` },
                  { etiqueta: `Pasarela, ${porcentaje(q.pasarelaPorcentaje)}`, valor: `− ${pesos(q.pasarela)}` },
                  { etiqueta: "Neto para el rifador", valor: pesos(q.neto) },
                  { etiqueta: "Desembolso", valor: desembolso },
                ]
              : [{ etiqueta: "Liquidación", valor: "Todavía no se calcula" }]),
            {
              etiqueta: "Conciliación",
              valor: f.ventas.estado === "conciliado" ? "Sin diferencias" : "Con diferencia",
              nota: `La pasarela recibió ${pesos(f.ventas.pasarela)}`,
            },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Documentos">
        <Comprobantes lista={f.comprobantes} href={hrefComprobante} />
      </SeccionDetalle>
    </Detalle>
  );
}

/** Premio mayor → boleto ganador y, a la derecha, cuándo se confirmó. */
export function Resultado({ mayor, cifras, ganador, children }: { mayor: string; cifras: number; ganador: string; children?: ReactNode }) {
  return (
    <div className="pn-ct-resultado">
      <div>
        <span className="pn-etiqueta">Premio mayor</span>
        <PremioMayor mayor={mayor} cifras={cifras} grande />
      </div>
      <Flecha />
      <div>
        <span className="pn-etiqueta">Boleto ganador</span>
        <span className="pn-boleto pn-boleto--gana">{ganador}</span>
      </div>
      {children && <p>{children}</p>}
    </div>
  );
}
