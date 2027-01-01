"use client";
/**
 * A13 · El video en revisión, vertical como en Descubrir, y lo que dice. Comparten la posición:
 * tocar una marca de tiempo de la transcripción lleva el video a ese momento. Todavía no hay
 * archivo de video en los datos: se ve el premio y la barra de tiempo con los hallazgos.
 */
import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { FotoPremio, SelloGarantias } from "@clover/ui-web";
import type { BorradorDecision } from "@/datos/tipos/moderacion";
import { MOTIVOS_APROBAR_CON_FALLA, MOTIVOS_RECHAZO_VIDEO } from "@/datos/tipos/moderacion";
import { aprobarVideo, rechazarVideo } from "@/acciones/moderacion";
import { CampoMotivo, Rotulo } from "@/locales/CampoMotivo";
import { useErrorDe } from "@/locales/errores";
import { Icono } from "@/locales/Icono";
import { categoriaDe } from "@/locales/MiniPremio";
import { DialogoModeracion } from "./formularios";
import { mmss } from "./textos";

const Posicion = createContext<{ segundo: number; ir: (s: number) => void }>({ segundo: 0, ir: () => undefined });

export function Reproductor({ inicio = 0, children }: { inicio?: number; children: ReactNode }) {
  const [segundo, ir] = useState(inicio);
  return <Posicion.Provider value={{ segundo, ir }}>{children}</Posicion.Provider>;
}

/** «00:07» que lleva el video a ese segundo. */
export function IrA({ segundo }: { segundo: number }) {
  const { segundo: actual, ir } = useContext(Posicion);
  return (
    <button type="button" className="cl-enlace pn-boton-enlace pn-video__ir" aria-label={`Ir a ${mmss(segundo)}`} aria-pressed={actual === segundo} onClick={() => ir(segundo)}>
      {mmss(segundo)}
    </button>
  );
}

export function VideoVertical({
  id, duracion, marcas, rifador, rifa, datos, cinco, archivo,
}: {
  id: string;
  duracion: number;
  /** Segundos con hallazgo. */
  marcas: number[];
  rifador: string;
  rifa: string;
  /** «$ 45.000 · juega el 09/01/2027». */
  datos: string;
  /** Sin decir, no se pinta el sello. */
  cinco?: boolean;
  /** Ruta del video. Con ella se ve de verdad, con los controles del navegador. */
  archivo?: string;
}) {
  const { segundo, ir } = useContext(Posicion);
  const [capa, setCapa] = useState(true);
  const [sonido, setSonido] = useState(false);
  const pct = (s: number) => `${Math.min(100, (s / Math.max(1, duracion)) * 100)}%`;
  const hallazgos = marcas.length ? `; hallazgos en ${marcas.map(mmss).join(" y ")}` : "";
  if (archivo) {
    return (
      <div className="pn-video">
        <div className="pn-video__cuadro" role="group" aria-label={`Video ${id}`}>
          <video className="pn-video__archivo" src={archivo} controls playsInline preload="metadata" />
          {cinco !== undefined && (
            <span className="pn-video__nivel">
              <SelloGarantias nivel={cinco ? "cinco" : "verificada"} />
            </span>
          )}
        </div>
        <p className="pn-pequeno pn-tenue">
          {rifador} · {datos}
        </p>
      </div>
    );
  }
  return (
    <div className="pn-video">
      <div className="pn-video__cuadro" role="group" aria-label={`Video ${id}`}>
        <FotoPremio categoria={categoriaDe(rifa) ?? "premio"} />
        {capa && (
          <>
            {cinco !== undefined && (
              <span className="pn-video__nivel">
                <SelloGarantias nivel={cinco ? "cinco" : "verificada"} />
              </span>
            )}
            <div className="pn-video__pie">
              <p>{rifador}</p>
              <b>{rifa}</b>
              <p>{datos}</p>
            </div>
          </>
        )}
        <button type="button" className="cl-vidrio cl-vidrio--oscuro pn-video__play" aria-label="Ir al siguiente hallazgo" onClick={() => ir(marcas.find((m) => m > segundo) ?? 0)}>
          <Icono nombre="reproducir" tam={20} />
        </button>
      </div>
      <div className="pn-video__barra" role="img" aria-label={`Va en ${mmss(segundo)} de ${mmss(duracion)}${hallazgos}`} style={{ "--va": pct(segundo) } as CSSProperties}>
        {marcas.map((m) => (
          <i key={m} style={{ left: pct(m) }} />
        ))}
      </div>
      <div className="pn-video__controles">
        <span>
          {mmss(segundo)} / {mmss(duracion)}
        </span>
        <button type="button" aria-label="Ver como en Descubrir" title="Ver como en Descubrir" aria-pressed={capa} onClick={() => setCapa(!capa)}>
          <Icono nombre={capa ? "ojo" : "ojo-tachado"} tam={16} />
        </button>
        <button type="button" aria-label="Sonido" title="Sonido" aria-pressed={sonido} onClick={() => setSonido(!sonido)}>
          <Icono nombre={sonido ? "volumen" : "silencio"} tam={16} />
        </button>
      </div>
    </div>
  );
}

// ───────────────────────────── Diálogos ─────────────────────────────

