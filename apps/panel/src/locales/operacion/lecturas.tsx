/**
 * Piezas de A6 sobre lo que Clover lee solo: las dos lecturas con su copia guardada, por qué hay una duda, quién la
 * decide y el cambio de fecha (lo que se propone, lo que espera otra firma y lo que ya cambió). Sin estado.
 */
import { Fragment, type ReactNode } from "react";
import { Avatar, Datos, SeccionDetalle } from "@clover/ui-web";
import type { FechaHora } from "@/datos/tipos/comun";
import type { CopiaGuardada, FechaSorteo, FuenteLeida, LecturaSorteo } from "@/datos/tipos/lectura";
import type { CapturaFuente, DetalleSorteo } from "@/datos/tipos/operacion";
import { Dialogo } from "@/locales/Dialogo";
import { fecha, fechaCorta, fechaHora, hora, NOMBRE_LOTERIA, numero } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto } from "@/locales/marco";
import { hrefArchivo } from "@/locales/servidor/rifas";
import { Linea, type PasoLinea } from "./documentos";
import { anioDe, diaCorto, diaLargo, mayuscula, venceLargo } from "./fechas-sorteo";
import { esHoy, minuscula, NOMBRE_PERSONA } from "./piezas";
import { NotaNoJuega } from "./no-juega";
import { BoletoGrande, Flecha, juntar } from "./sorteos";

type HrefCopia = (lectura: string) => string;

const momento = (iso: FechaHora, ahora: FechaHora) => (esHoy(iso, ahora) ? hora(iso) : fechaCorta(iso));
const nCompradores = (n: number) => `${numero(n)} ${n === 1 ? "comprador" : "compradores"}`;

/** El mensaje principal de la hoja: qué pasa y qué se espera. */
export function Banda({ icono, titulo, children }: { icono: NombreIcono; titulo: string; children: ReactNode }) {
  return (
    <div className="pn-banda is-alerta">
      <Icono nombre={icono} tam={24} />
      <div>
        <b>{titulo}</b>
        <p>{children}</p>
      </div>
    </div>
  );
}

interface DiaDicho {
  rotulo: string;
  dia: string;
  nota: string;
}

/** De un día a otro. */
export function DosFechas({ antes, ahora }: { antes: DiaDicho; ahora: DiaDicho }) {
  return (
    <div className="pn-fechas">
      <div className="pn-fechas__dia is-antes">
        <span>{antes.rotulo}</span>
        <b>{antes.dia}</b>
        <small>{antes.nota}</small>
      </div>
      <Flecha />
      <div className="pn-fechas__dia is-nueva">
        <span>{ahora.rotulo}</span>
        <b>{ahora.dia}</b>
        <small>{ahora.nota}</small>
      </div>
    </div>
  );
}

const notaDia = (iso: FechaHora, sorteo?: string) => [anioDe(iso), hora(iso), sorteo && `sorteo ${sorteo}`].filter(Boolean).join(" · ");

// ───────────────────────────── Lo que leyó Clover ─────────────────────────────

/** Las cifras que cambian de una fuente a otra, marcadas. */
function Marcado({ valor, otro }: { valor: string; otro?: string }) {
  if (otro === undefined || otro === valor) return valor;
  return [...valor].map((c, i) => (c === otro[i] ? <Fragment key={i}>{c}</Fragment> : <mark key={i}>{c}</mark>));
}

