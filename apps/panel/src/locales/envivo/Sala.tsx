"use client";
/**
 * «Entrar al en vivo»: el video, los comentarios, la señal y los reportes con sus acciones. Pregunta al servidor cada
 * 3 segundos con la pestaña a la vista y cambia solo los datos: lo que la persona está escribiendo no se toca.
 */
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@clover/ui-web";
import { escribirComoClover, levantarCorte, quitarComentario, sinFalta } from "@/acciones/envivo";
import type { EstadoEnVivo } from "@/acciones/estado";
import type { ComentarioEnVivo, DetalleEnVivo, ReporteEnVivo } from "@/datos/tipos/servidor";
import { hora12 } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto } from "@/locales/marco";
import { Cuadro } from "./piezas";
import { alAire, desdeCuando, GRABACION, porQueTermino } from "./textos";
import { VideoVivo } from "./VideoVivo";

export const CADA_MS = 3_000;
const LARGO = 200;

/** El en vivo al día. `hacer` corre una acción y pone lo que devuelve; una consulta que salió antes ya no lo pisa. */
function useEnVivo(inicial: DetalleEnVivo) {
  const router = useRouter();
  const [estado, setEstado] = useState({ inicial, d: inicial });
  if (estado.inicial !== inicial) setEstado({ inicial, d: inicial });
  const [sinRed, setSinRed] = useState(false);
  const [aviso, setAviso] = useState<{ mal: boolean; texto: string } | null>(null);
  const [ocupado, empezar] = useTransition();
  const turno = useRef(0);
  const id = inicial.id;
  const poner = useCallback((d: DetalleEnVivo) => setEstado((e) => ({ ...e, d })), []);

  useEffect(() => {
    let vigente = true;
    let pidiendo = false;
    const pedir = async () => {
      if (pidiendo || document.visibilityState !== "visible") return;
      pidiendo = true;
      const mio = turno.current;
      try {
        const x = await fetch(`/en-vivo/${encodeURIComponent(id)}/datos`, { cache: "no-store" });
        // Sin sesión o sin permiso: la página decide a dónde ir.
        if (x.status === 401 || x.status === 403) return router.refresh();
        const d = x.ok ? ((await x.json()) as DetalleEnVivo) : null;
        if (!vigente) return;
        setSinRed(d === null);
        if (d && mio === turno.current) poner(d);
      } catch {
        if (vigente) setSinRed(true);
      } finally {
        pidiendo = false;
      }
    };
    const reloj = setInterval(() => void pedir(), CADA_MS);
    return () => {
      vigente = false;
      clearInterval(reloj);
    };
  }, [id, poner, router]);

  const hacer = (accion: () => Promise<EstadoEnVivo>, alSalirBien?: () => void) => {
    if (ocupado) return;
    empezar(async () => {
      turno.current += 1;
      const r = await accion().catch((): EstadoEnVivo => ({ ok: false, mensaje: "No pudimos hacerlo. Revisa tu conexión e intenta de nuevo." }));
      turno.current += 1;
      if (r.detalle) poner(r.detalle);
      setAviso(r.mensaje ? { mal: !r.ok, texto: r.mensaje } : null);
      if (r.ok) alSalirBien?.();
    });
  };
  return { d: estado.d, sinRed, aviso, ocupado, hacer };
}
type Hacer = ReturnType<typeof useEnVivo>["hacer"];

function Comentario({ c, quitar }: { c: ComentarioEnVivo; quitar?: (() => void) | undefined }) {
  return (
    <li className={c.quitado ? "is-quitado" : undefined}>
      {c.autor === "clover" ? (
        <span className="pn-sala__clover" aria-hidden="true">
          <Icono nombre="verificado" tam={16} />
        </span>
      ) : (
        <Avatar nombre={c.alias} tamano={32} rifador={c.autor === "rifador"} decorativo />
      )}
      <p>
        <b>{c.alias}</b> {c.autor !== "comprador" && <span className="pn-sala__quien">{c.autor === "clover" ? "Equipo" : "Rifador"}</span>} <span>{c.texto}</span>
        {c.quitado && <small>Quitado</small>}
      </p>
      {quitar && (
        <button type="button" className="pn-sala__quitar" onClick={quitar} aria-label={`Quitar el comentario de ${c.alias}: ${c.texto}`}>
          Quitar
        </button>
      )}
    </li>
  );
}