interface Base {
  abierto: boolean;
  hrefCerrar: string;
  hrefDespues: string;
  id: string;
}

function MotivosDeRechazo({ marcados }: { marcados: string[] }) {
  const error = useErrorDe("motivos");
  return (
    <fieldset className="cl-campo pn-casillas" aria-describedby={error ? "a13r-motivos-error" : undefined}>
      <legend className="cl-campo__etiqueta">
        <Rotulo texto="Motivo (uno o más)" />
      </legend>
      {MOTIVOS_RECHAZO_VIDEO.map((o) => (
        <label key={o.codigo} className="cl-casilla">
          <input type="checkbox" name="motivos" value={o.codigo} defaultChecked={marcados.includes(o.codigo)} />
          <span className="cl-casilla__texto">{o.texto}</span>
        </label>
      ))}
      {error && (
        <p className="cl-campo__error" id="a13r-motivos-error" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}

function NotaParaElRifador({ inicial }: { inicial: string }) {
  const [nota, setNota] = useState(inicial);
  const error = useErrorDe("motivo_detalle");
  return (
    <div className={`cl-campo${error ? " is-error" : ""}`}>
      <label className="cl-campo__etiqueta" htmlFor="a13r-nota">
        <Rotulo texto="Nota para el rifador (la ve tal cual)" />
      </label>
      <span className="cl-entrada">
        <textarea
          id="a13r-nota" name="motivo_detalle" rows={4} required minLength={20} maxLength={500} value={nota}
          aria-invalid={error ? true : undefined} aria-describedby={error ? "a13r-nota-error a13r-cuenta" : "a13r-cuenta"} onChange={(e) => setNota(e.target.value)}
        />
      </span>
      {error && (
        <p className="cl-campo__error" id="a13r-nota-error" role="alert">
          {error}
        </p>
      )}
      <p className="cl-campo__ayuda pn-cuenta-letras" id="a13r-cuenta">
        {nota.length} / 500
      </p>
    </div>
  );
}

export function DialogoRechazarVideo({ rifador, borrador, ...b }: Base & { rifador: string; borrador?: BorradorDecision }) {
  return (
    <DialogoModeracion
      titulo="¿Rechazar este video?"
      detalle={`No se publica. ${rifador} lo ve en Mis videos con tu nota y puede subir uno corregido.`}
      ancho={640}
      tono="rechazar"
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={rechazarVideo}
      ocultos={{ id: b.id }}
      textoBoton="Rechazar video"
      campos={["motivos", "motivo_detalle"]}
    >
      <MotivosDeRechazo marcados={borrador?.motivos ?? []} />
      <NotaParaElRifador inicial={borrador?.textoUsuario ?? ""} />
      <div className="cl-campo">
        <label className="cl-campo__etiqueta" htmlFor="a13r-interna">
          <Rotulo texto="Nota interna (opcional)" />
        </label>
        <span className="cl-entrada">
          <input id="a13r-interna" name="nota_interna" defaultValue={borrador?.notaInterna ?? ""} maxLength={500} />
        </span>
      </div>
    </DialogoModeracion>
  );
}

export function DialogoAprobarVideo({
  chequeo, rifa, frenado = false, ...b
}: Base & {
  /** El chequeo que no cumple, si hay uno: pide explicar por qué. */
  chequeo?: string;
  rifa: string;
  /** La revisión automática lo frenó: aprobar pide una explicación. */
  frenado?: boolean;
}) {
  const explicar = Boolean(chequeo) || frenado;
  const [otro, setOtro] = useState(false);
  return (
    <DialogoModeracion
      titulo={chequeo ? "¿Aprobar aunque un chequeo no cumple?" : frenado ? "¿Aprobar algo que el sistema frenó?" : "¿Aprobar y publicar?"}
      detalle={
        chequeo
          ? `«${chequeo}» no cumple. Si lo apruebas, sale en Descubrir y queda a tu nombre en la bitácora.`
          : frenado
            ? "Elige por qué lo apruebas. Sale en Descubrir y queda a tu nombre en la bitácora."
            : `Sale ya mismo en Descubrir y en la rifa ${rifa}.`
      }
      {...(explicar ? {} : { ancho: 460 })}
      tono={explicar ? "negro" : "aprobar"}
      abierto={b.abierto}
      hrefCerrar={b.hrefCerrar}
      hrefDespues={b.hrefDespues}
      accion={aprobarVideo}
      ocultos={{ id: b.id }}
      textoBoton="Aprobar y publicar"
    >
      {explicar && (
        <div
          className="pn-dialogo__campos"
          onChange={(e) => {
            if (e.target instanceof HTMLSelectElement) setOtro(e.target.value === "otro");
          }}
        >
          <CampoMotivo
            id="a13a"
            opciones={MOTIVOS_APROBAR_CON_FALLA}
            minimo={20}
            detalleOpcional={!otro}
            etiquetaDetalle={otro ? "Explícalo (obligatorio)" : "Explícalo (opcional)"}
            ayuda={otro ? "Escribe al menos 20 letras. Lo ve el equipo, no el rifador." : "Lo ve el equipo, no el rifador."}
          />
        </div>
      )}
    </DialogoModeracion>
  );
}
