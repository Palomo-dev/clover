/**
 * A12 Fiscalización: filtros, tablas de las pestañas y ficha de una rifa. Solo lectura:
 * ninguna pieza ofrece una acción que cambie datos (sin `cl-acciones`).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { Loteria } from "@/datos/tipos/comun";
import type {
  ComprobanteFiscal, DatosComprador, EstadoNumero, FichaFiscal, FilaFiscalDerechos, FilaFiscalResultado, FilaFiscalRifa, FilaFiscalVenta,
  TipoComprobante, TotalesFiscales, UsuarioBreve,
} from "@/datos/tipos/dinero";
import {
  ESTADO_NUMERO, ETIQUETA_DESEMBOLSO, ORDEN_ESTADO_NUMERO, TEXTO_COMPROBANTE, TEXTO_GENERO, TEXTO_TIPO_DOCUMENTO,
} from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";
import { EnlaceFila } from "@/locales/cola";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { boleto, fechaHora, NOMBRE_LOTERIA, numero, pesos, porcentaje } from "@/locales/formato";
import { pesosConSigno } from "@/locales/dinero/piezas";
import { ChipFiltro } from "./ChipFiltro";
import { CamposFechas } from "./CamposFechas";
import { aDia, urlLista, type FiltrosFiscalUrl } from "./filtros";
import { ESTADOS_FILTRO_FISCAL, EtiquetaEstadoRifa, textoEstadoRifa } from "./piezas";

const LOTERIAS: Loteria[] = ["medellin", "manizales", "bogota", "boyaca"];

/** A-10: «V 640 · D 360» con los estados que no están en cero, en el orden de la norma. */
export function resumenNumeros(n: Record<EstadoNumero, number>): string {
  return ORDEN_ESTADO_NUMERO.filter((e) => (n[e] ?? 0) > 0).map((e) => `${ESTADO_NUMERO[e].codigo} ${numero(n[e])}`).join(" · ");
}
/** Lo mismo con las palabras: «Vendida: 640 · Disponible: 360» (para el lector de pantalla). */
export function tituloNumeros(n: Record<EstadoNumero, number>): string {
  return ORDEN_ESTADO_NUMERO.filter((e) => (n[e] ?? 0) > 0).map((e) => `${ESTADO_NUMERO[e].texto}: ${numero(n[e])}`).join(" · ");
}
const corta = (l: Loteria) => NOMBRE_LOTERIA[l].replace("Lotería de ", "");
/** Fecha «AAAA-MM-DD» a «DD/MM/AAAA» sin pasar por zonas horarias. */
const dia = (f: string) => aDia(f);

// ───────────────────────────── Filtros ─────────────────────────────

