/** Piezas de A6 · Sorteos, sin estado: el calendario, el resultado en dos fuentes, la corrección, la reprogramación y la boletería. */
import type { ReactNode } from "react";
import { Avatar, Datos, ListaReglas, Pliegue, SeccionDetalle, type FilaDatos } from "@clover/ui-web";
import type { ClavePersona, FechaHora, Parametros as ParametrosApp } from "@/datos/tipos/comun";
import type {
  CalendarioSorteos, CalendarioVenta, CapturaFuente, ConteoNumeros, DetalleSorteo, FilaComparacion, PasoLineaTiempo, ReporteBoleteria,
} from "@/datos/tipos/operacion";
import { ESTADOS_NUMERO, MOTIVOS_CORRECCION } from "@/datos/tipos/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Dialogo } from "@/locales/Dialogo";
import { boleto, fecha, fechaCorta, fechaHora, hora, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto } from "@/locales/marco";
import { hrefArchivo } from "@/locales/servidor/rifas";
import { Linea, type PasoLinea } from "./documentos";
import { esHoy, minuscula, NOMBRE_PERSONA } from "./piezas";

export const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const ROL: Record<string, string> = {
  operaciones: "Operaciones", cumplimiento: "Cumplimiento", superadministrador: "Superadministrador", finanzas: "Finanzas", moderacion: "Moderación",
};

/** «hoy 12:00» o «03/12 22:30». */
export const corta = (iso: FechaHora, ahora: FechaHora) => (esHoy(iso, ahora) ? `hoy ${hora(iso)}` : fechaCorta(iso));
/** «hoy 23:00» o «03/12/2026 22:30». */
export const larga = (iso: FechaHora, ahora: FechaHora) => (esHoy(iso, ahora) ? `hoy ${hora(iso)}` : fechaHora(iso));

/** «7, 9 y 12». */
export const juntar = (x: string[]) => (x.length < 2 ? (x[0] ?? "") : `${x.slice(0, -1).join(", ")} y ${x[x.length - 1]}`);

// ───────────────────────────── Calendario ─────────────────────────────

