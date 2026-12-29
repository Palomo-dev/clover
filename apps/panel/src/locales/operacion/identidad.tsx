"use client";
/** Las fotos de una verificación de identidad: miniaturas del detalle y visor «Comparar lado a lado» (A3 y A8). */
import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Cifra, Detalle, SeccionDetalle } from "@clover/ui-web";
import type { ImagenVerificacion } from "@/datos/tipos/operacion";
import { fechaCorta } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace } from "@/locales/marco";
import { hrefArchivo } from "@/locales/servidor/enlaces";

type Codigo = ImagenVerificacion["codigo"];

export const NOMBRE_FOTO: Record<Codigo, string> = { cedula_frente: "Cédula · frente", cedula_reverso: "Cédula · respaldo", selfie: "Selfie en vivo" };
const SIN_VER: Record<NonNullable<ImagenVerificacion["falta"]>, string> = {
  borrada: "Ya se borró: pasó el plazo para guardarla.",
  reservada: "Solo la ve quien revisa identidades.",
  sin_foto: "No mandó esta foto.",
};

const RENGLONES = [90, 70, 80, 50];

/** Dibujo de muestra de una cédula: el panel de ejemplo no guarda fotos de personas. */
function CedulaDeMuestra({ reverso }: { reverso: boolean }) {
  return (
    <span className="pn-cedula" role="img" aria-label={`Cédula, ${reverso ? "respaldo" : "frente"} (muestra)`}>
      {!reverso && (
        <span className="pn-cedula__foto">
          <Icono nombre="perfil" tam={24} />
        </span>
      )}
      <span className="pn-cedula__renglones">
        {RENGLONES.map((x) => (
          <i key={x} style={{ width: `${x}%` }} />
        ))}
      </span>
      {reverso && <span className="pn-cedula__barras" />}
    </span>
  );
}

function SelfieDeMuestra() {
  return (
    <span className="pn-selfie" role="img" aria-label="Selfie en vivo (muestra)">
      <Icono nombre="perfil" tam={48} />
    </span>
  );
}

const SinImagen = ({ children }: { children: ReactNode }) => <span className="pn-sin-imagen">{children}</span>;

/** La foto de verdad si el servidor la tiene; sin servidor, el dibujo de muestra. */
export function Imagen({ imagen }: { imagen: ImagenVerificacion }) {
  const [fallo, setFallo] = useState(false);
  if (!imagen.disponible) return <SinImagen>{SIN_VER[imagen.falta ?? "sin_foto"]}</SinImagen>;
  if (fallo) return <SinImagen>No pudimos abrir la foto. Recarga la página.</SinImagen>;
  if (!imagen.archivo) return imagen.codigo === "selfie" ? <SelfieDeMuestra /> : <CedulaDeMuestra reverso={imagen.codigo === "cedula_reverso"} />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- la sirve el servidor con la sesión de quien revisa
    <img
      className="pn-foto-identidad"
      src={hrefArchivo(imagen.archivo)}
      alt={NOMBRE_FOTO[imagen.codigo]}
      draggable={false}
      // Si falló antes de que la página despertara, `onError` ya no avisa.
      ref={(n) => {
        if (n?.complete && n.naturalWidth === 0 && n.src.startsWith("http")) setFallo(true);
      }}
      onError={() => setFallo(true)}
    />
  );
}