function Comentarios({ d, puede, ocupado, hacer }: { d: DetalleEnVivo; puede: boolean; ocupado: boolean; hacer: Hacer }) {
  const [texto, setTexto] = useState("");
  const caja = useRef<HTMLUListElement>(null);
  // Sigue lo último solo si ya estaba abajo: a quien está leyendo lo de antes no se le mueve la lista.
  const abajo = useRef(true);
  const ultimo = d.comentarios.at(-1)?.id;
  useEffect(() => {
    const el = caja.current;
    if (el && abajo.current) el.scrollTop = el.scrollHeight;
  }, [ultimo]);
  const enVivo = alAire(d);
  const enviar = () => {
    const enviado = texto;
    if (enviado.trim()) hacer(() => escribirComoClover(d.id, enviado), () => setTexto((t) => (t === enviado ? "" : t)));
  };
  return (
    <section className="pn-pieza pn-sala__comentarios" aria-labelledby="vivo-comentarios">
      <h2 id="vivo-comentarios">Comentarios</h2>
      {d.comentarios.length === 0 ? (
        <p className="pn-tenue pn-sala__nada">{enVivo ? "Todavía nadie ha escrito." : "No hubo comentarios."}</p>
      ) : (
        <ul
          ref={caja}
          tabIndex={0}
          aria-label="Comentarios del en vivo"
          onScroll={(e) => {
            const el = e.currentTarget;
            abajo.current = el.scrollHeight - el.clientHeight - el.scrollTop < 40;
          }}
        >
          {d.comentarios.map((c) => (
            <Comentario key={c.id} c={c} quitar={puede && !c.quitado ? () => hacer(() => quitarComentario(d.id, c.id)) : undefined} />
          ))}
        </ul>
      )}
      {puede && enVivo && (
        <form
          className="pn-sala__escribir"
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={LARGO} placeholder="Escribe como Clover" aria-label="Escribe como Clover" autoComplete="off" />
          <button type="submit" aria-label="Enviar" aria-disabled={ocupado || !texto.trim()} aria-busy={ocupado}>
            <Icono nombre="enviar" />
          </button>
        </form>
      )}
    </section>
  );
}

function Dato({ titulo, valor, icono = "check", mal = false }: { titulo: string; valor: string; icono?: NombreIcono; mal?: boolean }) {
  return (
    <li className={mal ? "is-mal" : icono === "check" ? "is-bien" : undefined}>
      <span aria-hidden="true">
        <Icono nombre={icono} tam={16} />
      </span>
      <div>
        <b>{titulo}</b>
        <small>{valor}</small>
      </div>
    </li>
  );
}

function Senal({ d }: { d: DetalleEnVivo }) {
  if (d.estado === "programado") return null;
  const g = d.grabacion;
  const porque = porQueTermino(d.finMotivo);
  return (
    <section className="pn-pieza" aria-label="Estado de la señal">
      <ul className="pn-sala__datos">
        {alAire(d) ? (
          <>
            {d.estado === "reconectando" ? <Dato titulo="Señal del rifador" valor="Se fue. Está volviendo a conectar" icono="sin-red" mal /> : <Dato titulo="Señal del rifador" valor="Buena" />}
            <Dato titulo="Grabación" valor="Guardando" />
          </>
        ) : (
          <>
            <Dato titulo="Señal del rifador" valor={porque ?? "Terminó"} icono="camara-no" />
            <Dato titulo="Grabación" valor={g ? GRABACION[g].replace("Grabación ", "").replace(/^./, (c) => c.toUpperCase()) : "Sin grabación"} icono={g === "lista" ? "check" : g === "procesando" ? "reloj" : "info"} />
          </>
        )}
      </ul>
    </section>
  );
}

const ATENDIDO = { con_corte: "Atendido: sí había falta", sin_falta: "Atendido: no había falta" } as const;

function Reporte({ r, puede, hacer, id }: { r: ReporteEnVivo; puede: boolean; hacer: Hacer; id: string }) {
  const comentarioId = r.comentarioId;
  return (
    <li>
      <div className="pn-sala__reporte">
        <b>{r.motivo}</b>
        <time dateTime={r.cuando}>{hora12(r.cuando)}</time>
      </div>
      {r.detalle && <p>{r.detalle}</p>}
      {r.comentario && (
        <blockquote>
          <span className="cl-solo-lector">Comentario reportado: </span>
          {r.comentario}
        </blockquote>
      )}
      {r.estado !== "abierto" && <p className="pn-tenue">{ATENDIDO[r.estado]}</p>}
      {puede && r.estado === "abierto" && comentarioId !== undefined && (
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => hacer(() => quitarComentario(id, comentarioId))}>
          Quitar el comentario
        </button>
      )}
    </li>
  );
}