export function FiltrosFiscal({
  ruta,
  f,
  rifadores,
  compacta = false,
}: {
  ruta: string;
  f: FiltrosFiscalUrl;
  rifadores: { id: string; nombre: string }[];
  /** Rifas: dentro de la cola (cl-panel-herramientas); las demás, a todo el ancho. */
  compacta?: boolean;
}) {
  const x = f.filtro;
  const rifador = rifadores.find((r) => r.id === x.rifador)?.nombre;
  const aplicar = (
    <button type="submit" className="cl-btn cl-btn--secundario px-g2-aplicar">
      Aplicar
    </button>
  );
  const radios = (nombre: string, opciones: [string, string][], actual: string | undefined, todas: string) => (
    <fieldset className="px-g2-opciones">
      <legend className="cl-campo__etiqueta">{nombre}</legend>
      {[["", todas] as [string, string], ...opciones].map(([v, t]) => (
        <label key={v || "todas"} className="cl-casilla">
          <input type="radio" name={nombre === "Lotería" ? "loteria" : nombre === "Estado" ? "estado" : "rifador"} value={v} defaultChecked={(actual ?? "") === v} />
          <span className="cl-casilla__texto">{t}</span>
        </label>
      ))}
    </fieldset>
  );
  return (
    <form
      method="get"
      action={ruta}
      role="search"
      aria-label="Filtros"
      className={compacta ? "cl-panel-herramientas px-g2-herramientas px-g2-compacta" : "px-g2-filtros"}
    >
      <label className={`cl-entrada${compacta ? " px-g2-flex" : ""}`}>
        <Icono nombre="buscar" />
        <span className="cl-oculto">Buscar</span>
        <input name="q" type="search" defaultValue={x.busqueda ?? ""} placeholder="Buscar por id, rifa o número de autorización" />
      </label>
      <ChipFiltro
        icono="fecha"
        etiqueta="Filtrar por fechas"
        texto={
          <>
            <span className="cl-oculto">Fechas: </span>
            <span className="cl-dato">
              {aDia(x.desde)} – {aDia(x.hasta)}
            </span>
          </>
        }
      >
        <CamposFechas desde={x.desde} hasta={x.hasta} idBase="fiscal-fechas" />
        <span className="cl-campo__ayuda">El periodo de cada rifa (de la creación al sorteo) se cruza con el rango.</span>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={`Lotería: ${x.loteria ? corta(x.loteria) : "Todas"}`} activo={!!x.loteria} etiqueta="Filtrar por lotería">
        {radios("Lotería", LOTERIAS.map((l) => [l, NOMBRE_LOTERIA[l]]), x.loteria, "Todas")}
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={`Estado: ${x.estado ? textoEstadoRifa(x.estado) : "Todos"}`} activo={!!x.estado} etiqueta="Filtrar por estado">
        {radios("Estado", ESTADOS_FILTRO_FISCAL.map((e) => [e, textoEstadoRifa(e)]), x.estado, "Todos")}
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={`Rifador: ${rifador ?? "Todos"}`} activo={!!x.rifador} etiqueta="Filtrar por rifador">
        {radios("Rifador", rifadores.map((r) => [r.id, r.nombre]), x.rifador, "Todos")}
        {aplicar}
      </ChipFiltro>
      <Link className="cl-btn cl-btn--texto" href={ruta}>
        Limpiar filtros
      </Link>
    </form>
  );
}

// ───────────────────────────── Tablas ─────────────────────────────

interface PropsTabla<T> {
  filas: T[];
  ruta: string;
  parametros: Parametros;
  elegido?: string;
}

const abrir = (ruta: string, p: Parametros, id: string) => urlLista(ruta, p, { id, accion: undefined, comprobante: undefined, desde_ficha: undefined });

