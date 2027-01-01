/**
 * TA4 · Autoridad, solo lectura (amplía A12): sorteos y sus pruebas, boletos sellados
 * (§7.1.7 y §15.2.11) y transmisiones. Cada vista es una cola con su detalle al lado.
 * Solo consultar, ver pruebas y exportar: ninguna pieza escribe datos. Abrir un detalle
 * queda en la bitácora (lo hace el repositorio).
 */
import { Acciones, Cifra, Datos, Detalle, ListaReglas, SeccionDetalle, type FilaDatos } from "@clover/ui-web";
import type { ReactNode } from "react";
import { obtenerRepositorio } from "@/datos";
import type { FechaHora, Persona, Resultado } from "@/datos/tipos/comun";
import type {
  DetalleSelloFiscal, DetalleSorteoFiscal, DetalleTransmision, FilaSelloFiscal, FilaSorteoFiscal, FilaTransmision, PestanaSorteosFiscal,
  RegistroBlockchain, TablaTransparencia,
} from "@/datos/tipos/dinero";
import { ETIQUETA_SELLO } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";
import { Razon } from "@/locales/bloques";
import { CajaIcono, ColaVacia, DetalleVacio } from "@/locales/estados";
import { boleto, fecha, fechaCorta, fechaHora, hora, NOMBRE_LOTERIA, numero, porcentaje } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { BotonEnlace, Cola, Fila, Herramientas, Pestanas } from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { EtiquetaNivel } from "@/locales/operacion/documentos";
import { dia, nombrePersona, Pasos } from "@/locales/dinero/piezas";
import { BotonDescarga } from "./BotonDescarga";
import { CONSULTA_REGISTRADA, Resultado as ResultadoLoteria } from "./fiscal";
import { desdeFiscal, plano, POR_PAGINA, uno, urlLista, type PestanaTransparencia } from "./filtros";

/** Razón de los botones que en ensayo no abren nada (ruta vacía). */
export const RAZON_SIN_RED = "El explorador y la grabación se abren cuando Clover esté conectado a la red.";
const RAZON_SIN_RED_SELLO = "El boleto público y sus archivos se abren cuando Clover esté conectado a la red.";

// ───────────────────────────── Formatos ─────────────────────────────

/** «0x7f3c…a9e1», «a3f9…5e2b». */
export function abreviar(t: string | undefined, inicio = 4, fin = 4): string {
  if (!t) return "—";
  return t.length > inicio + fin + 1 ? `${t.slice(0, inicio)}…${t.slice(-fin)}` : t;
}
const hash = (t?: string) => abreviar(t, t?.startsWith("0x") ? 6 : 4, 4);
/** «20:01:29». */
const conSegundos = (iso: string) => `${hora(iso)}:${String(new Date(iso).getUTCSeconds()).padStart(2, "0")}`;
/** «A. Gómez» a partir de la clave de una persona del equipo. */
function inicialApellido(clave: string, equipo: Persona[]): string {
  const n = equipo.find((p) => p.clave === clave)?.nombre;
  if (!n) return clave;
  const [nombre = "", ...resto] = n.split(" ");
  return `${nombre.charAt(0)}. ${resto.join(" ")}`;
}
const unirY = (l: string[]) => (l.length <= 1 ? (l[0] ?? "") : `${l.slice(0, -1).join(", ")} y ${l.at(-1)}`);
/** «hoy 20:00» o «26/11 19:00». */
const vista = (iso: FechaHora, ahora: FechaHora) => (fecha(iso) === fecha(ahora) ? `hoy ${hora(iso)}` : fechaCorta(iso));
/** «hoy a las 10:45» o «el 04/12/2026 a las 10:45». */
const comprobado = (iso: FechaHora, ahora: FechaHora) => (fecha(iso) === fecha(ahora) ? `hoy a las ${hora(iso)}` : `el ${fecha(iso)} a las ${hora(iso)}`);

// ───────────────────────────── Piezas ─────────────────────────────

/** Botón que en ensayo no abre nada, con su razón enlazada. */
function NoDisponible({ texto, icono, id, compacto = false }: { texto: string; icono: NombreIcono; id: string; compacto?: boolean }) {
  return (
    <button type="button" className={`cl-btn cl-btn--secundario${compacto ? " cl-btn--compacto" : ""}`} disabled aria-describedby={id}>
      <Icono nombre={icono} tam={16} />
      {texto}
    </button>
  );
}