function Reportes({ d, puede, hacer, ocupado }: { d: DetalleEnVivo; puede: boolean; hacer: Hacer; ocupado: boolean }) {
  if (d.estado === "programado") return null;
  const abiertos = d.reportesTodos.some((r) => r.estado === "abierto");
  return (
    <section className="pn-pieza" aria-labelledby="vivo-reportes">
      <h2 id="vivo-reportes">Reportes</h2>
      {d.reportesTodos.length === 0 ? (
        <p className="pn-tenue pn-sala__nada">Sin reportes</p>
      ) : (
        <ul className="pn-sala__reportes">
          {d.reportesTodos.map((r) => (
            <Reporte key={r.id} r={r} id={d.id} puede={puede} hacer={hacer} />
          ))}
        </ul>
      )}
      {puede && (abiertos || d.puedeCortar) && (
        <div className="pn-pieza__pie">
          {abiertos && (
            <button type="button" className="cl-btn cl-btn--secundario" aria-busy={ocupado} onClick={() => hacer(() => sinFalta(d.id))}>
              No hay falta
            </button>
          )}
          {d.puedeCortar && (
            <BotonEnlace href={`/en-vivo/${d.id}?accion=cortar`}>
              Cortar
            </BotonEnlace>
          )}
        </div>
      )}
    </section>
  );
}

function Corte({ d, puede, hacer, ocupado }: { d: DetalleEnVivo; puede: boolean; hacer: Hacer; ocupado: boolean }) {
  const c = d.corte;
  if (!c) return null;
  return (
    <section className="pn-pieza" aria-labelledby="vivo-corte">
      <h2 id="vivo-corte">{c.levantado ? "El corte se levantó" : "Clover cortó este en vivo"}</h2>
      <dl className="pn-filas">
        <div>
          <dt>Motivo</dt>
          <dd>{c.motivo}</dd>
        </div>
        {c.detalle && (
          <div>
            <dt>Detalle</dt>
            <dd>{c.detalle}</dd>
          </div>
        )}
        {c.por && (
          <div>
            <dt>Quién lo cortó</dt>
            <dd>{c.por}</dd>
          </div>
        )}
      </dl>
      <p className="pn-tenue pn-pieza__nota">{c.levantado ? "El rifador puede volver a salir en vivo." : "El rifador no puede volver a salir en vivo hasta que otra persona revise el corte."}</p>
      {puede && d.puedeLevantar && (
        <div className="pn-pieza__pie">
          <button type="button" className="cl-btn cl-btn--secundario" aria-busy={ocupado} onClick={() => hacer(() => levantarCorte(d.id))}>
            Levantar el corte
          </button>
        </div>
      )}
    </section>
  );
}

export function Sala({ inicial, ahora, puede, children }: { inicial: DetalleEnVivo; ahora: string; /** Tiene `en_vivo.cortar`. */ puede: boolean; /** Diálogos. */ children?: ReactNode }) {
  const { d, sinRed, aviso, ocupado, hacer } = useEnVivo(inicial);
  const [silencio, setSilencio] = useState(true);
  const enVivo = alAire(d);
  return (
    <>
      <div className="cl-negativo pn-escena__todo pn-sala">
        <header className="pn-escena__cabeza">
          <EnlaceQuieto className="pn-escena__volver" href="/en-vivo" aria-label="Volver a En vivo">
            <Icono nombre="atras" />
          </EnlaceQuieto>
          <div>
            <h1>{d.premio}</h1>
            <p className="pn-tenue">
              {d.rifa} · {desdeCuando(d, ahora)}
            </p>
          </div>
        </header>
        <p className={`pn-sala__aviso${aviso?.mal ? " is-mal" : ""}`} role={aviso?.mal ? "alert" : "status"}>
          {aviso?.texto ?? (sinRed ? "Sin conexión con el servidor. Volvemos a intentar solos." : "")}
        </p>
        <div className="pn-sala__rejilla">
          <div className="pn-sala__video">
            <Cuadro f={d} ancho={800}>
              {d.video && <VideoVivo fuente={d.video} etiqueta={enVivo ? `Video de ${d.rifador}` : `Grabación de ${d.rifador}`} silencio={enVivo && silencio} grabacion={!enVivo} />}
              {(enVivo || !d.video) && <span className="pn-vivo__chip pn-sala__nombre">{d.rifador}</span>}
              {enVivo && d.video && (
                <button type="button" className="pn-sala__sonido" aria-label={silencio ? "Oír el en vivo" : "Silenciar el en vivo"} onClick={() => setSilencio(!silencio)}>
                  <Icono nombre={silencio ? "silencio" : "volumen"} />
                </button>
              )}
            </Cuadro>
          </div>
          <Comentarios d={d} puede={puede} ocupado={ocupado} hacer={hacer} />
          <div className="pn-escena__pila pn-sala__abajo">
            <Corte d={d} puede={puede} hacer={hacer} ocupado={ocupado} />
            <Senal d={d} />
            <Reportes d={d} puede={puede} hacer={hacer} ocupado={ocupado} />
          </div>
        </div>
      </div>
      {children}
    </>
  );
}