/** Rifas (cola con ficha al lado): Rifa · Sorteo · Valor · Estado. */
export function TablaRifas({ filas, ruta, parametros, elegido }: PropsTabla<FilaFiscalRifa>) {
  return (
    <table className="cl-tabla px-g2-fija">
      <caption className="cl-oculto">Rifas autorizadas</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col" style={{ width: 156 }}>
            Sorteo
          </th>
          <th scope="col" className="cl-tabla__num" style={{ width: 136 }}>
            Valor
          </th>
          <th scope="col" style={{ width: 176 }}>
            Estado
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id} aria-selected={elegido === f.rifa.id ? true : undefined}>
            <td>
              <EnlaceFila href={abrir(ruta, parametros, f.rifa.id)} etiqueta={`Ver la ficha de ${f.rifa.nombre}, ${f.rifa.id}`}>
                <span className="px-g2-nombre px-g2-nombre--corto">{f.rifa.nombre}</span>
              </EnlaceFila>
              <span className="cl-tabla__sub px-una-linea">
                <span className="cl-mono">{f.rifa.id}</span> · {f.rifa.rifador}
              </span>
            </td>
            <td>
              <span className="cl-tabla__dato">{fechaHora(f.rifa.sorteo)}</span>
              <span className="cl-tabla__sub">{NOMBRE_LOTERIA[f.rifa.loteria]}</span>
            </td>
            <td className="cl-tabla__num">
              <span className="cl-tabla__dato">{pesos(f.totalEmitido)}</span>
              <span className="px-g2-sub-mono">
                {numero(f.vendidos)} de {numero(f.boletos)}
              </span>
              {f.numeros && resumenNumeros(f.numeros) && (
                <span className="px-g2-sub-mono px-g2-numeros-linea" title={tituloNumeros(f.numeros)}>
                  <span aria-hidden="true">{resumenNumeros(f.numeros)}</span>
                  <span className="cl-oculto">{tituloNumeros(f.numeros)}</span>
                </span>
              )}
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

function CeldaRifa({ rifa, href }: { rifa: { id: string; nombre: string }; href: string }) {
  return (
    <td>
      <EnlaceFila href={href} etiqueta={`Ver la ficha de ${rifa.nombre}, ${rifa.id}`}>
        <span className="cl-tabla__principal">{rifa.nombre}</span>
      </EnlaceFila>
      <span className="px-g2-sub-mono">{rifa.id}</span>
    </td>
  );
}

function FilaTotal({ children, rifas }: { children: ReactNode; rifas: number }) {
  return (
    <tr className="px-g2-total">
      <th scope="row">
        <span className="cl-tabla__principal">Total de esta página</span>
        <span className="px-g2-sub-mono">{numero(rifas)} rifas</span>
      </th>
      {children}
    </tr>
  );
}

/** Ventas: Rifa · Boletos · Valor · Pasarela · Diferencia · Estado, con «Total de esta página». */
export function TablaVentas({ filas, ruta, parametros, elegido, totales }: PropsTabla<FilaFiscalVenta> & { totales?: TotalesFiscales }) {
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Ventas por rifa: recaudado en Clover frente a la pasarela</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col" className="cl-tabla__num" style={{ width: 136 }}>
            Boletos
          </th>
          <th scope="col" className="cl-tabla__num" style={{ width: 152 }}>
            Valor
          </th>
          <th scope="col" className="cl-tabla__num" style={{ width: 152 }}>
            Pasarela
          </th>
          <th scope="col" className="cl-tabla__num" style={{ width: 136 }}>
            Diferencia
          </th>
          <th scope="col" style={{ width: 232 }}>
            Estado
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id} aria-selected={elegido === f.rifa.id ? true : undefined}>
            <CeldaRifa rifa={f.rifa} href={abrir(ruta, parametros, f.rifa.id)} />
            <td className="cl-tabla__num cl-tabla__dato">
              {numero(f.vendidos)} de {numero(f.boletos)}
            </td>
            <td className="cl-tabla__num cl-tabla__dato">{pesos(f.valor)}</td>
            <td className="cl-tabla__num cl-tabla__dato">{pesos(f.pasarela)}</td>
            <td className="cl-tabla__num cl-tabla__dato">{pesosConSigno(f.diferencia)}</td>
            <td>
              <span className={`cl-etiqueta ${f.estado === "conciliado" ? "cl-etiqueta--neutra" : "cl-etiqueta--alerta"}`}>
                {f.estado === "conciliado" ? "Conciliado" : "Con diferencia"}
              </span>
              {f.nota && <span className="cl-tabla__sub">{f.nota}</span>}
            </td>
          </tr>
        ))}
        {totales && (
          <FilaTotal rifas={totales.rifas}>
            <td />
            <td className="cl-tabla__num cl-tabla__dato px-g2-fuerte">{pesos(totales.valor ?? 0)}</td>
            <td className="cl-tabla__num cl-tabla__dato px-g2-fuerte">{pesos(totales.pasarela ?? 0)}</td>
            <td className="cl-tabla__num cl-tabla__dato px-g2-fuerte">{pesosConSigno(totales.diferencia ?? 0)}</td>
            <td />
          </FilaTotal>
        )}
      </tbody>
    </table>
  );
}

