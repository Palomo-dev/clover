/**
 * TA4 · Autoridad, solo lectura (amplía A12): sorteos y sus pruebas, boletos sellados
 * (§7.1.7 y §15.2.11) y transmisiones. Marcado de diseno/sorteo/p/TA4a–c.html.
 * Solo consultar, ver pruebas y exportar: ninguna pieza escribe datos (sin `cl-acciones`).
 * Las consultas de detalle quedan en la bitácora (lo hace el repositorio).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { obtenerRepositorio } from "@/datos";
import type { Persona, Resultado } from "@/datos/tipos/comun";
import type {
  DetalleSelloFiscal, DetalleSorteoFiscal, DetalleTransmision, FilaSelloFiscal, FilaSorteoFiscal, FilaTransmision, PestanaSorteosFiscal,
  RegistroBlockchain, TablaTransparencia,
} from "@/datos/tipos/dinero";
import { ETIQUETA_SELLO, TEXTO_RESULTADO_SORTEO } from "@/datos/tipos/dinero";
import type { Parametros } from "@/locales/cola";
import { EnlaceFila } from "@/locales/cola";
import { Razon } from "@/locales/bloques";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { boleto, fecha, hora, numero, porcentaje } from "@/locales/formato";
import { BotonDescarga } from "./BotonDescarga";
import {
  PESTANAS_FISCAL, PESTANAS_TRANSPARENCIA, POR_PAGINA, TEXTO_PESTANA_FISCAL, TEXTO_PESTANA_TRANSPARENCIA, uno, urlLista, type PestanaTransparencia,
} from "./filtros";
import { PaginacionG2 } from "./piezas";

/** Razón de los enlaces que en ensayo no existen (ruta vacía). */
export const RAZON_ENSAYO = "En ensayo no hay explorador ni grabación reales.";

// ───────────────────────────── Formatos ─────────────────────────────

/** «0x7f3c…a9e1», «a3f9…5e2b». */
export function abreviar(t: string | undefined, inicio = 4, fin = 4): string {
  if (!t) return "—";
  return t.length > inicio + fin + 1 ? `${t.slice(0, inicio)}…${t.slice(-fin)}` : t;
}
const hash = (t?: string) => abreviar(t, t?.startsWith("0x") ? 6 : 4, 4);
/** «05/02 20:00». */
const diaHora = (iso: string) => `${fecha(iso).slice(0, 5)} ${hora(iso)}`;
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

// ───────────────────────────── Piezas ─────────────────────────────

function Cabecera({ titulo, sub, derecha }: { titulo: string; sub: string; derecha?: ReactNode }) {
  return (
    <div className="cl-panel-cabecera">
      <div className="cl-pila" style={{ gap: 4 }}>
        <span className="cl-rotulo">Solo lectura</span>
        <h1 className="cl-h2">{titulo}</h1>
        <span className="cl-dato cl-texto-2">{sub}</span>
      </div>
      {derecha}
    </div>
  );
}