export function mesSiguiente(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a ?? 2026, (m ?? 1) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** El mes, sobre el buscador: hoy en negro, lo que está por confirmar en Menta y un punto por sorteo. */
export function Calendario({ cal, ruta, p, abierto, porDecidir = [] }: { cal: CalendarioSorteos; ruta: string; p: Parametros; /** Día del sorteo abierto. */ abierto?: string; /** Días con una duda o una fecha por mover. */ porDecidir?: string[] }) {
  const [a, m] = cal.mes.split("-");
  const dia = param(p, "dia");
  const festivos = cal.semanas.flat().some((d) => d.delMes && d.festivo);
  const deEsteMes = porDecidir.some((d) => d.startsWith(cal.mes));
  const conCapturas = cal.semanas.flat().some((d) => d.delMes && d.porConfirmar && !porDecidir.includes(d.fecha));
  const mes = (delta: number) => urlCon(ruta, p, { mes: mesSiguiente(cal.mes, delta), dia: undefined });
  return (
    <div className="pn-calendario">
      <div className="pn-calendario__cabeza">
        <h2 className="cl-h3" id="cal-titulo">
          {MESES[Number(m) - 1]} de {a}
        </h2>
        <EnlaceQuieto href={mes(-1)} aria-label="Mes anterior" scroll={false}>
          <Icono nombre="atras" tam={16} />
        </EnlaceQuieto>
        <EnlaceQuieto href={mes(1)} aria-label="Mes siguiente" scroll={false}>
          <Icono nombre="adelante" tam={16} />
        </EnlaceQuieto>
      </div>
      <div className="pn-calendario__dias" role="group" aria-labelledby="cal-titulo">
        {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
          <span key={i} className="pn-calendario__rotulo" aria-hidden="true">
            {d}
          </span>
        ))}
        {cal.semanas.flat().filter((d) => d.delMes || d.fecha.slice(0, 7) < cal.mes).map((d) => {
          const num = Number(d.fecha.slice(8));
          if (!d.delMes) {
            return (
              <span key={d.fecha} className="pn-dia is-fuera" aria-hidden="true">
                <b>{num}</b>
              </span>
            );
          }
          const elegido = dia === d.fecha;
          const decidir = porDecidir.includes(d.fecha);
          const etiqueta = [
            `${num} de ${(MESES[Number(d.fecha.slice(5, 7)) - 1] ?? "").toLowerCase()}`,
            d.sorteos > 0 && `${d.sorteos} ${d.sorteos === 1 ? "sorteo" : "sorteos"}`,
            decidir ? "por decidir" : d.porConfirmar && "por confirmar",
            d.festivo && "festivo",
            d.esHoy && "hoy",
          ];
          const clase = ["pn-dia", d.esHoy ? "is-hoy" : decidir ? "is-por-decidir" : d.porConfirmar && "is-por-confirmar", d.festivo && "is-festivo", elegido && "is-elegido", !dia && abierto === d.fecha && !d.esHoy && !d.porConfirmar && !decidir && "is-abierto"];
          return (
            <EnlaceQuieto
              key={d.fecha}
              className={clase.filter(Boolean).join(" ")}
              href={urlCon(ruta, p, { dia: elegido ? undefined : d.fecha, id: undefined, accion: undefined, pagina: undefined })}
              aria-label={etiqueta.filter(Boolean).join(", ")}
              aria-current={elegido ? "date" : undefined}
              scroll={false}
            >
              <b>{num}</b>
              <span aria-hidden="true">
                {Array.from({ length: Math.min(4, d.sorteos) }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
            </EnlaceQuieto>
          );
        })}
      </div>
      <p className="pn-calendario__leyenda">
        <span>
          <i className="is-hoy" />
          Hoy
        </span>
        {deEsteMes && (
          <span>
            <i className="is-por-decidir" />
            Por decidir
          </span>
        )}
        {conCapturas && (
          <span>
            <i className="is-por-confirmar" />
            Por confirmar
          </span>
        )}
        {festivos && (
          <span>
            <i className="is-festivo" />
            Festivo
          </span>
        )}
      </p>
    </div>
  );
}

// ───────────────────────────── Resultado ─────────────────────────────

/** Flecha larga: de un número a otro. La hoja de íconos solo trae la corta. */
export function Flecha() {
  return (
    <svg className="pn-flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/** El número de un boleto en grande: Menta si hay a quién entregarle; gris si no se vendió. */
export function BoletoGrande({ numero: n, gris = false, tamano }: { numero: string; gris?: boolean; tamano?: "chico" }) {
  return <span className={`pn-boleto-grande${gris ? " is-gris" : ""}${tamano ? ` is-${tamano}` : ""}`}>{n}</span>;
}

/** Premio mayor → boleto → quién gana. Las cifras que no juegan van en gris. */
export function ResultadoSorteo({ d }: { d: DetalleSorteo }) {
  const g = d.ganador;
  const r = d.resultado;
  if (!r || !g) return null;
  const { cifras } = d.tamano;
  const mayor = r.premio.numero;
  // Con 100.000 boletos cuentan la última cifra de la serie y las cuatro del premio mayor.
  const conSerie = cifras > mayor.length;
  const cuenta = conSerie ? mayor.length : cifras;
  const serieCuenta = cifras - mayor.length;
  const sinVender = g.vendido === false;
  const quien = g.comprador;
  return (
    <SeccionDetalle>
      <div className="pn-resultado">
        <div>
          <span className="pn-etiqueta">{conSerie ? "Serie y premio mayor" : "Premio mayor"}</span>
          <p className="pn-resultado__mayor">
            {conSerie && (
              <>
                <span>{r.premio.serie.slice(0, -serieCuenta)}</span>
                {r.premio.serie.slice(-serieCuenta)}{" "}
              </>
            )}
            <span>{mayor.slice(0, mayor.length - cuenta)}</span>
            {mayor.slice(-cuenta)}
          </p>
        </div>
        <Flecha />
        <div>
          <span className="pn-etiqueta">Boleto</span>
          <BoletoGrande numero={g.numero} gris={sinVender} />
        </div>
        <div className="pn-resultado__quien">
          <h3 className="cl-h3">{sinVender ? "Ese número no se vendió" : quien ? (quien.nombre ?? quien.alias) : "Comprador por consultar en Finanzas"}</h3>
          <p className="pn-tenue">
            {sinVender
              ? "No hay ganador. La rifa se juega de nuevo en la fecha que apruebe el operador."
              : [quien?.nombre && `@${quien.alias.replace(/^@/, "")}`, g.comprado && `compró el ${fecha(g.comprado)} a las ${hora(g.comprado)}`, g.valor && pesos(g.valor)].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>
    </SeccionDetalle>
  );
}

export const esVideo = (nombre: string) => /\.(mp4|mov|webm)$/i.test(nombre);

function Fuente({ f, falla = false, ahora, href }: { f: CapturaFuente; falla?: boolean; ahora: FechaHora; href: string }) {
  return (
    <article className={`pn-fuente${falla ? " is-falla" : ""}`} aria-label={`Fuente ${f.fuente}`}>
      <span className="pn-etiqueta">Fuente {f.fuente}</span>
      <p className="pn-fuente__tipo">{f.tipo}</p>
      <p className="pn-fuente__numero">{f.premio.numero}</p>
      <p className="pn-tenue">
        Serie {f.premio.serie} · sorteo {f.numeroSorteo}
      </p>
      <p className="pn-fuente__quien">
        {NOMBRE_PERSONA[f.quien]} · {corta(f.cuando, ahora)}
      </p>
      <BotonEnlace compacto icono="ojo" href={href} scroll={false} aria-label={`${esVideo(f.evidencia.nombre) ? "Ver el video" : "Ver la publicación"} de la fuente ${f.fuente}`}>
        {esVideo(f.evidencia.nombre) ? "Ver el video" : "Ver la publicación"}
      </BotonEnlace>
    </article>
  );
}

function FuentePorCapturar({ fuente, quien }: { fuente: 1 | 2; quien?: ClavePersona }) {
  return (
    <article className="pn-fuente is-falta" aria-label={`Fuente ${fuente}`}>
      <span className="pn-etiqueta">Fuente {fuente}</span>
      <p className="pn-fuente__tipo">Por capturar</p>
      {quien && <p className="pn-tenue">La captura {NOMBRE_PERSONA[quien]}</p>}
    </article>
  );
}

const CAMPO: Record<FilaComparacion["campo"], [string, string]> = {
  numero: ["Premio mayor", "premio mayor"], serie: ["Serie", "serie"], sorteo: ["Sorteo", "sorteo"], fecha: ["Fecha", "fecha"],
};

/** Las dos capturas, lo que no coincide primero y lo que coincide plegado con la comparación campo por campo. */
export function DosFuentes({ d, ahora, hrefEvidencia }: { d: DetalleSorteo; ahora: FechaHora; hrefEvidencia: (fuente: 1 | 2) => string }) {
  const { 1: f1, 2: f2 } = d.fuentes;
  if (!f1 && !f2) return null;
  const mal = d.comparacion.filter((c) => !c.coinciden);
  const bien = d.comparacion.filter((c) => c.coinciden);
  const falla = d.coinciden === false;
  const pedido = d.pedidoNuevaCaptura;
  return (
    <SeccionDetalle titulo="Resultado en dos fuentes">
      <div className="pn-par">
        {f1 ? <Fuente f={f1} ahora={ahora} href={hrefEvidencia(1)} /> : <FuentePorCapturar fuente={1} {...(d.separacion.asignados.fuente1 ? { quien: d.separacion.asignados.fuente1 } : {})} />}
        {f2 ? <Fuente f={f2} falla={falla} ahora={ahora} href={hrefEvidencia(2)} /> : <FuentePorCapturar fuente={2} {...(d.separacion.asignados.fuente2 ? { quien: d.separacion.asignados.fuente2 } : {})} />}
      </div>
      {d.coinciden === null && <p className="pn-tras-lista">Falta una fuente para calcular el boleto ganador.</p>}
      {d.comparacion.length > 0 && (
        <div className="pn-comparacion">
          {mal.length > 0 && (
            <ListaReglas reglas={mal.map((c) => ({ clave: c.campo, texto: CAMPO[c.campo][0], detalle: `${c.fuente1} y ${c.fuente2}`, estado: "no-cumple" as const, dice: "No coincide" }))} />
          )}
          {bien.length > 0 && (
            <Pliegue titulo={`Coinciden ${juntar(bien.map((c) => CAMPO[c.campo][1]))}`}>
              <Datos
                className="pn-tras-lista"
                columnas={bien.length > 3 ? 4 : 3}
                filas={bien.map((c) => ({ etiqueta: CAMPO[c.campo][0], valor: c.fuente1 }))}
              />
            </Pliegue>
          )}
        </div>
      )}
      {pedido && (
        <div className="pn-nota pn-tras-lista">
          <Icono nombre="mensajes" />
          <p>
            <b className="pn-fuerte">
              {NOMBRE_PERSONA[pedido.quien]} pidió una nueva captura de la fuente {pedido.fuente}.
            </b>{" "}
            «{pedido.nota}» {corta(pedido.cuando, ahora)}
          </p>
        </div>
      )}
      {d.pedidoConfirmacion && (
        <div className="pn-nota pn-tras-lista">
          <Icono nombre="mensajes" />
          <p>
            <b className="pn-fuerte">
              {d.pedidoConfirmacion.pidio ?? "El equipo"} le pidió a {d.pedidoConfirmacion.a ?? "otra persona"} que confirme.
            </b>{" "}
            {[d.pedidoConfirmacion.nota && `«${d.pedidoConfirmacion.nota}»`, corta(d.pedidoConfirmacion.cuando, ahora)].filter(Boolean).join(" · ")}
          </p>
        </div>
      )}
      {d.anteriores.length > 0 && (
        <Pliegue className="pn-tras-lista" icono="reloj" titulo="Capturas anteriores" detalle={`${d.anteriores.length}`}>
          <Datos
            className="pn-tras-lista"
            columnas={2}
            filas={d.anteriores.map((f, i) => ({
              etiqueta: `Fuente ${f.fuente}${d.anteriores.length > 1 ? ` · ${i + 1}` : ""}`,
              valor: `${f.premio.numero}, serie ${f.premio.serie}`,
              nota: `${NOMBRE_PERSONA[f.quien]} · ${fechaCorta(f.cuando)}`,
            }))}
          />
        </Pliegue>
      )}
      <p className="pn-pequeno pn-pie-seccion">Una captura no se edita: se reemplaza y la anterior queda en el historial.</p>
    </SeccionDetalle>
  );
}

/** La evidencia en grande: las cuatro balotas (0 a 9) como salieron y, si es un video, el minuto exacto. */
export function DialogoEvidencia({ f, hrefCerrar }: { f: CapturaFuente; hrefCerrar: string }) {
  const video = esVideo(f.evidencia.nombre);
  const real = /^ARC-/.test(f.evidencia.nombre);
  const minuto = /(\d{1,2}:)?\d{1,2}:\d{2}/.exec(f.evidencia.nota ?? "")?.[0]?.replace(/^00:/, "");
  return (
    <Dialogo
      titulo={real ? `Publicación de la fuente ${f.fuente}` : f.evidencia.nombre}
      abierto
      hrefCerrar={hrefCerrar}
      ancho={680}
      detalle={[`Fuente ${f.fuente}`, minuto ? `minuto ${minuto}` : f.evidencia.nota, f.evidencia.peso !== "—" && f.evidencia.peso, `la subió ${NOMBRE_PERSONA[f.quien]} el ${fecha(f.cuando)} a las ${hora(f.cuando)}`].filter(Boolean).join(" · ")}
    >
      <div className="pn-evidencia-escena" role="img" aria-label={`${video ? "Video del sorteo" : "Publicación de la lotería"} (muestra): premio mayor ${f.premio.numero}, serie ${f.premio.serie}`}>
        <div className="pn-balotas">
          {[...f.premio.numero].map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </div>
        {video ? (
          <div className="pn-evidencia-escena__barra">
            <Icono nombre="reproducir" />
            <span>
              <i />
            </span>
            {minuto && <small>{minuto}</small>}
          </div>
        ) : (
          <p>
            Serie {f.premio.serie}
            {f.numeroSorteo && ` · sorteo N.º ${f.numeroSorteo}`}
          </p>
        )}
      </div>
      {real && (
        <p className="pn-enlaces pn-tras-lista">
          <a className="cl-enlace" href={hrefArchivo(f.evidencia.nombre)} target="_blank" rel="noreferrer">
            Abrir el archivo
          </a>
        </p>
      )}
      <div className="pn-dialogo__pie">
        <BotonEnlace tono="negro" href={hrefCerrar} replace scroll={false}>
          Cerrar
        </BotonEnlace>
      </div>
    </Dialogo>
  );
}

// ───────────────────────────── Quién puede hacer qué ─────────────────────────────

function ComoSeConfirma({ d }: { d: DetalleSorteo }) {
  const { quien, cuando } = d.separacion.aprobo;
  const aprobo = NOMBRE_PERSONA[quien];
  return (
    <SeccionDetalle titulo="Quién confirma el resultado">
      <ul className="pn-quienes" role="list">
        <li>
          <Avatar nombre="Clover" tamano={32} decorativo />
          <div>
            <b>Clover</b>
            <span>Lee dos fuentes cuando juega la lotería</span>
          </div>
          <span>Confirma si coinciden</span>
        </li>
        <li>
          <Avatar nombre="Una persona" tamano={32} decorativo />
          <div>
            <b>Una persona del equipo</b>
            <span>Que no haya aprobado esta rifa</span>
          </div>
          <span>Decide si hay una duda</span>
        </li>
        {aprobo && (
          <li>
            <Avatar nombre={aprobo} tamano={32} decorativo />
            <div>
              <b>{aprobo}</b>
              <span>{cuando ? `Aprobó la rifa el ${fecha(cuando)}` : "Aprobó la rifa"}</span>
            </div>
            <span>No puede decidir</span>
          </li>
        )}
      </ul>
    </SeccionDetalle>
  );
}

/** Quien aprobó la rifa no captura ni confirma; quien captura no confirma. */
export function QuienPuede({ d, roles, ahora }: { d: DetalleSorteo; roles: Record<string, string>; ahora: FechaHora }) {
  const s = d.separacion;
  // Con lotería el resultado lo lee Clover: nadie captura ni confirma, salvo que haya una duda.
  if (d.fecha && !s.confirmo && !s.fuente1 && !s.fuente2 && !s.asignados.fuente1 && !s.asignados.fuente2) return <ComoSeConfirma d={d} />;
  const rol = (c: ClavePersona) => ROL[roles[c] ?? ""] ?? "";
  const jugado = ahora >= d.sorteo || new Date(ahora) >= new Date(d.sorteo);
  const desde = jugado ? "Por capturar" : `Desde ${esHoy(d.sorteo, ahora) ? "las" : `el ${fecha(d.sorteo)} a las`} ${hora(d.sorteo)}`;
  const filas: { clave: string; nombre: string; detalle: string; puede: string }[] = [
    { clave: "aprobo", nombre: NOMBRE_PERSONA[s.aprobo.quien], detalle: `Aprobó la rifa el ${fecha(s.aprobo.cuando)}`, puede: "No puede capturar ni confirmar" },
  ];
  const faltan: string[] = [];
  for (const n of [1, 2] as const) {
    const hecho = n === 1 ? s.fuente1 : s.fuente2;
    const asignado = n === 1 ? s.asignados.fuente1 : s.asignados.fuente2;
    if (hecho) filas.push({ clave: `f${n}`, nombre: NOMBRE_PERSONA[hecho], detalle: `Capturó la fuente ${n}`, puede: "No puede confirmar" });
    else if (asignado) filas.push({ clave: `f${n}`, nombre: NOMBRE_PERSONA[asignado], detalle: `Captura la fuente ${n}`, puede: desde });
    else faltan.push(`fuente ${n}`);
  }
  if (s.confirmo) {
    filas.push({ clave: "confirmo", nombre: NOMBRE_PERSONA[s.confirmo.quien], detalle: rol(s.confirmo.quien), puede: `Confirmó el ${fechaHora(s.confirmo.cuando)}` });
  } else if (s.fuente1 && s.fuente2) {
    for (const c of s.puedenConfirmar) filas.push({ clave: `c-${c}`, nombre: NOMBRE_PERSONA[c], detalle: rol(c), puede: "Puede confirmar" });
  } else if (s.asignados.confirma) {
    filas.push({ clave: "confirma", nombre: NOMBRE_PERSONA[s.asignados.confirma], detalle: rol(s.asignados.confirma), puede: "Confirma" });
  } else {
    faltan.push("confirmación");
  }
  const dichas = new Set(filas.map((f) => f.nombre));
  const otras = s.confirmo ? [] : s.puedenConfirmar.filter((c) => !dichas.has(NOMBRE_PERSONA[c]));
  return (
    <SeccionDetalle titulo="Quién puede hacer qué">
      <ul className="pn-quienes" role="list">
        {filas.map((f) => (
          <li key={f.clave}>
            <Avatar nombre={f.nombre} tamano={32} decorativo />
            <div>
              <b>{f.nombre}</b>
              <span>{f.detalle}</span>
            </div>
            <span>{f.puede}</span>
          </li>
        ))}
        {faltan.length > 0 && !s.confirmo && (
          <li>
            <Avatar nombre="Por asignar" tamano={32} decorativo />
            <div>
              <b>Por asignar</b>
              <span>{faltan.length === 3 ? "Dos capturas y una confirmación" : juntar(faltan).replace(/^./, (c) => c.toUpperCase())}</span>
            </div>
            <span>{jugado ? "Sin asignar" : `Antes del ${fecha(d.cierreVentas)}`}</span>
          </li>
        )}
      </ul>
      {otras.length > 0 && (
        <p className="pn-pequeno pn-tenue pn-tras-lista">
          {otras.length === 1 ? "Puede" : "Pueden"} confirmar: {juntar(otras.map((c) => `${NOMBRE_PERSONA[c]} (${rol(c)})`))}.
        </p>
      )}
      {!s.confirmo && s.puedenConfirmar.length === 0 && <p className="pn-pequeno pn-tenue pn-tras-lista">Confirma otra persona del equipo que no haya aprobado la rifa ni capturado.</p>}
    </SeccionDetalle>
  );
}

// ───────────────────────────── Boletería, venta y números ─────────────────────────────

/** A-22: reporte de boletería al cierre, descargable. */
export function BoleteriaCierre({ reporte: r, cifras, href }: { reporte: ReporteBoleteria; cifras: number; href: string }) {
  return (
    <SeccionDetalle
      titulo="Boletería al cierre"
      accion={
        <span className="pn-descargas">
          {r.pdf && (
            <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={r.pdf} download>
              <Icono nombre="descargar" tam={16} />
              Descargar PDF
            </a>
          )}
          <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={href} download>
            <Icono nombre="descargar" tam={16} />
            Descargar CSV
          </a>
        </span>
      }
    >
      <div className="pn-proporcion" aria-hidden="true">
        <span style={{ flexGrow: r.vendidas.length }} />
        {r.noVendidas.length > 0 && <span style={{ flexGrow: r.noVendidas.length }} />}
      </div>
      <Datos
        filas={[
          { etiqueta: "Vendidas", valor: numero(r.vendidas.length) },
          { etiqueta: "No vendidas", valor: numero(r.noVendidas.length) },
          { etiqueta: "Anuladas", valor: numero(r.anuladas.length) },
        ]}
      />
      <p className="pn-tenue pn-tras-lista">
        Cerró el {fecha(r.generado)} a las {hora(r.generado)}. El día del sorteo no se vende.
      </p>
      {r.noVendidas.length > 0 && r.noVendidas.length <= 40 && (
        <Pliegue className="pn-tras-lista" icono="boleto" titulo="Ver los números que no se vendieron">
          <p className="pn-numeros-sueltos">{r.noVendidas.map((n) => n.slice(-cifras)).join(" · ")}</p>
        </Pliegue>
      )}
    </SeccionDetalle>
  );
}

/** A-01 y A-15: cuándo empieza y cuándo cierra la venta. */
export function filasVenta(venta: CalendarioVenta, parametros: ParametrosApp): FilaDatos[] {
  const regla = parametros.cierre_ventas_regla?.texto ?? "El día hábil anterior al sorteo";
  return [
    {
      etiqueta: "Empieza la venta",
      valor: venta.inicio ? fechaHora(venta.inicio) : "Cuando llegue la autorización",
      nota: `Empieza sola: la última entre la fecha pedida (${fechaHora(venta.inicioPedido)}) y la llegada de la autorización${venta.acto ? ` (${fechaHora(venta.acto)})` : ", que todavía no llega"}`,
    },
    { etiqueta: "Cierra la venta", valor: fechaHora(venta.cierre), nota: `${regla}. El día del sorteo no se vende` },
  ];
}

/** A-10: números por estado con el vocabulario de la norma. Sin conteo, explica cuándo se crean. */
export function NumerosRifa({ conteo, total }: { conteo?: ConteoNumeros; total: number }) {
  const filas = ESTADOS_NUMERO.filter((e) => (conteo?.[e.estado] ?? 0) > 0);
  return (
    <SeccionDetalle titulo="Estado de los números">
      {filas.length === 0 ? (
        <p>Se crean al autorizar la rifa: los {numero(total)} quedan en «Autorizada» (A) y pasan solos a «Disponible» (D) cuando empieza la venta.</p>
      ) : (
        <ul className="pn-numeros" aria-label="Números por estado">
          {filas.map((e) => (
            <li key={e.estado}>
              <span aria-hidden="true">{e.codigo}</span>
              <span>{e.texto}</span>
              <b>{numero(conteo?.[e.estado] ?? 0)}</b>
            </li>
          ))}
        </ul>
      )}
    </SeccionDetalle>
  );
}

/** Todo lo que no se decide aquí: la venta, los números, cómo se gana y el comprador. */
export function MasDelSorteo({ d, parametros, children }: { d: DetalleSorteo; parametros: ParametrosApp; children?: ReactNode }) {
  const g = d.ganador;
  const rango = `${numero(d.boletos)} boletos, del ${boleto(0, d.boletos)} al ${boleto(d.boletos - 1, d.boletos)}`;
  return (
    <SeccionDetalle>
      <Pliegue className="pn-secciones-pliegue" icono="documento" titulo="Más del sorteo" detalle="Venta, números y cómo se gana">
        <SeccionDetalle titulo="Venta y juego">
          <Datos
            columnas={2}
            filas={[
              ...(d.venta ? filasVenta(d.venta, parametros) : []),
              {
                etiqueta: "Cómo se gana",
                valor: `Con ${minuscula(d.tamano.regla)}`,
                nota: `${rango}. ${NOMBRE_LOTERIA[d.loteria]} del ${fecha(d.sorteo)}${d.tamano.porValidar ? ". Este tamaño está por validar con la autoridad" : ""}`,
              },
              ...(g?.comprador || g?.movimiento
                ? [{ etiqueta: "Comprador del boleto", valor: [g.comprador?.alias, g.comprador?.id].filter(Boolean).join(" · ") || "Por consultar", ...(g.movimiento ? { nota: `Pago ${g.movimiento}` } : {}) }]
                : []),
            ]}
          />
        </SeccionDetalle>
        <NumerosRifa {...(d.numeros ? { conteo: d.numeros } : {})} total={d.boletos} />
        {children}
      </Pliegue>
    </SeccionDetalle>
  );
}

// ───────────────────────────── Línea de tiempo ─────────────────────────────

const PASO: Record<string, string> = {
  "Confirmación del resultado": "Confirmar el resultado",
  "Aviso a quien ganó y a los compradores": "Avisar a quien ganó y a los compradores",
  "Aviso a los compradores": "Avisar a los compradores",
  "Entrega del premio (en Entregas)": "Entregar el premio",
};

export function LineaDeTiempo({ d }: { d: DetalleSorteo }) {
  const falla = d.coinciden === false;
  // Falta el reporte previo: es lo que sigue, aunque el servidor lo cuente como pendiente.
  const ahora = d.falta.tipo === "reporte_previo" ? d.pasos.findIndex((p) => p.estado === "pendiente") : -1;
  const estado = (p: PasoLineaTiempo, i: number): PasoLinea["estado"] => {
    if (falla && p.titulo === "Fuente 2 capturada") return "falla";
    if (falla && p.titulo === "Confirmación del resultado") return "falta";
    if (i === ahora) return "ahora";
    return p.estado === "hecho" ? "hecho" : p.estado === "actual" && d.falta.tipo !== "cierre_ventas" ? "ahora" : "falta";
  };
  const pasos: PasoLinea[] = d.pasos.map((p, i) => ({
    titulo: PASO[p.titulo] ?? p.titulo,
    estado: estado(p, i),
    ...(p.detalle || p.archivo || p.titulo.startsWith("Entrega")
      ? {
          detalle: [
            p.titulo.startsWith("Entrega") && "En Entregas",
            p.detalle?.replace(" · automático, el día hábil anterior al sorteo", "").replace("boletos vendidos", "vendidos"),
            p.archivo && `${p.archivo.nombre}, ${p.archivo.peso}`,
          ]
            .filter(Boolean)
            .join(" · "),
        }
      : {}),
  }));
  if (d.falta.tipo === "cierre_ventas" && d.venta?.inicio) pasos.unshift({ titulo: "A la venta", detalle: fechaHora(d.venta.inicio), estado: "hecho" });
  return (
    <SeccionDetalle titulo="Línea de tiempo">
      <Linea pasos={pasos} etiqueta="Línea de tiempo del sorteo" />
    </SeccionDetalle>
  );
}

// ───────────────────────────── Corrección ─────────────────────────────

const pila = (nombre?: string) => nombre?.split(" ")[0] ?? "";

export function Correccion({ d, ahora, hrefEvidencia }: { d: DetalleSorteo; ahora: FechaHora; hrefEvidencia: (fuente: 1 | 2) => string }) {
  const c = d.correccion;
  if (!c) return null;
  const { primera, segunda, rechazo, motivo } = c.doble;
  const abierta = !segunda && !rechazo;
  const antes = c.antes.ganador?.nombre ?? c.antes.ganador?.alias;
  const despues = c.despues.ganador?.nombre ?? c.despues.ganador?.alias;
  const razon = MOTIVOS_CORRECCION.find((m) => m.codigo === motivo.codigo)?.texto ?? motivo.codigo;
  const caja = (titulo: string, x: typeof c.antes | typeof c.despues, quien?: string, nueva = false) => (
    <div className={`pn-cambio__caja${nueva ? " is-nueva" : ""}`}>
      <span className="pn-etiqueta">{titulo}</span>
      <p className="pn-fuente__numero">{x.premio.numero}</p>
      <p>Serie {x.premio.serie}</p>
      <p>
        Boleto <b>{x.numero}</b>
        {quien && ` · ${quien}`}
      </p>
    </div>
  );
  return (
    <>
      <SeccionDetalle titulo="Antes y después">
        <div className="pn-cambio">
          {caja("Confirmado", c.antes, antes)}
          <Flecha />
          {caja("Corregido", c.despues, despues, true)}
        </div>
        {c.antes.confirmo && (
          <p className="pn-pequeno pn-tenue pn-tras-lista">
            {NOMBRE_PERSONA[c.antes.confirmo.quien]} confirmó el {c.antes.premio.numero} el {fechaHora(c.antes.confirmo.cuando)}.
          </p>
        )}
      </SeccionDetalle>
      <SeccionDetalle titulo="Doble aprobación">
        <Linea
          etiqueta="Doble aprobación de la corrección"
          pasos={[
            { titulo: `${NOMBRE_PERSONA[primera.quien]} pidió la corrección`, detalle: `${fechaHora(primera.cuando)} · ${razon}`, estado: "hecho" },
            segunda
              ? { titulo: `${NOMBRE_PERSONA[segunda.quien]} dio la segunda aprobación`, detalle: fechaHora(segunda.cuando), estado: "hecho" }
              : rechazo
                ? { titulo: `${NOMBRE_PERSONA[rechazo.quien]} rechazó la corrección`, detalle: `${fechaHora(rechazo.cuando)} · ${rechazo.motivo.detalle}`, estado: "falla" }
                : {
                    titulo: "Falta la segunda aprobación",
                    detalle: `Alguien de Operaciones, Cumplimiento o Superadministrador que no sea ${NOMBRE_PERSONA[primera.quien]} ni ${NOMBRE_PERSONA[d.separacion.aprobo.quien]}, que aprobó la rifa`,
                    estado: "ahora",
                  },
          ]}
        />
        <div className="pn-nota pn-tras-datos">
          <Icono nombre="mensajes" />
          <p>«{motivo.detalle}»</p>
        </div>
      </SeccionDetalle>
      <SeccionDetalle titulo="Nuevas fuentes">
        <div className="pn-par">
          {c.fuentes.map((f) => (
            <Fuente key={f.fuente} f={f} falla={!c.coinciden && f.fuente === 2} ahora={ahora} href={hrefEvidencia(f.fuente)} />
          ))}
        </div>
        {!c.coinciden && (
          <div className="pn-comparacion">
            <ListaReglas
              reglas={[{ clave: "nuevas", texto: "Premio mayor y serie", detalle: c.fuentes.map((f) => `${f.premio.numero} serie ${f.premio.serie}`).join(" y "), estado: "no-cumple", dice: "No coincide" }]}
            />
          </div>
        )}
      </SeccionDetalle>
      {abierta && (
        <SeccionDetalle titulo="Si se aprueba">
          <p>
            {antes && despues
              ? `Avisamos a ${antes} y a ${despues}, y la entrega empieza de nuevo con ${pila(despues)}. ${pila(antes)} recibe una explicación y el contacto de soporte.`
              : "Avisamos a los compradores y la entrega empieza de nuevo con quien gane."}{" "}
            La entrega está en pausa desde el {fechaHora(c.pausaEntregaDesde)}.
          </p>
        </SeccionDetalle>
      )}
    </>
  );
}

// ───────────────────────────── Reprogramación ─────────────────────────────

/** A-20: el ganador no se vendió: la nueva fecha que se pidió al operador y qué respondió. */
export function NuevaFecha({ d }: { d: DetalleSorteo }) {
  const r = d.reprogramacion;
  if (!r) return null;
  return (
    <SeccionDetalle titulo="Nueva fecha">
      <Datos
        filas={[
          { etiqueta: r.solicitada.cuando ? "Pedida" : "Se sortea de nuevo", valor: fechaHora(r.nuevaFecha) },
          { etiqueta: "Lotería", valor: NOMBRE_LOTERIA[r.loteria].replace(/^Lotería del? /, "") },
          ...(r.solicitada.cuando ? [{ etiqueta: "Solicitud", valor: fechaHora(r.solicitada.cuando), ...(NOMBRE_PERSONA[r.solicitada.quien] ? { nota: NOMBRE_PERSONA[r.solicitada.quien] } : {}) }] : []),
          {
            etiqueta: "Respuesta",
            valor: r.respuesta && !r.respuesta.cuando ? "La regla: el número no se vendió" : r.respuesta ? `${r.respuesta.tipo === "aprobada" ? "Aprobada" : "Negada"} el ${fechaHora(r.respuesta.cuando)}` : "Todavía no llega",
            ...(r.respuesta?.detalle ? { nota: r.respuesta.detalle } : {}),
          },
        ]}
      />
    </SeccionDetalle>
  );
}