/** Resultados (6.b): Rifa · Fecha del sorteo · Premio mayor · Boleto ganador · Estado y acta. */
export function TablaResultados({ filas, ruta, parametros, elegido, boletosDe }: PropsTabla<FilaFiscalResultado> & { boletosDe: (id: string) => number }) {
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Resultados de los sorteos, del más reciente al más antiguo</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col" style={{ width: 200 }}>
            Fecha del sorteo
          </th>
          <th scope="col" style={{ width: 152 }}>
            Premio mayor
          </th>
          <th scope="col" style={{ width: 168 }}>
            Boleto ganador
          </th>
          <th scope="col" style={{ width: 360 }}>
            Estado
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id} aria-selected={elegido === f.rifa.id ? true : undefined}>
            <CeldaRifa rifa={f.rifa} href={abrir(ruta, parametros, f.rifa.id)} />
            <td>
              <span className="cl-tabla__dato">{fechaHora(f.rifa.sorteo)}</span>
              <span className="cl-tabla__sub">{NOMBRE_LOTERIA[f.rifa.loteria]}</span>
            </td>
            <td>
              {f.premioMayor ? <span className="cl-tabla__dato">{f.premioMayor}</span> : <span className="cl-tabla__principal">Por confirmar</span>}
              <span className="cl-tabla__sub">{f.cifras} últimas</span>
            </td>
            <td>
              <span className="cl-tabla__dato">{f.boletoGanador !== undefined ? `N.º ${boleto(f.boletoGanador, boletosDe(f.rifa.id))}` : "—"}</span>
              <span className="cl-tabla__sub">Fuentes {f.fuentes} de 2</span>
            </td>
            <td>
              <span className="px-g2-origen">
                <EtiquetaEstadoRifa estado={f.estado} />
                {f.actaDisponible ? (
                  <Link
                    className="px-g2-enlace"
                    href={urlLista(ruta, parametros, { id: f.rifa.id, comprobante: "acta_resultado", accion: undefined, desde_ficha: undefined })}
                    scroll={false}
                    aria-label={`Ver acta del resultado de ${f.rifa.id}`}
                  >
                    Ver acta del resultado
                  </Link>
                ) : (
                  <span className="px-g2-nota">Acta aún no existe</span>
                )}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Derechos: Rifa · Valor · Derechos 14 % · Pagado · Girado · Comprobante, con «Total de esta página». */
export function TablaDerechos({
  filas,
  ruta,
  parametros,
  elegido,
  totales,
  porcentajeDerechos,
}: PropsTabla<FilaFiscalDerechos> & { totales?: TotalesFiscales; porcentajeDerechos: number }) {
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Derechos de explotación por rifa</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col" className="cl-tabla__num" style={{ width: 152 }}>
            Valor
          </th>
          <th scope="col" className="cl-tabla__num" style={{ width: 160 }}>
            Derechos {porcentaje(porcentajeDerechos)}
          </th>
          <th scope="col" style={{ width: 176 }}>
            Pagado por el rifador
          </th>
          <th scope="col" style={{ width: 176 }}>
            Girado al operador
          </th>
          <th scope="col" style={{ width: 176 }}>
            Comprobante
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id} aria-selected={elegido === f.rifa.id ? true : undefined}>
            <CeldaRifa rifa={f.rifa} href={abrir(ruta, parametros, f.rifa.id)} />
            <td className="cl-tabla__num cl-tabla__dato">{pesos(f.totalEmitido)}</td>
            <td className="cl-tabla__num cl-tabla__dato">{pesos(f.derechos)}</td>
            <td className="cl-tabla__dato">{f.pagado ? dia(f.pagado) : "—"}</td>
            <td className="cl-tabla__dato">{f.girado ? dia(f.girado) : "—"}</td>
            <td>
              {f.comprobante ? (
                <Link
                  className="px-g2-enlace"
                  href={urlLista(ruta, parametros, { id: f.rifa.id, comprobante: "pago_derechos", accion: undefined, desde_ficha: undefined })}
                  scroll={false}
                  aria-label={`Ver comprobante de pago de derechos de ${f.rifa.id}`}
                >
                  Ver comprobante
                </Link>
              ) : (
                <span className="px-g2-nota">Aún no existe</span>
              )}
            </td>
          </tr>
        ))}
        {totales && (
          <FilaTotal rifas={totales.rifas}>
            <td className="cl-tabla__num cl-tabla__dato px-g2-fuerte">{pesos(totales.totalEmitido ?? 0)}</td>
            <td className="cl-tabla__num cl-tabla__dato px-g2-fuerte">{pesos(totales.derechos ?? 0)}</td>
            <td />
            <td />
            <td />
          </FilaTotal>
        )}
      </tbody>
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