function DetalleConError({ mensaje }: { mensaje: string }) {
  return (
    <section className="cl-detalle pn-nada" aria-label="Detalle" role="alert">
      <CajaIcono nombre="buscar" gris grande />
      <h2 className="cl-h3">No lo encontramos</h2>
      <p>{mensaje}</p>
    </section>
  );
}

function exigir<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(r.mensaje);
  return r.valor;
}

// ───────────────────────────── TA4a · Sorteos y pruebas ─────────────────────────────

const TIPOS: PestanaSorteosFiscal[] = ["aleatorio", "loteria", "reprogramados"];
const leerTipo = (p: Parametros): PestanaSorteosFiscal => TIPOS.find((x) => x === uno(p, "tipo")) ?? "aleatorio";

/** «Con ganador», «Se reprograma», «Por jugar» o «Por confirmar». */
function estadoSorteo(f: FilaSorteoFiscal, ahora: FechaHora): string {
  if (f.resultado === "ganador_vendido") return "Con ganador";
  if (f.resultado === "sin_vender") return "Se reprograma";
  return new Date(f.fecha) > new Date(ahora) ? "Por jugar" : "Por confirmar";
}

function EtiquetaSorteo({ f, ahora }: { f: FilaSorteoFiscal; ahora: FechaHora }) {
  const texto = estadoSorteo(f, ahora);
  return f.resultado === "ganador_vendido" ? (
    <span className="cl-etiqueta cl-etiqueta--exito">
      <Icono nombre="check" tam={16} />
      {texto}
    </span>
  ) : f.resultado === "sin_vender" ? (
    <span className="cl-etiqueta cl-etiqueta--neutra">
      <Icono nombre="reloj" tam={16} />
      {texto}
    </span>
  ) : (
    <span className="cl-etiqueta cl-etiqueta--activa">{texto}</span>
  );
}

function FilasSorteos({ filas, tipo, ahora, href, elegido }: { filas: FilaSorteoFiscal[]; tipo: PestanaSorteosFiscal; ahora: FechaHora; href: (id: string) => string; elegido?: string }) {
  return filas.map((f) => (
    <Fila
      key={f.rifa.id}
      href={href(f.rifa.id)}
      elegida={elegido === f.rifa.id}
      titulo={f.rifa.nombre}
      detalle={[f.rifa.id, f.rifa.autorizacion].filter(Boolean).join(" · ")}
      dato={vista(f.fecha, ahora)}
      datoDetalle={tipo === "reprogramados" && f.nuevaFecha ? `Nueva fecha ${fecha(f.nuevaFecha).slice(0, 5)}` : estadoSorteo(f, ahora)}
    />
  ));
}

/** Datos de la prueba de un número aleatorio. */
function datosPrueba(d: DetalleSorteoFiscal, equipo: Persona[]): FilaDatos[] {
  const firmas = d.acta.firmadaPor.map((c) => inicialApellido(c, equipo));
  const filas: (FilaDatos | false | undefined)[] = [
    { etiqueta: "Hora autorizada", valor: conSegundos(d.horaAutorizada) },
    !!d.solicitud && d.solicitud !== d.horaAutorizada && { etiqueta: "Hora de la solicitud", valor: conSegundos(d.solicitud) },
    !!d.fechaHora && { etiqueta: "Hora del número", valor: conSegundos(d.fechaHora) },
    !!d.numeroCompleto && { etiqueta: "Número completo", valor: d.numeroCompleto.replace(/\s/g, "") },
    !!d.transaccion && { etiqueta: "Transacción", valor: hash(d.transaccion) },
    !!d.contrato && { etiqueta: "Contrato", valor: hash(d.contrato) },
    !!d.auditoria && { etiqueta: "Auditoría del contrato", valor: d.auditoria },
    { etiqueta: "Boletos vendidos", valor: numero(d.vendidos.cantidad) },
    { etiqueta: "Huella de la lista", valor: abreviar(d.vendidos.huella) },
    { etiqueta: "Acta", valor: firmas.length ? unirY(firmas) : "Sin firmar" },
  ];
  return filas.filter((x): x is FilaDatos => !!x);
}