function Lineas({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  return (
    <dl className="px-g2-lineas" aria-label={etiqueta}>
      {children}
    </dl>
  );
}
function Linea({ etiqueta, children, mono = false }: { etiqueta: string; children: ReactNode; mono?: boolean }) {
  return (
    <div>
      <dt>{etiqueta}</dt>
      <dd className={mono ? "cl-dato" : undefined}>{children}</dd>
    </div>
  );
}

function Comprobacion({ ok, titulo, texto }: { ok: boolean; titulo: string; texto: ReactNode }) {
  return (
    <div className={`cl-aviso${ok ? " cl-aviso--exito" : ""}`} role="status">
      <Icono nombre={ok ? "check-circulo" : "alerta"} />
      <div>
        <p className="cl-cuerpo-fuerte">{titulo}</p>
        <p className="cl-pie">{texto}</p>
      </div>
    </div>
  );
}

/** Botón deshabilitado con su razón enlazada (enlaces que en ensayo no existen). */
function NoDisponible({ texto, icono, id, clase = "cl-btn cl-btn--secundario" }: { texto: string; icono: NombreIcono; id: string; clase?: string }) {
  return (
    <button type="button" className={clase} disabled aria-describedby={id}>
      <Icono nombre={icono} />
      {texto}
    </button>
  );
}

function SinElegir({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="cl-estado">
      <span className="cl-icono-caja cl-icono-caja--l">
        <Icono nombre="documento" tam={32} />
      </span>
      <h2 className="cl-estado__titulo">{titulo}</h2>
      <p className="cl-estado__texto">{texto}</p>
    </div>
  );
}

function ErrorDetalle({ r }: { r: Resultado<unknown> }) {
  return r.ok ? null : (
    <div className="cl-detalle__cuerpo">
      <p className="cl-cuerpo cl-texto-2" role="alert">
        {r.mensaje}
      </p>
    </div>
  );
}

function exigir<T>(r: Resultado<T>): T {
  if (!r.ok) throw new Error(r.mensaje);
  return r.valor;
}

// ───────────────────────────── TA4a · Sorteos y pruebas ─────────────────────────────

const PESTANAS_SORTEOS: { codigo: PestanaSorteosFiscal; texto: string }[] = [
  { codigo: "aleatorio", texto: "Número aleatorio" },
  { codigo: "loteria", texto: "Lotería" },
  { codigo: "reprogramados", texto: "Reprogramados" },
];

export function TablaSorteos({
  t, ruta, p, tipo, elegido,
}: { t: TablaTransparencia<FilaSorteoFiscal>; ruta: string; p: Parametros; tipo: PestanaSorteosFiscal; elegido?: string }) {
  const loteria = tipo === "loteria";
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Sorteos · {PESTANAS_SORTEOS.find((x) => x.codigo === tipo)?.texto}</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col">Fecha</th>
          <th scope="col">Número</th>
          <th scope="col">{loteria ? "Premio mayor" : "Transacción"}</th>
          <th scope="col">Resultado</th>
        </tr>
      </thead>
      <tbody>
        {t.filas.elementos.map((f) => (
          <tr key={f.rifa.id} aria-selected={elegido === f.rifa.id ? true : undefined}>
            <td>
              <EnlaceFila href={urlLista(ruta, p, { id: f.rifa.id, accion: undefined })} etiqueta={`Ver las pruebas de ${f.rifa.nombre}, ${f.rifa.id}`}>
                <span className="cl-tabla__principal">{f.rifa.nombre}</span>
              </EnlaceFila>
              <span className="cl-tabla__sub">
                {f.rifa.id}
                {f.rifa.autorizacion ? ` · ${f.rifa.autorizacion}` : ""}
              </span>
            </td>
            <td className="cl-mono">{diaHora(f.fecha)}</td>
            <td className="cl-mono">{f.numero ? boleto(f.numero, f.rifa.boletos) : "—"}</td>
            <td className="cl-mono">{loteria ? (f.premioMayor ?? "—") : hash(f.transaccion)}</td>
            <td>{TEXTO_RESULTADO_SORTEO[f.resultado]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function DetalleSorteo({ d, equipo, puedeExportar }: { d: DetalleSorteoFiscal; equipo: Persona[]; puedeExportar: boolean }) {
  const aleatorio = d.tipo === "aleatorio";
  // «…127 31508» o «…12731508»: se resaltan las cifras que usa la rifa (las últimas del número).
  const completo = (d.numeroCompleto ?? "").replace(/\s/g, "");
  const nCifras = d.numero?.length ?? String(Math.max(1, d.rifa.boletos - 1)).length;
  const prefijo = completo.slice(0, -nCifras);
  const cifras = completo.length > nCifras ? completo.slice(-nCifras) : "";
  const enlaces = d.enlaces;
  const hayEnsayo = enlaces.some((e) => e.ruta === "");
  const idRazon = `razon-sorteo-${d.rifa.id}`;
  const icono = (texto: string): NombreIcono => (/grabaci/i.test(texto) ? "reproducir" : /explorador/i.test(texto) ? "enlace" : "documento");
  return (
    <>
      <div className="cl-detalle__cabeza">
        <span className="cl-rotulo">
          {d.rifa.id} · {fecha(d.fecha)} · {hora(d.fecha)}
        </span>
        <h2 className="cl-h3" id="ta4-titulo">
          {d.rifa.nombre}
        </h2>
      </div>
      <div className="cl-detalle__cuerpo">
        <Comprobacion
          ok={d.comprobacion.coincide}
          titulo={d.comprobacion.coincide ? (aleatorio ? "Comprobado ahora contra la cadena de bloques" : "Comprobado ahora contra la publicación oficial") : "Todavía no se puede comprobar"}
          texto={
            <>
              {d.comprobacion.texto.replace(/\.$/, "")} · <span className="cl-mono">{fecha(d.comprobacion.cuando)} · {hora(d.comprobacion.cuando)}</span>
            </>
          }
        />
        <Lineas etiqueta="Pruebas del sorteo">
          {aleatorio && d.transaccion && (
            <Linea etiqueta="Hash de la transacción" mono>
              {hash(d.transaccion)}
            </Linea>
          )}
          {d.fechaHora && (
            <Linea etiqueta="Fecha y hora" mono>
              {fecha(d.fechaHora)} · {conSegundos(d.fechaHora)}
            </Linea>
          )}
          {!aleatorio && d.premioMayor && (
            <Linea etiqueta="Premio mayor" mono>
              {d.premioMayor}
            </Linea>
          )}
          {d.numeroCompleto ? (
            <Linea etiqueta="Número aleatorio" mono>
              {cifras ? (
                <>
                  {prefijo}
                  <b className="px-g2-cifras">{cifras}</b>
                </>
              ) : (
                d.numeroCompleto
              )}
            </Linea>
          ) : (
            d.numero && (
              <Linea etiqueta="Número ganador" mono>
                {boleto(d.numero, d.rifa.boletos)}
              </Linea>
            )
          )}
          <Linea etiqueta="Hora autorizada · solicitud" mono>
            {hora(d.horaAutorizada)}
            {d.solicitud ? ` · ${conSegundos(d.solicitud)}` : ""}
          </Linea>
          <Linea etiqueta="Lista de vendidos" mono>
            {numero(d.vendidos.cantidad)} · {abreviar(d.vendidos.huella)}
          </Linea>
          {d.contrato && (
            <Linea etiqueta="Contrato" mono>
              {hash(d.contrato)}
            </Linea>
          )}
          {d.auditoria && <Linea etiqueta="Auditoría del contrato">{d.auditoria}</Linea>}
          {d.fuentes && <Linea etiqueta="Fuentes">{d.fuentes}</Linea>}
          <Linea etiqueta="Acta">
            {d.acta.firmadaPor.length ? `Firmada por ${unirY(d.acta.firmadaPor.map((c) => inicialApellido(c, equipo)))}` : "Sin firmar"}
          </Linea>
        </Lineas>
        {enlaces.length > 0 && (
          <div className="cl-grupo-botones">
            {enlaces.map((e) =>
              e.ruta === "" ? (
                <NoDisponible key={e.texto} texto={e.texto} icono={icono(e.texto)} id={idRazon} />
              ) : e.ruta.startsWith("/fiscalizacion/exportar") ? (
                puedeExportar ? (
                  <BotonDescarga key={e.texto} href={e.ruta} clase="cl-btn cl-btn--texto">
                    {e.texto}
                  </BotonDescarga>
                ) : null
              ) : (
                <BotonDescarga key={e.texto} href={e.ruta}>
                  {e.texto}
                </BotonDescarga>
              ),
            )}
          </div>
        )}
        {hayEnsayo && <Razon id={idRazon}>{RAZON_ENSAYO}</Razon>}
      </div>
    </>
  );
}

// ───────────────────────────── TA4b · Boletos sellados ─────────────────────────────

export function TablaSellos({ t, ruta, p, elegido }: { t: TablaTransparencia<FilaSelloFiscal>; ruta: string; p: Parametros; elegido?: string }) {
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Boletos sellados en cadena de bloques</caption>
      <thead>
        <tr>
          <th scope="col">Boleto</th>
          <th scope="col">Huella</th>
          <th scope="col">Bloque</th>
          <th scope="col">Sellado</th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {t.filas.elementos.map((f) => {
          const n = boleto(f.boleto, f.rifa.boletos);
          const clave = `${f.rifa.id}-${f.boleto}`;
          return (
            <tr key={clave} aria-selected={elegido === clave ? true : undefined}>
              <td>
                <EnlaceFila
                  href={urlLista(ruta, p, { rifa: f.rifa.id, boleto: f.boleto, accion: undefined })}
                  etiqueta={`Ver el registro del boleto ${n} de ${f.rifa.nombre}`}
                >
                  <span className="cl-tabla__principal cl-mono">{n}</span>
                </EnlaceFila>
                <span className="cl-tabla__sub">{f.rifa.nombre}</span>
              </td>
              <td className="cl-mono">{abreviar(f.huella)}</td>
              <td className={f.bloque ? "cl-mono" : "cl-texto-2"}>{f.bloque ? numero(f.bloque) : "—"}</td>
              <td className={f.sellado ? "cl-mono" : "cl-texto-2"}>{f.sellado ? diaHora(f.sellado) : "—"}</td>
              <td>{ETIQUETA_SELLO[f.estado].texto}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Los once campos de §15.2.11, con sus nombres tal cual. */
function filasRegistro(r: RegistroBlockchain): [string, ReactNode, boolean][] {
  const f = (iso?: string) => (iso ? `${fecha(iso)} ${hora(iso)}` : "—");
  return [
    ["id_blockchain", r.idBlockchain, false],
    ["fecha_firma_blockchain", f(r.fechaFirmaBlockchain), true],
    ["registro_anchor", r.registroAnchor, true],
    ["id_anchor", r.idAnchor ? abreviar(r.idAnchor) : "—", true],
    ["estado_anchor", r.estadoAnchor, false],
    ["ruta_pdf", r.rutaPdf || "—", true],
    ["hash_pdf", abreviar(r.hashPdf), true],
    ["altura_block", r.alturaBlock !== undefined ? String(r.alturaBlock) : "—", true],
    ["ruta_ots", r.rutaOts || "—", true],
    ["hash_ots", r.hashOts ? abreviar(r.hashOts) : "—", true],
    ["firma", abreviar(r.firma), true],
  ];
}

export function DetalleSello({ d }: { d: DetalleSelloFiscal }) {
  const n = boleto(d.boleto, d.rifa.boletos);
  const idRazon = `razon-sello-${d.rifa.id}-${d.boleto}`;
  // Las rutas de ensayo («sellos/L-0938.ots») no se pueden bajar: solo se ofrece una URL real.
  const archivos = [d.registro.rutaOts, d.registro.rutaPdf].find((r) => !!r && /^(\/|https?:)/.test(r));
  return (
    <>
      <div className="cl-detalle__cabeza">
        <span className="cl-rotulo">Registro en cadena de bloques</span>
        <h2 className="cl-h3" id="ta4-titulo">
          Boleto {n} · {d.titular}
        </h2>
      </div>
      <div className="cl-detalle__cuerpo">
        <Comprobacion
          ok={d.coincide}
          titulo={d.coincide ? "La huella coincide" : "La huella no coincide"}
          texto={
            d.coincide
              ? d.bloque
                ? `Recalculada con los datos del boleto y comprobada en el bloque ${numero(d.bloque)}.`
                : "Recalculada con los datos del boleto. El bloque todavía no llega; el boleto sigue válido."
              : "Los datos del boleto no dan la huella sellada. Avisa por el canal oficial."
          }
        />
        <table className="px-g2-tabla-mini">
          <caption className="cl-oculto">Registro del boleto {n} en la tabla «boletos en blockchain» (§15.2.11)</caption>
          <thead className="cl-oculto">
            <tr>
              <th scope="col">Campo</th>
              <th scope="col">Valor</th>
            </tr>
          </thead>
          <tbody>
            {filasRegistro(d.registro).map(([campo, valor, mono]) => (
              <tr key={campo}>
                <th scope="row" className="cl-mono">
                  {campo}
                </th>
                <td className={mono ? "cl-mono" : undefined}>{valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="cl-grupo-botones">
          <NoDisponible texto="Ver el boleto (§6.1)" icono="boleto" id={idRazon} />
          {archivos ? (
            <BotonDescarga href={archivos} clase="cl-btn cl-btn--texto">
              .ots y PDF
            </BotonDescarga>
          ) : (
            <NoDisponible texto=".ots y PDF" icono="descargar" id={idRazon} clase="cl-btn cl-btn--texto" />
          )}
        </div>
        <Razon id={idRazon}>En ensayo no hay boleto público, archivo .ots ni PDF reales.</Razon>
        <p className="px-g2-nota">
          Comprobado el <span className="cl-mono">{fecha(d.comprobado)} · {hora(d.comprobado)}</span>. La consulta queda en la bitácora.
        </p>
      </div>
    </>
  );
}

// ───────────────────────────── TA4c · Transmisiones ─────────────────────────────

export function TablaTransmisiones({ t, ruta, p, elegido }: { t: TablaTransparencia<FilaTransmision>; ruta: string; p: Parametros; elegido?: string }) {
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Transmisiones de los sorteos con número aleatorio</caption>
      <thead>
        <tr>
          <th scope="col">Sorteo</th>
          <th scope="col">Hora autorizada</th>
          <th scope="col">Al aire</th>
          <th scope="col" className="cl-tabla__num">
            Únicos
          </th>
          <th scope="col">Fallas</th>
        </tr>
      </thead>
      <tbody>
        {t.filas.elementos.map((f) => (
          <tr key={f.rifa.id} aria-selected={elegido === f.rifa.id ? true : undefined}>
            <td>
              <EnlaceFila href={urlLista(ruta, p, { id: f.rifa.id, accion: undefined })} etiqueta={`Ver el reporte de la transmisión de ${f.rifa.nombre}`}>
                <span className="cl-tabla__principal">{f.rifa.nombre}</span>
              </EnlaceFila>
              <span className="cl-tabla__sub">{f.rifa.id}</span>
            </td>
            <td className="cl-mono">{diaHora(f.horaAutorizada)}</td>
            <td className="cl-mono">
              {hora(f.alAire.desde)}–{hora(f.alAire.hasta)}
            </td>
            <td className="cl-tabla__num">{numero(f.unicos)}</td>
            <td>{f.fallas.cantidad ? `${f.fallas.cantidad}${f.fallas.segundos !== undefined ? ` · ${f.fallas.segundos} s` : ""}` : "0"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function DetalleTransmisionVista({ d, hrefReporte }: { d: DetalleTransmision; hrefReporte?: string }) {
  const pct = (l: { nombre: string; porcentaje: number }[]) => l.map((x) => `${x.nombre} ${porcentaje(x.porcentaje)}`).join(" · ");
  return (
    <>
      <div className="cl-detalle__cabeza">
        <span className="cl-rotulo">Reporte de la transmisión</span>
        <h2 className="cl-h3" id="ta4-titulo">
          {d.rifa.nombre} · {fecha(d.horaAutorizada)}
        </h2>
      </div>
      <div className="cl-detalle__cuerpo">
        <div className="px-g2-video" role="img" aria-label={`Grabación de ${d.grabacion.duracion}, huella ${abreviar(d.grabacion.huella)}`}>
          <div className="px-g2-video__arriba">
            <span className="px-g2-vivo px-g2-vivo--apagado">Grabación</span>
          </div>
          <div className="px-g2-video__centro">
            <Icono nombre="reproducir" tam={48} />
            <span className="px-g2-video__meta">
              {d.grabacion.duracion} · huella {abreviar(d.grabacion.huella)}
            </span>
          </div>
        </div>
        <Lineas etiqueta="Reporte de la transmisión">
          <Linea etiqueta="Destinos">{d.destinos.join(", ")}</Linea>
          <Linea etiqueta="Pico de conectados" mono>
            {numero(d.pico)} (en nuestro reproductor)
          </Linea>
          <Linea etiqueta="Dispositivo" mono>
            {pct(d.dispositivos)}
          </Linea>
          <Linea etiqueta="Ubicación" mono>
            {pct(d.ubicaciones)}
          </Linea>
          <Linea etiqueta={d.fallasLista.length > 1 ? "Fallas" : "Falla"}>
            {d.fallasLista.length
              ? d.fallasLista.map((x, i) => (
                  <span key={i} style={{ display: "block" }}>
                    <span className="cl-mono">{conSegundos(x.cuando)}</span> {x.texto}
                  </span>
                ))
              : "Ninguna"}
          </Linea>
        </Lineas>
        <p className="cl-pie cl-texto-2">{d.nota}</p>
        {hrefReporte && (
          <BotonDescarga href={hrefReporte} clase="cl-btn cl-btn--secundario cl-btn--bloque">
            Descargar el reporte
          </BotonDescarga>
        )}
      </div>
    </>
  );
}

// ───────────────────────────── Pestañas ─────────────────────────────

/** Pestañas de A12 y TA4 dentro de la página, para el equipo (su menú solo tiene «Fiscalización»). */
export function PestanasEquipo({ actual }: { actual: string }) {
  const todas: [string, string][] = [
    ...PESTANAS_FISCAL.map((x): [string, string] => [x, TEXTO_PESTANA_FISCAL[x]]),
    ...PESTANAS_TRANSPARENCIA.map((x): [string, string] => [x, TEXTO_PESTANA_TRANSPARENCIA[x]]),
  ];
  return (
    <nav className="cl-pestanas px-g2-pestanas px-g2-pestanas-fiscal" aria-label="Pestañas de fiscalización">
      {todas.map(([x, texto]) => (
        <Link key={x} href={`/fiscalizacion/${x}`} aria-current={x === actual ? "page" : undefined}>
          {texto}
        </Link>
      ))}
    </nav>
  );
}

/** Banda «Solo lectura» del equipo en TA4 (la autoridad la tiene en el menú). */
export function BandaSoloLectura({ exporta }: { exporta: boolean }) {
  return (
    <p className="cl-solo-lectura px-g2-banda">
      <Icono nombre="ojo" tam={16} />
      <span>
        <b>Solo lectura</b> ·{" "}
        {exporta
          ? "Puedes consultar, ver las pruebas y exportar. Nada de lo que hagas aquí cambia datos."
          : "Puedes consultar y ver las pruebas. Nada de lo que hagas aquí cambia datos. Tus consultas quedan en la bitácora."}
      </span>
    </p>
  );
}

/**
 * Una pestaña de TA4 completa (cola y detalle). `antes` va arriba de todo (pestañas y banda
 * de solo lectura para el equipo, que no tiene estas pestañas en el menú).
 */
export async function Transparencia({
  pestana,
  p,
  token,
  equipo,
  puedeExportar,
  hoy,
  antes,
}: {
  pestana: PestanaTransparencia;
  p: Parametros;
  token: string;
  equipo: Persona[];
  puedeExportar: boolean;
  hoy: string;
  antes?: ReactNode;
}) {
  const repo = obtenerRepositorio();
  const ruta = `/fiscalizacion/${pestana}`;
  const pagina = Math.max(1, Number(uno(p, "pagina") ?? 1) || 1);
  const busqueda = uno(p, "q");
  const filtro = { pagina, porPagina: POR_PAGINA, ...(busqueda ? { busqueda } : {}) };
  const exportar = (reporte: string, extra: Record<string, string> = {}) =>
    `/fiscalizacion/exportar?${new URLSearchParams({ reporte, formato: "pdf", desde: "2026-10-01", hasta: hoy, ...extra }).toString()}`;

  let cola: ReactNode;
  let detalle: ReactNode;
  let ancho = 520;
  let total = 0;
  let mostrados = 0;
  let sustantivo = "sorteos";

  if (pestana === "sorteos") {
    const tipo = (["aleatorio", "loteria", "reprogramados"].includes(uno(p, "tipo") ?? "") ? uno(p, "tipo") : "aleatorio") as PestanaSorteosFiscal;
    const t = exigir(await repo.fiscalSorteos(token, { ...filtro, pestana: tipo }));
    const id = uno(p, "id");
    const d = id ? await repo.detalleSorteoFiscal(token, id as `RF-${string}`) : null;
    total = t.filas.total;
    mostrados = t.filas.elementos.length;
    cola = (
      <>
        <Cabecera
          titulo={TEXTO_PESTANA_TRANSPARENCIA.sorteos}
          sub={`${t.resumen.periodo ?? ""} · ${numero(t.resumen.aleatorio ?? 0)} con número aleatorio · ${numero(t.resumen.loteria ?? 0)} con lotería`}
        />
        <nav className="cl-chips px-g2-chips-ta4" aria-label="Tipo de sorteo">
          {PESTANAS_SORTEOS.map((x) => (
            <Link
              key={x.codigo}
              className={`cl-chip${x.codigo === tipo ? " is-activo" : ""}`}
              href={urlLista(ruta, p, { tipo: x.codigo === "aleatorio" ? undefined : x.codigo, id: undefined, pagina: undefined })}
              aria-current={x.codigo === tipo ? "page" : undefined}
            >
              {x.texto}
            </Link>
          ))}
        </nav>
        <div className="cl-tabla-envoltura">
          {mostrados ? <TablaSorteos t={t} ruta={ruta} p={p} tipo={tipo} {...(id ? { elegido: id } : {})} /> : <SinElegir titulo="No hay sorteos en esta pestaña." texto="Aparecen aquí cuando se hagan." />}
        </div>
      </>
    );
    detalle = d ? (
      d.ok ? <DetalleSorteo d={d.valor} equipo={equipo} puedeExportar={puedeExportar} /> : <ErrorDetalle r={d} />
    ) : (
      <SinElegir titulo="Elige un sorteo" texto="Sus pruebas aparecen aquí y se comprueban en el momento contra lo publicado." />
    );
  } else if (pestana === "sellos") {
    sustantivo = "boletos";
    const t = exigir(await repo.fiscalSellos(token, filtro));
    const rifa = uno(p, "rifa");
    const nBoleto = Number(uno(p, "boleto"));
    const d = rifa && Number.isFinite(nBoleto) && uno(p, "boleto") ? await repo.detalleSelloFiscal(token, rifa as `RF-${string}`, nBoleto) : null;
    total = t.filas.total;
    mostrados = t.filas.elementos.length;
    cola = (
      <>
        <Cabecera
          titulo={TEXTO_PESTANA_TRANSPARENCIA.sellos}
          sub={`${numero(t.resumen.boletos ?? 0)} boletos · ${numero(t.resumen.sellados ?? 0)} sellados · ${numero(t.resumen.enCamino ?? 0)} en camino`}
          derecha={puedeExportar ? <BotonDescarga href={exportar("sellos", { formato: "csv" })}>Exportar (§15.2.11)</BotonDescarga> : undefined}
        />
        <form method="get" action={ruta} role="search" className="cl-panel-herramientas px-g2-buscar-ta4">
          <label className="cl-campo" style={{ flex: 1 }}>
            <span className="cl-oculto">Buscar por código, número o huella</span>
            <span className="cl-entrada cl-entrada--mono">
              <input name="q" type="search" defaultValue={busqueda ?? ""} placeholder="Buscar por código, número o huella" />
            </span>
          </label>
        </form>
        <div className="cl-tabla-envoltura">
          {mostrados ? (
            <TablaSellos t={t} ruta={ruta} p={p} {...(rifa && uno(p, "boleto") ? { elegido: `${rifa}-${nBoleto}` } : {})} />
          ) : (
            <SinElegir titulo="No hay boletos con esta búsqueda." texto="Busca por código, número o huella." />
          )}
        </div>
      </>
    );
    detalle = d ? (
      d.ok ? <DetalleSello d={d.valor} /> : <ErrorDetalle r={d} />
    ) : (
      <SinElegir titulo="Elige un boleto" texto="Su registro en la cadena de bloques (§15.2.11) aparece aquí, con la huella comprobada en el momento." />
    );
  } else {
    ancho = 560;
    sustantivo = "transmisiones";
    const t = exigir(await repo.fiscalTransmisiones(token, filtro));
    const id = uno(p, "id");
    const d = id ? await repo.detalleTransmision(token, id as `RF-${string}`) : null;
    total = t.filas.total;
    mostrados = t.filas.elementos.length;
    cola = (
      <>
        <Cabecera titulo={TEXTO_PESTANA_TRANSPARENCIA.transmisiones} sub={`Sorteos con número aleatorio · ${(t.resumen.periodo ?? "").toLowerCase()}`} />
        <div className="cl-tabla-envoltura">
          {mostrados ? (
            <TablaTransmisiones t={t} ruta={ruta} p={p} {...(id ? { elegido: id } : {})} />
          ) : (
            <SinElegir titulo="No hay transmisiones." texto="Aparecen aquí después de cada sorteo con número aleatorio." />
          )}
        </div>
      </>
    );
    detalle = d ? (
      d.ok ? (
        <DetalleTransmisionVista d={d.valor} {...(puedeExportar ? { hrefReporte: exportar("transmisiones", { rifa: d.valor.rifa.id }) } : {})} />
      ) : (
        <ErrorDetalle r={d} />
      )
    ) : (
      <SinElegir titulo="Elige una transmisión" texto="Su reporte aparece aquí: grabación, destinos, audiencia y fallas." />
    );
  }

  return (
    <div className="px-g2-pagina">
      {antes}
      <div className={`cl-panel-area px-g2-ta4${ancho > 520 ? " px-g2-ta4--ancho" : ""}`}>
        <section className="cl-panel-cola" aria-label={TEXTO_PESTANA_TRANSPARENCIA[pestana]}>
          {cola}
          {total > POR_PAGINA && (
            <PaginacionG2 mostrados={mostrados} total={total} pagina={pagina} porPagina={POR_PAGINA} sustantivo={sustantivo} ruta={ruta} parametros={p} />
          )}
        </section>
        <aside className="cl-detalle" aria-label="Detalle">
          {detalle}
        </aside>
      </div>
    </div>
  );
}