function Dato({ etiqueta, children, mono = false }: { etiqueta: string; children: ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt>{etiqueta}</dt>
      <dd className={mono ? "cl-dato" : undefined}>{children}</dd>
    </div>
  );
}

function Seccion({ titulo, derecha, children }: { titulo: string; derecha?: ReactNode; children: ReactNode }) {
  return (
    <section className="px-g2-seccion" aria-label={titulo}>
      {derecha ? (
        <div className="px-g2-seccion__titulo">
          <h3 className="cl-cuerpo-fuerte">{titulo}</h3>
          {derecha}
        </div>
      ) : (
        <h3 className="cl-cuerpo-fuerte">{titulo}</h3>
      )}
      {children}
    </section>
  );
}

const ETIQUETA_SOLO_LECTURA = (
  <span className="cl-etiqueta cl-etiqueta--neutra">
    <Icono nombre="ojo" />
    Solo lectura
  </span>
);

/** Cabeza de la ficha: ids, nombre y etiquetas. */
export function CabezaFicha({ f, cerrar }: { f: FichaFiscal; cerrar?: ReactNode }) {
  const contenido = (
    <>
      <span className="px-g2-ids">
        {f.rifa.id} · {f.rifa.rifador}
        <br />
        NIT {f.nit}
      </span>
      <h2 className="cl-h3" id="ficha-titulo">
        {f.rifa.nombre}
      </h2>
      <div className="px-g2-etiquetas">
        <EtiquetaEstadoRifa estado={f.estado} />
        {ETIQUETA_SOLO_LECTURA}
      </div>
    </>
  );
  return (
    <div className="cl-detalle__cabeza">
      {cerrar ? (
        <>
          <div className="px-g2-titulo">{contenido}</div>
          {cerrar}
        </>
      ) : (
        contenido
      )}
    </div>
  );
}

/** A-10: los seis estados de los números de la norma, con su código y cantidad (también los que están en 0). */
export function SeccionNumeros({ numeros }: { numeros: Record<EstadoNumero, number> }) {
  return (
    <Seccion titulo="Números">
      <dl className="cl-datos">
        {ORDEN_ESTADO_NUMERO.map((e) => (
          <Dato key={e} etiqueta={ESTADO_NUMERO[e].texto}>
            <span className="cl-mono">{ESTADO_NUMERO[e].codigo}</span> · <span className="cl-dato">{numero(numeros[e] ?? 0)}</span>
          </Dato>
        ))}
      </dl>
    </Seccion>
  );
}

const unir = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(" ");

/**
 * A-05: registro del jugador ganador. El documento llega enmascarado («•••• 5530») y la
 * dirección nunca se muestra: solo si está registrada.
 */
export function SeccionGanador({ usuario, datos }: { usuario: UsuarioBreve; datos?: DatosComprador }) {
  const conLugar = (fechaIso: string | undefined, lugar: string | undefined) =>
    fechaIso || lugar ? (
      <>
        {fechaIso && <span className="cl-dato">{dia(fechaIso)}</span>}
        {fechaIso && lugar ? " · " : ""}
        {lugar}
      </>
    ) : (
      "—"
    );
  return (
    <Seccion titulo="Ganador">
      <p className="px-g2-ids">
        {usuario.alias} · {usuario.id}
      </p>
      {datos ? (
        <dl className="cl-datos">
          <Dato etiqueta="Nombres">{unir(datos.primerNombre, datos.segundoNombre)}</Dato>
          <Dato etiqueta="Apellidos">{unir(datos.primerApellido, datos.segundoApellido)}</Dato>
          <Dato etiqueta="Género">{datos.genero ? TEXTO_GENERO[datos.genero] : "—"}</Dato>
          <Dato etiqueta="Nacimiento">{conLugar(datos.fechaNacimiento, datos.lugarNacimiento)}</Dato>
          <Dato etiqueta="Tipo de documento">{TEXTO_TIPO_DOCUMENTO[datos.tipoDocumento]}</Dato>
          <Dato etiqueta="Documento" mono>
            {datos.documento}
          </Dato>
          <Dato etiqueta="Expedición">{conLugar(datos.fechaExpedicion, datos.lugarExpedicion)}</Dato>
          <Dato etiqueta="Residencia">{[datos.municipio, datos.departamento].filter(Boolean).join(", ") || "—"}</Dato>
          <Dato etiqueta="Dirección">{datos.direccionRegistrada ? "Registrada" : "No registrada"}</Dato>
        </dl>
      ) : (
        <p className="px-g2-nota">El ganador todavía no completó su registro.</p>
      )}
    </Seccion>
  );
}