function VerEvidencia({ f, href }: { f: Omit<CapturaFuente, "fuente">; href: HrefCopia }) {
  if (f.lectura) {
    return (
      <BotonEnlace compacto icono="ojo" href={href(f.lectura)} scroll={false}>
        Ver la copia guardada
      </BotonEnlace>
    );
  }
  const ref = f.evidencia.nombre;
  const archivo = /^ARC-/.test(ref);
  if (!archivo && !/^https?:\/\//.test(ref)) return null;
  return (
    <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={archivo ? hrefArchivo(ref) : ref} target="_blank" rel="noopener noreferrer">
      <Icono nombre={archivo ? "ojo" : "enlace"} tam={16} />
      {archivo ? "Ver la evidencia" : "Abrir la página"}
    </a>
  );
}

function Leida({ rotulo, f, otra, falla = false, ahora, href }: { rotulo: string; f: Omit<CapturaFuente, "fuente">; otra?: CapturaFuente; falla?: boolean; ahora: FechaHora; href: HrefCopia }) {
  return (
    <article className={`pn-fuente${falla ? " is-falla" : ""}`} aria-label={rotulo}>
      <span className="pn-etiqueta">{rotulo}</span>
      <p className="pn-fuente__tipo">{f.tipo}</p>
      <p className="pn-fuente__numero">
        <Marcado valor={f.premio.numero} {...(otra ? { otro: otra.premio.numero } : {})} />
      </p>
      <p className="pn-tenue">
        Serie <Marcado valor={f.premio.serie} {...(otra ? { otro: otra.premio.serie } : {})} />
        {f.numeroSorteo && ` · sorteo ${f.numeroSorteo}`} · {fecha(`${f.fechaSorteo.slice(0, 10)}T12:00:00-05:00`)}
      </p>
      <p className="pn-fuente__quien">
        {f.deClover ? "Leída por Clover" : `La escribió ${NOMBRE_PERSONA[f.quien]}`} · {momento(f.cuando, ahora)}
      </p>
      <VerEvidencia f={f} href={href} />
    </article>
  );
}

function SinLeer({ f, ahora }: { f: FuenteLeida; ahora: FechaHora }) {
  return (
    <article className="pn-fuente is-falta" aria-label={`Fuente ${f.fuente}`}>
      <span className="pn-etiqueta">Fuente {f.fuente}</span>
      <p className="pn-fuente__tipo">{f.nombre}</p>
      <p className="pn-fuente__numero" aria-hidden="true">
        ····
      </p>
      <p className="pn-tenue">{f.leeSola ? "No se pudo leer" : "Falta permiso para leerla"}</p>
      <p className="pn-fuente__quien">{f.leeSola ? (f.ultimoIntento ? `Último intento · ${momento(f.ultimoIntento, ahora)}` : "Todavía sin intentar") : "La mira una persona"}</p>
      {f.pagina && (
        <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={f.pagina} target="_blank" rel="noopener noreferrer">
          <Icono nombre="enlace" tam={16} />
          Abrir la página
        </a>
      )}
    </article>
  );
}

/** Lo que coincide, dicho en una frase. */
export function Coincide({ children }: { children: ReactNode }) {
  return (
    <p className="pn-ok">
      <Icono nombre="check" />
      {children}
    </p>
  );
}

const CAMPO = { numero: "premio mayor", serie: "serie", sorteo: "sorteo", fecha: "fecha" } as const;

/** Las dos fuentes. Si dicen algo distinto, las cifras que cambian van marcadas. */
export function DosLecturas({ d, l, ahora, href }: { d: DetalleSorteo; l: LecturaSorteo; ahora: FechaHora; href: HrefCopia }) {
  const { 1: f1, 2: f2 } = d.fuentes;
  const distintas = d.coinciden === false;
  const deClover = Boolean(f1?.deClover && f2?.deClover);
  // Una tercera, escrita por una persona, no es ni la 1 ni la 2.
  const tercera = l.escrita && ![f1, f2].some((f) => f && !f.deClover) ? l.escrita : undefined;
  const falta = (n: 1 | 2) => l.fuentes.find((f) => f.fuente === n);
  const iguales = d.comparacion.filter((c) => c.coinciden).map((c) => CAMPO[c.campo]);
  const una = (n: 1 | 2) => {
    const f = d.fuentes[n];
    const otra = d.fuentes[n === 1 ? 2 : 1];
    const vacia = falta(n);
    if (f) return <Leida key={n} rotulo={`Fuente ${n}`} f={f} ahora={ahora} href={href} falla={distintas && n === 2} {...(distintas && otra ? { otra } : {})} />;
    return vacia ? <SinLeer key={n} f={vacia} ahora={ahora} /> : null;
  };
  return (
    <SeccionDetalle titulo={deClover && !distintas ? "Leído en dos fuentes" : f1 || f2 || !l.escrita ? "Lo que leyó Clover" : "Las dos fuentes"}>
      <div className="pn-par">
        {una(1)}
        {una(2)}
      </div>
      {tercera && (
        <div className="pn-par pn-tras-lista">
          <Leida rotulo="Lo que escribió una persona" f={tercera} ahora={ahora} href={href} />
        </div>
      )}
      {d.coinciden && iguales.length > 0 && (
        <Coincide>
          {iguales.length === 1 ? "Coincide" : "Coinciden"} {juntar(iguales)}
        </Coincide>
      )}
    </SeccionDetalle>
  );
}

const CIFRAS = ["", "una cifra", "dos cifras", "tres cifras", "las cuatro cifras"];
/** «Cambia una cifra del premio mayor.» */
function queCambia(d: DetalleSorteo): string {
  const cambios = d.comparacion
    .filter((c) => !c.coinciden)
    .map((c) => {
      if (c.campo !== "numero") return { serie: "la serie", sorteo: "el número del sorteo", fecha: "la fecha" }[c.campo];
      const n = [...c.fuente1].filter((x, i) => x !== c.fuente2[i]).length;
      return `${CIFRAS[n] ?? `${n} cifras`} del premio mayor`;
    });
  return cambios.length > 0 ? `Cambia ${juntar(cambios)}.` : "";
}

/** Por qué Clover no confirmó y qué se necesita. */
export function PorQueHayDuda({ d, l }: { d: DetalleSorteo; l: LecturaSorteo }) {
  const sin = l.fuentes.filter((f) => !d.fuentes[f.fuente]);
  const sinPermiso = sin.some((f) => !f.leeSola);
  const intento = sin.map((f) => f.ultimoIntento).find(Boolean);
  const titulo = l.titulo ?? "Hay una duda con el resultado";
  switch (l.duda) {
    case "no_coinciden":
      return (
        <Banda icono="alerta" titulo={titulo}>
          {queCambia(d)} Clover paró y nadie recibió avisos todavía.
        </Banda>
      );
    case "una_fuente":
      return sinPermiso ? (
        <Banda icono="reloj" titulo="Clover solo pudo leer una fuente">
          La otra todavía no la puede leer Clover. Con una sola fuente no confirma: falta que la mires tú.
        </Banda>
      ) : (
        <Banda icono="reloj" titulo={titulo}>
          {intento && `Clover lo intentó hasta las ${hora(intento)}. `}Con una sola fuente no confirma: falta que lo mires tú.
        </Banda>
      );
    case "sin_lectura":
      return (
        <Banda icono="alerta" titulo={sin.every((f) => !f.leeSola) ? "Clover todavía no puede leer esta lotería" : titulo}>
          Aquí sí hacen falta dos personas: una escribe el resultado y otra lo confirma.
        </Banda>
      );
    case "otro_dia":
      return (
        <Banda icono="fecha" titulo={titulo}>
          {sin.length === 0 ? "El número está claro. Solo falta que una persona acepte el cambio de día." : "Además, Clover solo pudo leer una fuente: mira tú la otra y acepta el cambio de día."}
        </Banda>
      );
    default:
      return (
        <Banda icono="usuarios" titulo={titulo}>
          {l.escrita ? `Lo escribió ${NOMBRE_PERSONA[l.escrita.quien]}. ` : ""}Abre lo que hay de cada fuente y compáralo antes de confirmar.
        </Banda>
      );
  }
}

/** La rifa dice un día y la lotería jugó otro. */
export function JugoOtroDia({ d, l }: { d: DetalleSorteo; l: LecturaSorteo }) {
  if (!l.jugoEl) return null;
  const sorteo = d.fuentes[1]?.numeroSorteo || d.fuentes[2]?.numeroSorteo || l.escrita?.numeroSorteo;
  const de = (iso: string) => diaLargo(iso).replace(/^\S+ \d+ /, "");
  return (
    <DosFechas
      antes={{ rotulo: "La rifa dice", dia: mayuscula(diaCorto(d.sorteo)), nota: `${de(d.sorteo)} · ese día no hubo sorteo` }}
      ahora={{ rotulo: "La lotería jugó", dia: mayuscula(diaCorto(l.jugoEl)), nota: [de(l.jugoEl), sorteo && `sorteo ${sorteo}`].filter(Boolean).join(" · ") }}
    />
  );
}

/** Con qué boleto ganaría lo que ya está claro. */
export function ResultadoPosible({ d, l }: { d: DetalleSorteo; l: LecturaSorteo }) {
  const o = l.opciones[0];
  if (!o) return null;
  const { cifras } = d.tamano;
  const corte = Math.max(0, o.numero.length - cifras);
  return (
    <SeccionDetalle>
      <div className="pn-resultado">
        <div>
          <span className="pn-etiqueta">Premio mayor</span>
          <p className="pn-resultado__mayor">
            <span>{o.numero.slice(0, corte)}</span>
            {o.numero.slice(corte)}
          </p>
        </div>
        <Flecha />
        <div>
          <span className="pn-etiqueta">Boleto</span>
          <BoletoGrande numero={o.boleto} gris={!o.titular} />
        </div>
        <div className="pn-resultado__quien">
          <h3 className="cl-h3">{o.titular ?? "Ese número no se vendió"}</h3>
          <p className="pn-tenue">{o.titular ? "Ganaría con este resultado" : "No habría ganador: la rifa se juega de nuevo."}</p>
        </div>
      </div>
    </SeccionDetalle>
  );
}

export function QuienDecide({ d, l }: { d: DetalleSorteo; l: LecturaSorteo }) {
  const aprobo = NOMBRE_PERSONA[d.separacion.aprobo.quien];
  const filas = [
    ...l.puedenDecidir.map((nombre) => ({ nombre, detalle: "No aprobó esta rifa", puede: "Puede decidir" })),
    ...(l.escrita && l.duda === "por_confirmar" ? [{ nombre: NOMBRE_PERSONA[l.escrita.quien], detalle: "Escribió el resultado", puede: "No puede confirmar" }] : []),
    ...l.aprobaron.map((nombre) => ({ nombre, detalle: `Aprobó la rifa${nombre === aprobo ? ` el ${fecha(d.separacion.aprobo.cuando)}` : ""}`, puede: "No puede decidir" })),
  ];
  const vistos = new Set<string>();
  return (
    <SeccionDetalle titulo="Quién puede decidir">
      <ul className="pn-quienes" role="list">
        {filas
          .filter((f) => !vistos.has(f.nombre) && vistos.add(f.nombre))
          .map((f) => (
            <li key={f.nombre}>
              <Avatar nombre={f.nombre} tamano={32} decorativo />
              <div>
                <b>{f.nombre}</b>
                <span>{f.detalle}</span>
              </div>
              <span>{f.puede}</span>
            </li>
          ))}
      </ul>
      {l.puedenDecidir.length === 0 && <p className="pn-pequeno pn-tenue pn-tras-lista">Hace falta otra persona del equipo que no haya aprobado la rifa.</p>}
    </SeccionDetalle>
  );
}

/** Cuando nadie pudo leer: quién escribe, quién confirma y qué pasa después. */
export function LoQueSigue({ l, yo }: { l: LecturaSorteo; yo: string }) {
  const otras = l.puedenDecidir.filter((n) => n !== yo);
  const pasos: PasoLinea[] = [
    { titulo: "Una persona escribe el resultado", estado: "ahora", ...(l.puede ? { detalle: `Tú, ${yo}` } : {}) },
    { titulo: "Otra persona lo confirma", estado: "falta", detalle: otras.length > 0 ? juntar(otras).replace(/ y ([^,]*)$/, " o $1") : "Falta alguien más en el equipo que pueda confirmar" },
    { titulo: "Avisamos a quien ganó y a los compradores", estado: "falta" },
  ];
  return (
    <SeccionDetalle titulo="Lo que sigue">
      <Linea pasos={pasos} etiqueta="Lo que sigue" />
    </SeccionDetalle>
  );
}

/** Ya jugó y las páginas todavía no publican. */
export function Leyendo({ l, ahora }: { l: LecturaSorteo; ahora: FechaHora }) {
  const intento = l.fuentes.flatMap((f) => (f.ultimoIntento ? [f.ultimoIntento] : [])).sort().at(-1);
  return (
    <SeccionDetalle>
      <div className="pn-nota">
        <Icono nombre="reloj" />
        <p>
          <b className="pn-fuerte">Clover está leyendo las páginas de la lotería.</b> Si las dos dicen lo mismo, confirma sola. Si hay una duda, te avisa.
          {intento && ` Último intento: ${momento(intento, ahora)}.`}
        </p>
      </div>
    </SeccionDetalle>
  );
}

/** La línea de tiempo cuando el resultado ya está confirmado. */
export function LineaDelResultado({ d, compradores }: { d: DetalleSorteo; compradores?: number }) {
  const { 1: f1, 2: f2 } = d.fuentes;
  const cuando = (iso: string) => venceLargo(iso).replace(",", "");
  const deClover = d.confirmado?.deClover;
  const [a, b] = [f1, f2].map((f) => f?.deClover && hora(f.cuando));
  const cuantas = compradores ? nCompradores(compradores) : undefined;
  const pasos: PasoLinea[] = [
    { titulo: "Ventas cerradas", estado: "hecho", detalle: `${cuando(d.cierreVentas)} · ${numero(d.vendidos)} de ${numero(d.boletos)} vendidos` },
    { titulo: "Sorteo jugado", estado: "hecho", detalle: [cuando(d.sorteo), d.numeroSorteo && `sorteo ${d.numeroSorteo}`].filter(Boolean).join(" · ") },
    ...(a || b ? [{ titulo: a && b ? "Clover leyó las dos fuentes" : "Clover leyó una fuente", estado: "hecho" as const, detalle: [a, b].filter(Boolean).join(" y ") }] : []),
    {
      titulo: `${d.confirmado?.quien ?? "Una persona"} confirmó el resultado`,
      estado: "hecho",
      ...(d.confirmadoEn ? { detalle: `${deClover ? hora(d.confirmadoEn) : fechaHora(d.confirmadoEn)}${deClover ? " · las dos fuentes dicen lo mismo" : ""}` } : {}),
    },
    { titulo: d.ganador?.vendido === false ? "Avisamos a los compradores" : "Avisamos a quien ganó y a los compradores", estado: "hecho", ...(cuantas ? { detalle: cuantas } : {}) },
    ...(d.ganador?.vendido === false ? [] : [{ titulo: "Entregar el premio", estado: "ahora" as const, detalle: "En Entregas" }]),
  ];
  return (
    <SeccionDetalle titulo="Línea de tiempo">
      <Linea pasos={pasos} etiqueta="Línea de tiempo del sorteo" />
    </SeccionDetalle>
  );
}

/** La página tal como estaba cuando Clover la leyó. */
export function DialogoCopia({ c, hrefCerrar }: { c: CopiaGuardada; hrefCerrar: string }) {
  return (
    <Dialogo titulo="Copia guardada" abierto hrefCerrar={hrefCerrar} ancho={680} detalle={`${c.fuente}. Así estaba la página el ${fecha(c.leida)} a las ${hora(c.leida)}.`}>
      <Datos
        columnas={2}
        filas={[
          { etiqueta: "Lo que leyó Clover", valor: c.resultado },
          { etiqueta: "Huella de la copia", valor: <code className="pn-huella">{c.huella.slice(0, 16)}…</code>, nota: "Si alguien la cambia, la huella deja de coincidir" },
        ]}
      />
      <pre className="pn-copia" tabIndex={0} aria-label="Contenido de la página">
        {c.pagina}
      </pre>
      <div className="pn-dialogo__pie">
        <a className="cl-btn cl-btn--secundario" href={c.url} target="_blank" rel="noopener noreferrer">
          <Icono nombre="enlace" />
          Abrir la página de hoy
        </a>
        <BotonEnlace tono="negro" href={hrefCerrar} replace scroll={false}>
          Cerrar
        </BotonEnlace>
      </div>
    </Dialogo>
  );
}

// ───────────────────────────── La fecha ─────────────────────────────

function EnlaceFuera({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="cl-enlace" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const cierreDe = (d: DetalleSorteo, f: FechaSorteo) => f.cierre ?? d.cierreVentas;

/** Clover avisa que ese día es festivo y propone el que juega la lotería. */
export function FechaPropuesta({ d, f, ahora, href }: { d: DetalleSorteo; f: FechaSorteo; ahora: FechaHora; href: HrefCopia }) {
  const p = f.propuesta;
  if (!p) return null;
  const loteria = NOMBRE_LOTERIA[d.loteria];
  const cierre = cierreDe(d, f);
  const c = p.casoAnterior;
  return (
    <>
      <SeccionDetalle>
        <Banda icono="fecha" titulo={`El ${diaLargo(p.antes)} es festivo`}>
          {p.despues
            ? `Ese día la ${loteria} no juega: juega el ${diaCorto(p.despues)}. Mueve la rifa para que los boletos digan el día correcto.`
            : `Todavía no sabemos qué día juega la ${loteria}. Pregúntale y pon la fecha que te diga.`}
        </Banda>
        <DosFechas
          antes={{ rotulo: "La rifa dice", dia: mayuscula(diaLargo(p.antes)), nota: notaDia(p.antes) }}
          ahora={
            p.despues
              ? { rotulo: "La lotería juega", dia: mayuscula(diaLargo(p.despues)), nota: notaDia(p.despues, p.numeroSorteo) }
              : { rotulo: "La lotería juega", dia: "Falta saberlo", nota: "Pregúntale a la lotería" }
          }
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Qué cambia y qué no">
        <Datos
          columnas={3}
          filas={[
            { etiqueta: "Boletos vendidos", valor: `${numero(d.vendidos)} de ${numero(d.boletos)}`, nota: "Siguen valiendo, con el mismo número" },
            { etiqueta: "Cierre de ventas", valor: venceLargo(cierre), nota: new Date(cierre) < new Date(ahora) ? "Ya cerró" : "No se mueve" },
            { etiqueta: "Cómo se gana", valor: `Con ${minuscula(d.tamano.regla)}`, nota: "Igual que antes" },
          ]}
        />
      </SeccionDetalle>
      <SeccionDetalle titulo="Por qué lo sabemos">
        <p>
          {c && `El ${diaLargo(c.tocaba)} también fue festivo y la lotería jugó el ${diaCorto(c.jugo)}. `}
          {p.loAnuncia ? "La página de la lotería ya anuncia el día nuevo." : p.despues ? "La página de la lotería todavía no anuncia el día nuevo: confírmalo antes de cambiarla." : "Esta lotería no ha dicho qué hace cuando su día es festivo."}
        </p>
        <p className="pn-links">
          {p.pagina && <EnlaceFuera href={p.pagina}>Ver la página de la lotería</EnlaceFuera>}
          {c && (
            <EnlaceQuieto className="cl-enlace" href={href(c.lectura)} scroll={false}>
              Ver el sorteo {c.numeroSorteo ?? `del ${diaCorto(c.jugo)}`}
            </EnlaceQuieto>
          )}
        </p>
      </SeccionDetalle>
    </>
  );
}

/** Con autorización: lo pidió una persona y lo firma otra. */
export function FechaPorFirmar({ d, f, yo }: { d: DetalleSorteo; f: FechaSorteo; yo: string }) {
  const p = f.pedido;
  if (!p) return null;
  const noJuega = f.diasDeJuego.length > 0 && !f.diasDeJuego.includes(p.despues.slice(0, 10));
  const acto = p.acto && (/^ARC-/.test(p.acto) ? hrefArchivo(p.acto) : /^https?:/.test(p.acto) ? p.acto : undefined);
  return (
    <>
      <SeccionDetalle titulo="Cambio de fecha">
        <DosFechas
          antes={{ rotulo: "La rifa dice", dia: mayuscula(diaLargo(p.antes)), nota: notaDia(p.antes) }}
          ahora={{ rotulo: "Pasa a", dia: mayuscula(diaLargo(p.despues)), nota: notaDia(p.despues) }}
        />
        {noJuega && <NotaNoJuega loteria={NOMBRE_LOTERIA[d.loteria]} fecha={p.despues.slice(0, 10)} antesDe="firmar" />}
        <Datos
          columnas={3}
          filas={[
            { etiqueta: "Motivo", valor: p.motivo },
            { etiqueta: "Autorización del cambio", valor: acto ? "Acto adjunto" : (p.acto ?? "Sin acto") },
            { etiqueta: "Boletos vendidos", valor: `${numero(d.vendidos)} de ${numero(d.boletos)}`, nota: "Siguen valiendo" },
          ]}
        />
        {(acto || p.enlace) && (
          <p className="pn-links">
            {acto && <EnlaceFuera href={acto}>Ver el acto</EnlaceFuera>}
            {p.enlace && <EnlaceFuera href={p.enlace}>Ver el aviso de la lotería</EnlaceFuera>}
          </p>
        )}
      </SeccionDetalle>
      <SeccionDetalle titulo="Firmas">
        <Linea
          etiqueta="Firmas del cambio de fecha"
          pasos={[
            { titulo: `${NOMBRE_PERSONA[p.primera.quien]} lo pidió`, estado: "hecho", detalle: fechaHora(p.primera.cuando) },
            { titulo: "Falta otra persona", estado: "ahora", detalle: p.puedesFirmar ? `Tú puedes firmar, ${yo.split(" ")[0]}` : (p.razon ?? "La firma otra persona del equipo") },
            { titulo: `Avisamos a ${nCompradores(f.compradores)}, al rifador y a la autoridad`, estado: "falta" },
          ]}
        />
      </SeccionDetalle>
    </>
  );
}

/** Ya cambió: quién, por qué y a quiénes les llegó. */
export function FechaCambiada({ d, f }: { d: DetalleSorteo; f: FechaSorteo }) {
  const c = f.cambios[0];
  if (!c?.despues) return null;
  const a = c.avisos;
  const canal = "En la app y por correo";
  return (
    <>
      <SeccionDetalle titulo="Nueva fecha">
        <DosFechas
          antes={{ rotulo: "Antes", dia: mayuscula(diaLargo(c.antes)), nota: notaDia(c.antes) }}
          ahora={{ rotulo: "Ahora", dia: mayuscula(diaLargo(c.despues)), nota: notaDia(c.despues) }}
        />
        <Datos
          columnas={3}
          filas={[
            { etiqueta: "La cambió", valor: c.hechoPor ?? "Clover", nota: fechaHora(c.hechoEn) },
            { etiqueta: "Motivo", valor: c.motivo },
            { etiqueta: "Cierre de ventas", valor: venceLargo(cierreDe(d, f)), nota: "No se movió" },
          ]}
        />
        {c.enlace && (
          <p className="pn-links">
            <EnlaceFuera href={c.enlace}>Ver el aviso de la lotería</EnlaceFuera>
          </p>
        )}
      </SeccionDetalle>
      <SeccionDetalle titulo="Avisos enviados">
        <div className="pn-aviso-leido">
          <span className="pn-etiqueta">Lo que leyeron los compradores</span>
          <b>Tu sorteo pasa al {diaLargo(c.despues)}</b>
          <p>
            {d.nombre}. {c.motivo}. Tu boleto sigue valiendo.
          </p>
        </div>
        <Datos
          columnas={3}
          filas={[
            { etiqueta: "Compradores", valor: `${numero(a?.avisados ?? 0)} de ${numero(f.compradores)}`, nota: a?.terminado === false ? "Se están enviando" : canal },
            { etiqueta: "Rifador", valor: d.rifador, nota: canal },
            { etiqueta: "Página de la rifa", valor: `Ya dice ${diaCorto(c.despues)}`, nota: "Con el motivo a la vista" },
          ]}
        />
      </SeccionDetalle>
    </>
  );
}