function CabezaSorteo({ d, ahora, referencia, vence, acciones, children }: {
  d: DetalleSorteoFiscal;
  ahora: FechaHora;
  referencia: string;
  vence?: { etiqueta: string; valor: string };
  acciones: ReactNode;
  children: ReactNode;
}) {
  return (
    <Detalle
      estado={
        <>
          <EtiquetaSorteo f={d} ahora={ahora} />
          <EtiquetaNivel />
        </>
      }
      inicio={<MiniPremio nombre={d.rifa.nombre} rifa={d.rifa.id} lado={64} />}
      titulo={d.rifa.nombre}
      referencia={referencia}
      {...(vence ? { vence } : {})}
      acciones={acciones}
    >
      {children}
    </Detalle>
  );
}

export function DetalleSorteo({
  d,
  equipo,
  puedeExportar,
  ahora,
  hrefTransmision,
  hrefActa,
}: {
  d: DetalleSorteoFiscal;
  equipo: Persona[];
  puedeExportar: boolean;
  ahora: FechaHora;
  /** El reporte de su transmisión, si la hubo. */
  hrefTransmision?: string;
  /** Abre el acta del resultado en el visor. */
  hrefActa?: string;
}) {
  const idRazon = `razon-sorteo-${d.rifa.id}`;
  const explorador = d.enlaces.find((e) => /explorador/i.test(e.texto));
  const informe = d.enlaces.find((e) => e.ruta.startsWith("/fiscalizacion/exportar"));
  const acta = d.enlaces.find((e) => e.ruta.startsWith("/fiscalizacion/comprobante"));
  const revisada = `Lo comprobamos ${comprobado(d.comprobacion.cuando, ahora)}.`;
  const conTransmision = hrefTransmision && d.enlaces.some((e) => /grabaci/i.test(e.texto));

  const prueba = (titulo: string) => (
    <SeccionDetalle
      titulo={titulo}
      {...(explorador
        ? {
            accion: explorador.ruta ? (
              <BotonEnlace compacto icono="enlace" href={explorador.ruta}>
                {explorador.texto}
              </BotonEnlace>
            ) : (
              <NoDisponible compacto texto={explorador.texto} icono="enlace" id={idRazon} />
            ),
          }
        : {})}
    >
      <Datos filas={datosPrueba(d, equipo)} />
      {explorador && !explorador.ruta && (
        <div className="pn-ct-razon">
          <Razon id={idRazon}>{RAZON_SIN_RED}</Razon>
        </div>
      )}
    </SeccionDetalle>
  );
  const barra = (textoInforme: string) => (
    <Acciones responsable={CONSULTA_REGISTRADA}>
      {conTransmision && <BotonEnlace href={hrefTransmision}>Ver la transmisión</BotonEnlace>}
      {informe && puedeExportar && (
        <BotonDescarga href={informe.ruta} clase="cl-btn">
          {textoInforme}
        </BotonDescarga>
      )}
      {acta && hrefActa && (
        <BotonEnlace tono="negro" href={hrefActa}>
          Ver el acta
        </BotonEnlace>
      )}
    </Acciones>
  );

  // Todavía no hay resultado: se dice, y se muestra lo que ya se sabe.
  if (!d.comprobacion.coincide) {
    return (
      <CabezaSorteo d={d} ahora={ahora} referencia={`${d.rifa.id} · ${fechaHora(d.fecha)}`} acciones={barra("Acta e informe")}>
        <SeccionDetalle>
          <div className="pn-nota" role="status">
            <Icono nombre="reloj" tam={20} />
            <p>
              <b>Todavía no se puede comprobar.</b> {d.comprobacion.texto}
            </p>
          </div>
        </SeccionDetalle>
        {prueba("Lo que ya está")}
      </CabezaSorteo>
    );
  }

  if (d.reprogramado) {
    return (
      <CabezaSorteo
        d={d}
        ahora={ahora}
        referencia={`${d.rifa.id} · jugó el ${fechaHora(d.fecha)}`}
        {...(d.nuevaFecha ? { vence: { etiqueta: "Nueva fecha", valor: fechaHora(d.nuevaFecha) } } : {})}
        acciones={barra("Descargar el informe")}
      >
        <SeccionDetalle titulo="Qué pasó">
          <div className="pn-ct-paso">
            <span className="pn-boleto pn-boleto--gana pn-ct-gris">{d.numero ? boleto(d.numero, d.rifa.boletos) : "—"}</span>
            <p>El número salió bien, pero ese boleto no se había vendido. El reglamento manda sortear de nuevo entre los mismos boletos.</p>
          </div>
        </SeccionDetalle>
        <SeccionDetalle titulo="Fechas">
          <Pasos
            etiqueta="Fechas del sorteo"
            pasos={[
              { estado: "hecho", titulo: "Primer sorteo", detalle: `${fechaHora(d.fecha)} · boleto sin vender` },
              ...(d.avisado ? [{ estado: "hecho" as const, titulo: "Aviso a los compradores", detalle: `${fechaHora(d.avisado)} · app y correo` }] : []),
              { estado: "ahora", titulo: "Segundo sorteo", detalle: d.nuevaFecha ? fechaHora(d.nuevaFecha) : "Sin fecha todavía" },
            ]}
          />
        </SeccionDetalle>
        {prueba("Prueba del primer sorteo")}
        <SeccionDetalle>
          <p className="pn-tenue">
            {d.comprobacion.texto} {revisada}
          </p>
        </SeccionDetalle>
      </CabezaSorteo>
    );
  }

  if (d.tipo === "loteria") {
    const cifras = d.numero?.length ?? 0;
    const lugar = d.loteria ? NOMBRE_LOTERIA[d.loteria] : undefined;
    const quien = d.acta.firmadaPor[0];
    return (
      <CabezaSorteo d={d} ahora={ahora} referencia={[d.rifa.id, lugar, fechaHora(d.fecha)].filter(Boolean).join(" · ")} acciones={barra("Acta e informe")}>
        <SeccionDetalle titulo="Resultado">
          <ResultadoLoteria mayor={d.premioMayor ?? "—"} cifras={cifras} ganador={d.numero ? boleto(d.numero, d.rifa.boletos) : "—"} />
        </SeccionDetalle>
        <SeccionDetalle titulo="Dos fuentes">
          <ListaReglas
            reglas={[
              { clave: "oficial", texto: `Publicación oficial${lugar ? ` de la ${lugar}` : ""}`, detalle: `Sorteo del ${fechaHora(d.fecha)}`, estado: "cumple", dice: d.premioMayor ?? "—" },
              {
                clave: "segunda",
                texto: "Segunda publicación",
                detalle: d.segundaFuente ? `Registrada el ${fechaHora(d.segundaFuente)}` : "Registrada antes de confirmar",
                estado: "cumple",
                dice: d.premioMayor ?? "—",
              },
            ]}
          />
          <p className="pn-tenue pn-ct-razon">
            {d.comprobacion.texto} {revisada}
          </p>
        </SeccionDetalle>
        <SeccionDetalle titulo="Quién lo confirmó">
          <Pasos
            etiqueta="Confirmación del resultado"
            pasos={[
              ...(d.segundaFuente ? [{ estado: "hecho" as const, titulo: "El equipo registró las dos fuentes", detalle: fechaHora(d.segundaFuente) }] : []),
              {
                estado: "hecho",
                titulo: quien ? `${nombrePersona(quien, equipo)} lo confirmó y firmó el acta` : "Confirmado",
                ...(d.acta.fecha ? { detalle: fechaHora(d.acta.fecha) } : {}),
              },
            ]}
          />
        </SeccionDetalle>
        <SeccionDetalle titulo="Boletos vendidos">
          <Datos
            filas={[
              { etiqueta: "Vendidos", valor: numero(d.vendidos.cantidad) },
              { etiqueta: "Huella de la lista", valor: abreviar(d.vendidos.huella) },
            ]}
          />
        </SeccionDetalle>
      </CabezaSorteo>
    );
  }

  const ganador = d.numero ? boleto(d.numero, d.rifa.boletos) : "—";
  return (
    <CabezaSorteo d={d} ahora={ahora} referencia={`${d.rifa.id} · ${fechaHora(d.fecha)}`} acciones={barra("Acta e informe")}>
      <SeccionDetalle>
        <div className="pn-ct-numero">
          <p>
            <span>Número ganador</span>
            <b>{ganador}</b>
          </p>
          <div role="status">
            <span className="cl-etiqueta cl-etiqueta--exito">
              <Icono nombre="check" tam={16} />
              La prueba coincide
            </span>
            <span>Revisada {comprobado(d.comprobacion.cuando, ahora)}</span>
          </div>
        </div>
      </SeccionDetalle>
      {prueba("Prueba")}
      <SeccionDetalle titulo="Cómo se comprueba">
        <Pasos
          etiqueta="Cómo se comprueba"
          pasos={[
            { estado: "hecho", titulo: "La lista de vendidos se cerró antes", detalle: `${d.listaCerrada ? `${fechaHora(d.listaCerrada)} · ` : ""}con su huella publicada` },
            { estado: "hecho", titulo: "El número salió a la hora autorizada", detalle: "Nadie pudo elegirlo ni pedirlo dos veces" },
            { estado: "hecho", titulo: "El boleto ganador estaba en la lista", detalle: `${ganador}${d.ganadorVendido ? `, vendido el ${dia(d.ganadorVendido)}` : ""}` },
          ]}
        />
        <p className="pn-tenue pn-ct-razon">{d.comprobacion.texto}</p>
      </SeccionDetalle>
    </CabezaSorteo>
  );
}