/** Cuerpo de la ficha (A12 §5): datos legales, ventas, resultado, entrega, derechos, liquidación y comprobantes. */
export function CuerpoFicha({ f, hrefComprobante }: { f: FichaFiscal; hrefComprobante: (t: TipoComprobante) => string }) {
  const l = f.legales;
  const desembolso = f.desembolso ? `${ETIQUETA_DESEMBOLSO[f.desembolso.estado].texto}${f.desembolso.estado === "aprobacion_1" ? " · pendiente" : ""}` : undefined;
  return (
    <div className="cl-detalle__cuerpo">
      <Seccion titulo="Datos legales">
        <dl className="cl-datos">
          <Dato etiqueta="Autorización">{l.autorizacion || "—"}</Dato>
          <Dato etiqueta="Lotería">{NOMBRE_LOTERIA[f.rifa.loteria]}</Dato>
          <Dato etiqueta="Fecha del sorteo" mono>
            {fechaHora(f.rifa.sorteo)}
          </Dato>
          <Dato etiqueta="Valor del boleto" mono>
            {pesos(l.precio)}
          </Dato>
          <Dato etiqueta="Boletos" mono>
            {numero(l.boletos)}
          </Dato>
          <Dato etiqueta="Total emitido" mono>
            {pesos(l.totalEmitido)}
          </Dato>
          <Dato etiqueta="Premio">
            <span className="cl-dato">{pesos(l.premio)}</span>
            <span className="px-g2-ids" style={{ display: "block" }}>
              {porcentaje(l.premioPorcentaje, 2)} del total emitido
            </span>
          </Dato>
          <Dato etiqueta="Póliza">
            Vigente hasta <span className="cl-dato">{dia(l.polizaHasta)}</span>
          </Dato>
        </dl>
      </Seccion>
      <Seccion
        titulo="Ventas"
        derecha={
          f.ventas.estado === "conciliado" ? (
            <span className="cl-etiqueta cl-etiqueta--exito">
              <Icono nombre="check" />
              Conciliado
            </span>
          ) : (
            <span className="cl-etiqueta cl-etiqueta--alerta">Con diferencia</span>
          )
        }
      >
        <dl className="cl-datos">
          <Dato etiqueta="Vendidos" mono>
            {numero(f.ventas.vendidos)} de {numero(l.boletos)}
          </Dato>
          <Dato etiqueta="Recaudado" mono>
            {pesos(f.ventas.recaudado)}
          </Dato>
          <Dato etiqueta="Pasarela" mono>
            {pesos(f.ventas.pasarela)}
          </Dato>
        </dl>
      </Seccion>
      {f.numeros && <SeccionNumeros numeros={f.numeros} />}
      <Seccion titulo="Resultado">
        {f.resultado ? (
          <dl className="cl-datos">
            <Dato etiqueta="Premio mayor" mono>
              {f.resultado.premioMayor}
            </Dato>
            <Dato etiqueta="Cifras">
              {f.resultado.cifras} últimas: <span className="cl-dato">{f.resultado.numero}</span>
            </Dato>
            <Dato etiqueta="Boleto ganador" mono>
              N.º {boleto(f.resultado.boleto, l.boletos)}
            </Dato>
            <Dato etiqueta="Fuentes" mono>
              {f.resultado.fuentes} de 2
            </Dato>
            <Dato etiqueta="Confirmado" mono>
              {fechaHora(f.resultado.confirmado)}
            </Dato>
          </dl>
        ) : (
          <p className="px-g2-nota">Todavía no hay resultado confirmado.</p>
        )}
      </Seccion>
      {f.ganador && <SeccionGanador usuario={f.ganador.usuario} {...(f.ganador.datos ? { datos: f.ganador.datos } : {})} />}
      {f.entrega && (
        <Seccion titulo="Entrega">
          <dl className="cl-datos">
            <Dato etiqueta="Acta firmada" mono>
              {f.entrega.acta ? dia(f.entrega.acta) : "—"}
            </Dato>
            <Dato etiqueta="Declaración juramentada" mono>
              {f.entrega.declaracion ? dia(f.entrega.declaracion) : "—"}
            </Dato>
            <Dato etiqueta="Cerrada" mono>
              {f.entrega.cerrada ? fechaHora(f.entrega.cerrada) : "—"}
            </Dato>
          </dl>
        </Seccion>
      )}
      <Seccion titulo="Derechos">
        <dl className="cl-datos">
          <Dato etiqueta={`Derechos ${porcentaje(f.derechos.porcentaje)}`} mono>
            {pesos(f.derechos.valor)}
          </Dato>
          <Dato etiqueta="Pagados" mono>
            {f.derechos.pagados ? dia(f.derechos.pagados) : "—"}
          </Dato>
          <Dato etiqueta="Girados al operador" mono>
            {f.derechos.girados ? dia(f.derechos.girados) : "—"}
          </Dato>
        </dl>
      </Seccion>
      <Seccion titulo="Liquidación">
        <dl className="cl-resumen px-g2-desglose">
          <div className="cl-resumen__fila">
            <dt>Vendido</dt>
            <dd>{pesos(f.liquidacion.vendido)}</dd>
          </div>
          <div className="cl-resumen__fila">
            <dt>
              Comisión de Clover<small>{porcentaje(f.liquidacion.comisionPorcentaje)} de lo vendido</small>
            </dt>
            <dd>− {pesos(f.liquidacion.comision)}</dd>
          </div>
          <div className="cl-resumen__fila">
            <dt>
              Costo de pasarela<small>{porcentaje(f.liquidacion.pasarelaPorcentaje)} de lo vendido</small>
            </dt>
            <dd>− {pesos(f.liquidacion.pasarela)}</dd>
          </div>
          <div className="cl-resumen__fila cl-resumen__total">
            <dt>Neto para el rifador</dt>
            <dd>{pesos(f.liquidacion.neto)}</dd>
          </div>
        </dl>
        {desembolso && <p className="px-g2-nota">Desembolso: {desembolso}</p>}
      </Seccion>
      <Seccion titulo="Comprobantes">
        <ul className="px-g2-comprobantes">
          {f.comprobantes.map((c) => (
            <ItemComprobante key={c.tipo} c={c} href={hrefComprobante(c.tipo)} />
          ))}
        </ul>
      </Seccion>
    </div>
  );
}

function ItemComprobante({ c, href }: { c: ComprobanteFiscal; href: string }) {
  return (
    <li>
      <Icono nombre={ICONO_COMPROBANTE[c.tipo]} />
      <span>
        {TEXTO_COMPROBANTE[c.tipo]}
        <small>{c.fecha ? dia(c.fecha) : "Todavía no existe"}</small>
      </span>
      <Link className="px-g2-enlace" href={href} scroll={false} aria-label={`Ver ${TEXTO_COMPROBANTE[c.tipo].toLowerCase()}`}>
        Ver
      </Link>
    </li>
  );
}

/** «Datos al 04/12/2026 10:42 · 13 rifas autorizadas · Ventas $ … · Derechos pagados $ …». */
export function textoResumenFiscal(r: { al: string; rifasAutorizadas: number; ventas: number; derechosPagados: number }): string {
  return `Datos al ${fechaHora(r.al)} · ${numero(r.rifasAutorizadas)} rifas autorizadas · Ventas ${pesos(r.ventas)} · Derechos pagados ${pesos(r.derechosPagados)}`;
}

