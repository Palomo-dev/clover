'use client';

import { ASI_ES_LA_SELFIE, avanceOvalo, avisoVida, OVALO, trazosOvalo, type EstadoVida } from "@clover/tokens/prueba-vida";
import type { ReactNode } from "react";
import { useIdioma } from "../idiomas";
import { Icono } from "./Icono";

export interface VisorSelfieProps {
  /** El `<video>` de la cámara. */
  camara?: ReactNode;
  /** La selfie ya tomada: se ve en el mismo sitio de la cámara. */
  foto?: string | undefined;
  /** `null`: todavía se está explicando cómo es. */
  estado: EstadoVida | null;
  /** Los botones de ese momento: siempre quedan a la vista. */
  botones?: ReactNode;
  /** La otra forma de hacerlo: «Lo hago en persona». */
  enlace?: ReactNode;
}

const ICONO_HACIA = { izquierda: "atras", derecha: "adelante", cerca: "mas" } as const;
const ANCHO = 300;
const ALTO = ANCHO / OVALO;

/** El borde del óvalo, un tramo por foto: verde las que ya quedaron, blanco la que sigue. Llena a su contenedor. */
function AnilloSelfie({ estado, grosor = 9 }: { estado: EstadoVida | null; grosor?: number }) {
  const { t } = useIdioma();
  const { hechas, total, actual } = avanceOvalo(estado);
  return (
    <svg className="cl-selfie__anillo" viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={t(`${hechas} de ${total} fotos listas`)}>
      {trazosOvalo(ANCHO, ALTO, total, grosor).map((d, i) => (
        <path key={i} d={d} strokeWidth={grosor} className={i < hechas ? "is-hecho" : i === actual ? "is-actual" : undefined} />
      ))}
    </svg>
  );
}

/**
 * La selfie con prueba de vida en celular, igual a la de la app: la cara en un óvalo, el avance en su borde y, debajo,
 * en un panel negro, qué hacer y los botones. El panel nunca se corta: el óvalo se ajusta al espacio que queda.
 */
export function VisorSelfie({ camara, foto, estado, botones, enlace }: VisorSelfieProps) {
  const { t } = useIdioma();
  const aviso = estado ? avisoVida(estado) : null;
  const detenida = estado?.fase === "detenida";
  const icono = !aviso || aviso.cuenta ? null : aviso.tono === "bien" ? "check" : aviso.hacia ? ICONO_HACIA[aviso.hacia] : aviso.tono === "aviso" ? "alerta" : null;
  return (
    <div className="cl-selfie">
      <div className="cl-selfie__camara">
        {camara}
        {estado?.fase === "lista" && foto ? <img src={foto} alt={t("Tu selfie")} /> : null}
      </div>
      <div className="cl-selfie__zona">
        <div className="cl-selfie__ovalo">
          <AnilloSelfie estado={estado} />
          {aviso?.cuenta || icono ? (
            <span className={`cl-selfie__senal${aviso?.tono === "bien" ? " is-bien" : aviso?.cuenta ? " is-cuenta" : ""}`} aria-hidden="true">
              {aviso?.cuenta ? <b key={aviso.cuenta}>{aviso.cuenta}</b> : icono ? <Icono nombre={icono} tamano={32} /> : null}
            </span>
          ) : null}
        </div>
      </div>
      <div className="cl-selfie__panel">
        <div className={`cl-selfie__texto${aviso ? "" : " is-explica"}`} {...(detenida ? { role: "alert" } : { "aria-live": "assertive" as const })}>
          {aviso ? (
            <>
              {aviso.avance ? <small>{t(aviso.avance)}</small> : null}
              <h3>{t(aviso.titulo)}</h3>
              <p>{t(aviso.detalle)}</p>
            </>
          ) : (
            <>
              <h3>{t("Así es la selfie")}</h3>
              {ASI_ES_LA_SELFIE.map((linea) => (
                <p key={linea}>{t(linea)}</p>
              ))}
            </>
          )}
        </div>
        {botones ? <div className="cl-selfie__botones">{botones}</div> : null}
        {enlace ? <div className="cl-selfie__enlace">{enlace}</div> : null}
      </div>
    </div>
  );
}
