/**
 * Escenario negro de la cabina y la transmisión: cabecera con la cifra grande a la derecha,
 * piezas oscuras y el monitor. Los diálogos van en `dialogos`, fuera del negro.
 */
import type { ReactNode } from "react";
import { AreaPanel, Avatar, Ilustracion } from "@clover/ui-web";
import type { NombreCategoria } from "@clover/tokens/categorias";
import { AvisoAncho } from "@/locales/AvisoAncho";
import { numero } from "@/locales/formato";
import { Icono, type NombreIcono } from "@/locales/Icono";
import { EnlaceQuieto } from "@/locales/marco";
import { categoriaDe, FotoPortada } from "@/locales/MiniPremio";
import type { PasoLinea } from "./documentos";

export const LEYENDA = "Juega con responsabilidad · +18 · Aplican condiciones";

export function Escena({ volver, textoVolver, antes, titulo, detalle, derecha, lado, dialogos, accion, children }: {
  volver: string;
  textoVolver: string;
  antes: string;
  titulo: string;
  detalle: ReactNode;
  /** `<Cifra>` de la escena o una etiqueta. */
  derecha?: ReactNode;
  /** Columna de 440 px. */
  lado: ReactNode;
  dialogos?: ReactNode;
  /** Un botón en la cabecera: «Poner otra fecha». */
  accion?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AreaPanel id="contenido" tabIndex={-1} className="pn-escena" cabecera={<AvisoAncho />}>
      <div className="cl-negativo pn-escena__todo">
        <header className="pn-escena__cabeza">
          <EnlaceQuieto className="pn-escena__volver" href={volver} aria-label={textoVolver}>
            <Icono nombre="atras" />
          </EnlaceQuieto>
          <div>
            <p className="pn-escena__antes">{antes}</p>
            <h1>{titulo}</h1>
            <p className="pn-tenue">{detalle}</p>
          </div>
          {derecha}
          {accion}
        </header>
        <div className="pn-escena__rejilla">
          <div>{children}</div>
          <div>{lado}</div>
        </div>
      </div>
      {dialogos}
    </AreaPanel>
  );
}

/** La cifra de la derecha: rótulo, reloj y una línea. */
export function CifraEscena({ rotulo, valor, detalle, lista = false }: { rotulo: string; valor: ReactNode; detalle: ReactNode; lista?: boolean }) {
  return (
    <div className={`pn-escena__reloj${lista ? " is-listo" : ""}`}>
      <p className="pn-escena__antes">{rotulo}</p>
      {valor}
      <p className="pn-tenue">{detalle}</p>
    </div>
  );
}

export function Pieza({ titulo, marca, children }: { titulo?: string; marca?: ReactNode; children: ReactNode }) {
  return (
    <section className="pn-pieza" aria-label={titulo}>
      {titulo && (
        <div className="pn-pieza__cabeza">
          <h2>{titulo}</h2>
          {marca}
        </div>
      )}
      {children}
    </section>
  );
}

/** Aviso con ícono, título y una frase. */
export function AvisoEscena({ icono, titulo, mal = false, children }: { icono: NombreIcono; titulo: string; mal?: boolean; children: ReactNode }) {
  return (
    <section className={`pn-pieza pn-pieza--aviso${mal ? " is-mal" : ""}`} {...(mal ? { role: "alert" } : {})}>
      <Icono nombre={icono} tam={24} />
      <div>
        <h2>{titulo}</h2>
        <p className="pn-tenue">{children}</p>
      </div>
    </section>
  );
}

/** Filas «rótulo … valor». */
export function FilasEscena({ filas }: { filas: { que: string; valor: ReactNode; codigo?: boolean }[] }) {
  return (
    <dl className="pn-filas">
      {filas.map((f, i) => (
        <div key={`${f.que}-${i}`}>
          <dt>{f.que}</dt>
          <dd className={f.codigo ? "cl-tecnico" : undefined}>{f.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface FirmaEscena {
  nombre: string;
  rol: string;
  estado: string;
  lista: boolean;
}

/** Las dos personas del doble control. */
export function Firmas({ firmas }: { firmas: FirmaEscena[] }) {
  return (
    <ul className="pn-firmas" aria-label="Doble control">
      {firmas.map((f, i) => (
        <li key={i}>
          <Avatar nombre={f.nombre} decorativo />
          <span>
            <b>{f.nombre}</b>
            {f.rol && <small>{f.rol}</small>}
          </span>
          <span className={f.lista ? "is-lista" : undefined}>{f.estado}</span>
        </li>
      ))}
    </ul>
  );
}

export function PasosEscena({ pasos }: { pasos: PasoLinea[] }) {
  return (
    <ol className="pn-pasos" aria-label="Pasos del sorteo">
      {pasos.map((p, i) => (
        <li key={i} className={`is-${p.estado}`} aria-current={p.estado === "ahora" ? "step" : undefined}>
          <span aria-hidden="true">{p.estado === "hecho" ? <Icono nombre="check" tam={16} /> : p.estado === "falla" ? <Icono nombre="cerrar" tam={16} /> : i + 1}</span>
          <div>
            <b>
              {p.titulo}
              {p.estado === "hecho" && <span className="cl-oculto"> (hecho)</span>}
            </b>
            {p.detalle && <p>{p.detalle}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Los nombres de moto que no dicen «moto»: «Yamaha Tracer 9 GT 2027». */
const categoria = (nombre: string): NombreCategoria | null => categoriaDe(nombre) ?? (/yamaha|bmw|honda|suzuki|ktm/i.test(nombre) ? "motos" : null);

/** Lo que ven los compradores. */
export function Monitor({ nombre, rifa, vivo, terminada = false, conectados, titulo, detalle }: { nombre: string; rifa: string; vivo: boolean; terminada?: boolean; conectados?: number; titulo: string; detalle: string }) {
  const c = categoria(nombre);
  return (
    <div className="pn-monitor" role="img" aria-label={`Lo que ven los compradores: ${titulo}`}>
      {c ? <Ilustracion categoria={c} sobreTrebol /> : <Icono nombre="premio" tam={48} />}
      <FotoPortada rifa={rifa} ancho={800} />
      <div className="pn-monitor__marcas">
        <span className={`cl-etiqueta ${vivo ? "is-vivo" : "is-programada"}`}>{vivo ? "En vivo" : terminada ? "Terminada" : "Programada"}</span>
        {vivo && conectados !== undefined && (
          <span className="cl-etiqueta is-conectados">
            <Icono nombre="usuarios" tam={16} />
            {numero(conectados)}
          </span>
        )}
      </div>
      <div className="pn-monitor__texto">
        <b>{titulo}</b>
        <span>{detalle}</span>
      </div>
    </div>
  );
}