export function ImagenesIdentidad({ imagenes }: { imagenes: ImagenVerificacion[] }) {
  if (imagenes.every((x) => !x.disponible && x.falta === "sin_foto")) {
    return <p className="pn-tenue">No mandó fotos: su identidad se revisa por videollamada o en persona.</p>;
  }
  return (
    <div className="pn-imagenes">
      {imagenes.map((im) => (
        <figure key={im.codigo}>
          <Imagen key={im.archivo ?? im.codigo} imagen={im} />
          <figcaption>
            {NOMBRE_FOTO[im.codigo]}
            {im.codigo === "selfie" && im.tomada ? ` · ${fechaCorta(im.tomada)}` : ""}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

const PASO = 40;
const FLECHAS: Record<string, readonly [number, number]> = { ArrowLeft: [PASO, 0], ArrowRight: [-PASO, 0], ArrowUp: [0, PASO], ArrowDown: [0, -PASO] };

/** Una foto con su propio acercamiento: el retrato de la cédula es pequeño y la selfie no. Se arrastra para moverla. */
export function Lupa({ nombre, pie, oscuro = false, grises, children }: { nombre: string; pie: ReactNode; oscuro?: boolean; grises: boolean; children: ReactNode }) {
  const [zoom, setZoom] = useState(1);
  const [giro, setGiro] = useState(0);
  const [en, setEn] = useState({ x: 0, y: 0 });
  const [desde, setDesde] = useState<{ x: number; y: number } | null>(null);
  const cambiar = (z: number) => {
    const nuevo = Math.min(5, Math.max(1, z));
    setZoom(nuevo);
    if (nuevo === 1) setEn({ x: 0, y: 0 });
  };
  const estilo: CSSProperties = {
    transform: `translate(${en.x}px, ${en.y}px) scale(${zoom}) rotate(${giro}deg)`,
    filter: grises ? "grayscale(1)" : undefined,
    ...(desde ? { transition: "none" } : {}),
  };
  const empezar = (e: PointerEvent<HTMLSpanElement>) => {
    if (zoom === 1) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDesde({ x: e.clientX - en.x, y: e.clientY - en.y });
  };
  const teclas = (e: KeyboardEvent) => {
    const f = FLECHAS[e.key];
    if (!f || zoom === 1) return;
    e.preventDefault();
    setEn((p) => ({ x: p.x + f[0], y: p.y + f[1] }));
  };
  const boton = "cl-btn cl-btn--secundario cl-btn--compacto";
  return (
    <figure>
      <span
        className={`pn-comparar__marco${oscuro ? " is-oscuro" : ""}${zoom > 1 ? " is-cerca" : ""}`}
        role="group"
        aria-label={`${nombre}. ${zoom > 1 ? "Muévela con las flechas" : "Acércala para ver el detalle"}`}
        tabIndex={zoom > 1 ? 0 : undefined}
        onPointerDown={empezar}
        onPointerMove={(e) => desde && setEn({ x: e.clientX - desde.x, y: e.clientY - desde.y })}
        onPointerUp={() => setDesde(null)}
        onPointerCancel={() => setDesde(null)}
        onKeyDown={teclas}
      >
        <span style={estilo}>{children}</span>
      </span>
      <figcaption>{pie}</figcaption>
      <div className="pn-botones pn-comparar__controles" role="toolbar" aria-label={`Controles de ${nombre.toLowerCase()}`}>
        <button type="button" className={boton} disabled={zoom >= 5} onClick={() => cambiar(zoom + 0.5)}>
          <Icono nombre="mas" tam={16} />
          Acercar
        </button>
        <button type="button" className={boton} disabled={zoom <= 1} onClick={() => cambiar(zoom - 0.5)}>
          <Icono nombre="menos" tam={16} />
          Alejar
        </button>
        <button type="button" className={boton} onClick={() => setGiro((g) => g + 90)}>
          <Icono nombre="voltear" tam={16} />
          Girar
        </button>
      </div>
    </figure>
  );
}

/** «Comparar lado a lado», en el lugar del detalle. Los controles cambian solo la vista. */
export function VisorComparar({
  nombre,
  volver,
  imagenes,
  puntajes = [],
  children,
}: {
  nombre: string;
  volver: string;
  imagenes: ImagenVerificacion[];
  puntajes?: { rotulo: string; valor: number; umbral: number }[];
  /** Los botones de decidir. */
  children?: ReactNode;
}) {
  const [lado, setLado] = useState<Codigo>("cedula_frente");
  const [grises, setGrises] = useState(false);
  const de = (codigo: Codigo): ImagenVerificacion => imagenes.find((x) => x.codigo === codigo) ?? { codigo, disponible: false, falta: "sin_foto" };
  const selfie = de("selfie");
  return (
    <Detalle
      inicio={
        <BotonEnlace compacto icono="atras" href={volver}>
          Volver al detalle
        </BotonEnlace>
      }
      titulo={nombre}
      acciones={<BarraDecision responsable="Mira ojos, distancia entre cejas y forma de la oreja: no cambian con la barba ni el peso.">{children}</BarraDecision>}
    >
      <SeccionDetalle>
        <div className="pn-comparar__opciones">
          <div className="cl-segmentado pn-segmentado" role="radiogroup" aria-label="Lado de la cédula">
            {(["cedula_frente", "cedula_reverso"] as const).map((c) => (
              <button key={c} type="button" role="radio" aria-checked={lado === c} onClick={() => setLado(c)}>
                {c === "cedula_frente" ? "Frente" : "Respaldo"}
              </button>
            ))}
          </div>
          <button type="button" className={`cl-btn cl-btn--compacto${grises ? "" : " cl-btn--secundario"}`} aria-pressed={grises} onClick={() => setGrises((v) => !v)}>
            Ver en grises
          </button>
        </div>
        <div className="pn-comparar">
          <Lupa key={lado} nombre={NOMBRE_FOTO[lado]} pie={NOMBRE_FOTO[lado]} grises={grises}>
            <Imagen imagen={de(lado)} />
          </Lupa>
          <Lupa nombre={NOMBRE_FOTO.selfie} pie={`${NOMBRE_FOTO.selfie}${selfie.tomada ? ` · ${fechaCorta(selfie.tomada)}` : ""}`} oscuro={selfie.disponible} grises={grises}>
            <Imagen imagen={selfie} />
          </Lupa>
        </div>
      </SeccionDetalle>
      {puntajes.map((x) => (
        <SeccionDetalle key={x.rotulo}>
          <Cifra etiqueta={x.rotulo} valor={`${x.valor} %`} detalle={`El mínimo es ${x.umbral} %`} medida={{ valor: x.valor, limite: x.umbral, cumple: x.valor >= x.umbral }} />
        </SeccionDetalle>
      ))}
    </Detalle>
  );
}