// ───────────────────────────── TA4b · Boletos sellados ─────────────────────────────

function FilasSellos({ filas, ahora, href, elegido }: { filas: FilaSelloFiscal[]; ahora: FechaHora; href: (rifa: string, n: number) => string; elegido?: string }) {
  return filas.map((f) => {
    const clave = `${f.rifa.id}-${f.boleto}`;
    return (
      <Fila
        key={clave}
        href={href(f.rifa.id, f.boleto)}
        elegida={elegido === clave}
        titulo={`Boleto ${boleto(f.boleto, f.rifa.boletos)}`}
        detalle={f.rifa.nombre}
        dato={f.sellado ? vista(f.sellado, ahora) : "—"}
        datoDetalle={ETIQUETA_SELLO[f.estado].texto}
      />
    );
  });
}

/** Los once campos de §15.2.11, con sus nombres tal cual. */
function filasRegistro(r: RegistroBlockchain): [string, string][] {
  return [
    ["id_blockchain", r.idBlockchain],
    ["fecha_firma_blockchain", r.fechaFirmaBlockchain ? fechaHora(r.fechaFirmaBlockchain) : "—"],
    ["registro_anchor", r.registroAnchor],
    ["id_anchor", abreviar(r.idAnchor)],
    ["estado_anchor", r.estadoAnchor],
    ["ruta_pdf", r.rutaPdf || "—"],
    ["hash_pdf", abreviar(r.hashPdf)],
    ["altura_block", r.alturaBlock !== undefined ? String(r.alturaBlock) : "—"],
    ["ruta_ots", r.rutaOts || "—"],
    ["hash_ots", abreviar(r.hashOts)],
    ["firma", abreviar(r.firma)],
  ];
}

export function DetalleSello({ d, ahora, hrefTodos }: { d: DetalleSelloFiscal; ahora: FechaHora; /** Solo con permiso de exportar. */ hrefTodos?: string }) {
  const n = boleto(d.boleto, d.rifa.boletos);
  const idRazon = `razon-sello-${d.rifa.id}-${d.boleto}`;
  // Las rutas de ensayo («sellos/L-0938.ots») no se pueden bajar: solo se ofrece una dirección real.
  const archivos = [d.registro.rutaOts, d.registro.rutaPdf].find((r) => !!r && /^(\/|https?:)/.test(r));
  const sello = ETIQUETA_SELLO[d.estado];
  return (
    <Detalle
      estado={
        <>
          {d.coincide ? (
            <span className="cl-etiqueta cl-etiqueta--exito">
              <Icono nombre="check" tam={16} />
              La huella coincide
            </span>
          ) : (
            <span className="cl-etiqueta cl-etiqueta--alerta">La huella no coincide</span>
          )}
          {d.estado !== "confirmado" && <span className={`cl-etiqueta ${d.estado === "demorado" ? "cl-etiqueta--activa" : "cl-etiqueta--neutra"}`}>{sello.texto}</span>}
        </>
      }
      inicio={<span className="pn-boleto pn-boleto--gana">{n}</span>}
      titulo={`Boleto ${n}`}
      referencia={`${d.rifa.nombre} · ${d.rifa.id} · ${d.titular}`}
      acciones={
        <Acciones responsable={CONSULTA_REGISTRADA}>
          {archivos ? (
            <BotonDescarga href={archivos}>Descargar los archivos</BotonDescarga>
          ) : (
            <NoDisponible texto="Descargar los archivos" icono="descargar" id={idRazon} />
          )}
          {hrefTodos && (
            <BotonDescarga href={hrefTodos} clase="cl-btn">
              Exportar todos
            </BotonDescarga>
          )}
          <div className="pn-razones">
            <Razon id={idRazon}>{RAZON_SIN_RED_SELLO}</Razon>
          </div>
        </Acciones>
      }
    >
      <SeccionDetalle>
        <div className={`pn-nota ${d.coincide ? "is-bien" : "is-mal"}`} role="status">
          <Icono nombre={d.coincide ? "check" : "alerta"} tam={20} />
          <p>
            {!d.coincide
              ? "Los datos del boleto no dan la huella sellada. Avisa por el canal oficial."
              : d.bloque
                ? "Recalculamos la huella con los datos del boleto y la comparamos con el registro público. Es la misma: el boleto no cambió desde que se vendió."
                : "Recalculamos la huella con los datos del boleto y es la misma. El bloque todavía no llega al registro público; el boleto sigue válido."}{" "}
            Lo comprobamos {comprobado(d.comprobado, ahora)}.
          </p>
        </div>
      </SeccionDetalle>
      <SeccionDetalle titulo="Registro del boleto" accion={
          <span className="pn-ct-formato">
            Formato que pide la autoridad
            <NoDisponible compacto texto="Ver el boleto" icono="boleto" id={idRazon} />
          </span>
        }>
        <table className="cl-tabla pn-ct-registro">
          <caption className="cl-oculto">Registro del boleto {n} en la tabla «boletos en blockchain» (§15.2.11)</caption>
          <thead>
            <tr>
              <th scope="col">Campo</th>
              <th scope="col">Valor</th>
            </tr>
          </thead>
          <tbody>
            {filasRegistro(d.registro).map(([campo, valor]) => (
              <tr key={campo}>
                <th scope="row">{campo}</th>
                <td>{valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </SeccionDetalle>
    </Detalle>
  );
}

// ───────────────────────────── TA4c · Transmisiones ─────────────────────────────

const textoFallas = (f: FilaTransmision["fallas"]) =>
  f.cantidad === 0 ? "Sin fallas" : `${numero(f.cantidad)} ${f.cantidad === 1 ? "falla" : "fallas"}${f.segundos !== undefined ? ` de ${f.segundos} s` : ""}`;

function FilasTransmisiones({ filas, ahora, href, elegido }: { filas: FilaTransmision[]; ahora: FechaHora; href: (id: string) => string; elegido?: string }) {
  return filas.map((f) => (
    <Fila
      key={f.rifa.id}
      href={href(f.rifa.id)}
      elegida={elegido === f.rifa.id}
      titulo={f.rifa.nombre}
      detalle={`${f.rifa.id} · ${hora(f.alAire.desde)} a ${hora(f.alAire.hasta)}`}
      dato={vista(f.horaAutorizada, ahora)}
      datoDetalle={textoFallas(f.fallas)}
    />
  ));
}

const DISPOSITIVO: Record<string, string> = { PC: "Computador" };
const DESTINO: Record<string, string> = { app: "la app" };

export function DetalleTransmisionVista({ d, hrefReporte }: { d: DetalleTransmision; hrefReporte?: string }) {
  const idRazon = `razon-transmision-${d.rifa.id}`;
  const otros = d.ubicaciones.length ? 100 - d.ubicaciones.reduce((t, x) => t + x.porcentaje, 0) : 0;
  const lugares = [...d.ubicaciones, ...(otros > 0 ? [{ nombre: "Otros", porcentaje: otros }] : [])];
  return (
    <Detalle
      estado={
        <span className="cl-etiqueta cl-etiqueta--exito">
          <Icono nombre="check" tam={16} />
          Grabación guardada
        </span>
      }
      inicio={<MiniPremio nombre={d.rifa.nombre} rifa={d.rifa.id} lado={64} />}
      titulo={d.rifa.nombre}
      referencia={`${d.rifa.id} · ${fecha(d.horaAutorizada)}, de ${hora(d.alAire.desde)} a ${hora(d.alAire.hasta)}`}
      acciones={
        <Acciones responsable={CONSULTA_REGISTRADA}>
          <NoDisponible texto="Ver la grabación" icono="reproducir" id={idRazon} />
          {hrefReporte && (
            <BotonDescarga href={hrefReporte} clase="cl-btn">
              Descargar el reporte
            </BotonDescarga>
          )}
          <div className="pn-razones">
            <Razon id={idRazon}>{RAZON_SIN_RED}</Razon>
          </div>
        </Acciones>
      }
    >
      <SeccionDetalle>
        <div className="pn-ct-publico">
          <Cifra etiqueta="Personas distintas" valor={d.unicos === undefined ? "—" : numero(d.unicos)} />
          <p>{d.pico === undefined ? "No hay una cuenta de quienes la vieron" : `Hasta ${numero(d.pico)} al mismo tiempo en nuestro reproductor`}</p>
        </div>
      </SeccionDetalle>
      <SeccionDetalle titulo="Grabación">
        <Datos
          filas={[
            { etiqueta: "Duración", valor: d.grabacion.duracion },
            { etiqueta: "Huella", valor: abreviar(d.grabacion.huella) },
            { etiqueta: "Hora autorizada", valor: hora(d.horaAutorizada) },
            { etiqueta: "Dónde se vio", valor: unirY(d.destinos.map((x) => DESTINO[x] ?? x)) },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo={d.fallasLista.length === 1 ? "Falla" : "Fallas"}>
        {d.fallasLista.length ? (
          <ListaReglas
            reglas={d.fallasLista.map((x, i) => {
              const [que = "", ...resto] = x.texto.split(" · ");
              return {
                clave: String(i),
                texto: que.charAt(0).toUpperCase() + que.slice(1),
                detalle: [conSegundos(x.cuando), ...resto].join(" · "),
                estado: "no-cumple" as const,
                dice: d.fallasLista.length === 1 && d.fallas.segundos !== undefined ? `${d.fallas.segundos} segundos` : "",
              };
            })}
          />
        ) : (
          <p className="pn-ct-falta">Ninguna: la señal no se cayó.</p>
        )}
      </SeccionDetalle>
      <SeccionDetalle titulo="Desde dónde la vieron">
        {lugares.length > 0 ? (
          <dl className="pn-ct-lugares">
            {lugares.map((x) => (
              <div key={x.nombre} className="pn-caja-gris">
                <dt className="pn-etiqueta">{x.nombre}</dt>
                <dd className="pn-numero">{porcentaje(x.porcentaje)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="pn-ct-falta">Sin datos</p>
        )}
        <Datos filas={d.dispositivos.map((x) => ({ etiqueta: DISPOSITIVO[x.nombre] ?? x.nombre, valor: porcentaje(x.porcentaje) }))} />
        <p className="pn-tenue pn-pequeno pn-ct-razon">{d.nota}</p>
      </SeccionDetalle>
    </Detalle>
  );
}

// ───────────────────────────── La vista ─────────────────────────────

/** Lo que una vista de TA4 pone en la página: sus pestañas, la cola y el detalle. */
export interface VistaTransparencia {
  /** Reemplaza «datos al …» bajo el título. */
  descripcion?: string;
  pestanas?: ReactNode;
  cola: ReactNode;
  detalle: ReactNode;
}

export async function vistaTransparencia({
  pestana,
  p,
  token,
  equipo,
  puedeExportar,
  ahora,
  hoy,
}: {
  pestana: PestanaTransparencia;
  p: Parametros;
  token: string;
  equipo: Persona[];
  puedeExportar: boolean;
  ahora: FechaHora;
  /** «2026-12-04». */
  hoy: string;
}): Promise<VistaTransparencia> {
  const repo = obtenerRepositorio();
  const ruta = `/fiscalizacion/${pestana}`;
  const pagina = Math.max(1, Math.floor(Number(uno(p, "pagina") ?? 1)) || 1);
  const busqueda = uno(p, "q");
  const filtro = { pagina, porPagina: POR_PAGINA, ...(busqueda ? { busqueda } : {}) };
  const base = plano(p, ["accion", "comprobante", "desde_ficha"]);
  const id = uno(p, "id");
  const exportar = (reporte: string, extra: Record<string, string> = {}) =>
    `/fiscalizacion/exportar?${new URLSearchParams({ reporte, formato: "pdf", desde: desdeFiscal(hoy), hasta: hoy, ...extra }).toString()}`;
  const comunes = { ruta, parametros: base, pagina, porPagina: POR_PAGINA };
  const porId = (x: string) => urlLista(ruta, base, { id: x });
  const vacia = (titulo: string, texto: string) => <ColaVacia icono="buscar" titulo={busqueda ? "Nada coincide" : titulo} texto={busqueda ? "Prueba con otro nombre o número." : texto} />;

  if (pestana === "sorteos") {
    const tipo = leerTipo(p);
    const t: TablaTransparencia<FilaSorteoFiscal> = exigir(await repo.fiscalSorteos(token, { ...filtro, pestana: tipo }));
    const d = id ? await repo.detalleSorteoFiscal(token, id as `RF-${string}`) : null;
    return {
      pestanas: (
        <Pestanas
          etiqueta="Tipo de sorteo"
          clave="tipo"
          actual={tipo}
          ruta={ruta}
          parametros={base}
          pestanas={[
            { codigo: "aleatorio", texto: "Número aleatorio", conteo: t.resumen.aleatorio ?? 0 },
            { codigo: "loteria", texto: "Lotería", conteo: t.resumen.loteria ?? 0 },
            { codigo: "reprogramados", texto: "Reprogramados", conteo: t.resumen.reprogramados ?? 0 },
          ]}
        />
      ),
      cola: (
        <Cola
          {...comunes}
          etiqueta="Sorteos"
          herramientas={<Herramientas ruta={ruta} parametros={base} buscar="Rifa o número" conservar={["tipo"]} />}
          rotulos={["Rifa", "Sorteo"]}
          total={t.filas.total}
          vacia={vacia("No hay sorteos aquí", "Aparecen cuando se hagan.")}
        >
          <FilasSorteos filas={t.filas.elementos} tipo={tipo} ahora={ahora} href={porId} {...(id ? { elegido: id } : {})} />
        </Cola>
      ),
      detalle: !d ? (
        <DetalleVacio titulo="Elige un sorteo" texto="Sus pruebas se comprueban en el momento contra lo publicado." />
      ) : d.ok ? (
        <DetalleSorteo
          d={d.valor}
          equipo={equipo}
          puedeExportar={puedeExportar}
          ahora={ahora}
          hrefTransmision={`/fiscalizacion/transmisiones?id=${d.valor.rifa.id}`}
          hrefActa={urlLista(ruta, base, { comprobante: "acta_resultado", desde_ficha: "si" })}
        />
      ) : (
        <DetalleConError mensaje={d.mensaje} />
      ),
    };
  }

  if (pestana === "sellos") {
    const t = exigir(await repo.fiscalSellos(token, filtro));
    const rifa = uno(p, "rifa");
    const n = Number(uno(p, "boleto") ?? Number.NaN);
    const elegido = rifa && Number.isInteger(n) ? `${rifa}-${n}` : undefined;
    const d = elegido ? await repo.detalleSelloFiscal(token, rifa as `RF-${string}`, n) : null;
    const { boletos = 0, sellados = 0, enCamino = 0 } = t.resumen;
    return {
      descripcion: `${numero(boletos)} boletos · ${numero(sellados)} sellados y ${numero(enCamino)} en camino`,
      cola: (
        <Cola
          {...comunes}
          etiqueta="Boletos sellados"
          herramientas={<Herramientas ruta={ruta} parametros={base} buscar="Rifa, número o huella" conservar={[]} />}
          rotulos={["Boleto", "Sellado"]}
          total={t.filas.total}
          vacia={vacia("No hay boletos sellados", "Aparecen a los minutos de cada compra.")}
        >
          <FilasSellos filas={t.filas.elementos} ahora={ahora} href={(r, b) => urlLista(ruta, base, { rifa: r, boleto: b })} {...(elegido ? { elegido } : {})} />
        </Cola>
      ),
      detalle: !d ? (
        <DetalleVacio titulo="Elige un boleto" texto="Recalculamos su huella y la comparamos con el registro público." />
      ) : d.ok ? (
        <DetalleSello d={d.valor} ahora={ahora} {...(puedeExportar ? { hrefTodos: exportar("sellos", { formato: "csv" }) } : {})} />
      ) : (
        <DetalleConError mensaje={d.mensaje} />
      ),
    };
  }

  const t = exigir(await repo.fiscalTransmisiones(token, filtro));
  const d = id ? await repo.detalleTransmision(token, id as `RF-${string}`) : null;
  return {
    cola: (
      <Cola
        {...comunes}
        etiqueta="Transmisiones"
        herramientas={<Herramientas ruta={ruta} parametros={base} buscar="Rifa" conservar={[]} />}
        rotulos={["Rifa", "Sorteo"]}
        total={t.filas.total}
        vacia={vacia("No hay transmisiones", "Aparecen después de cada sorteo con número aleatorio.")}
      >
        <FilasTransmisiones filas={t.filas.elementos} ahora={ahora} href={porId} {...(id ? { elegido: id } : {})} />
      </Cola>
    ),
    detalle: !d ? (
      <DetalleVacio titulo="Elige una transmisión" texto="Verás la grabación, quién la vio y si tuvo fallas." />
    ) : d.ok ? (
      <DetalleTransmisionVista d={d.valor} {...(puedeExportar ? { hrefReporte: exportar("transmisiones", { rifa: d.valor.rifa.id }) } : {})} />
    ) : (
      <DetalleConError mensaje={d.mensaje} />
    ),
  };
}
