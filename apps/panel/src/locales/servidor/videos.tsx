/** Qué premio sale en cada momento de un video, qué es, qué tipo de video es, corregirlo y retirarlo. */
import type { ReactNode } from "react";
import { Datos, SeccionDetalle } from "@clover/ui-web";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { DetalleVideo } from "@/datos/tipos/moderacion";
import type { ContenidoVideo, DatoContenido, EstadoPremioVideo, OpcionContenido, PremiosVideo, PremioVideo } from "@/datos/tipos/servidor";
import { corregirPremioVideo, corregirTipoVideo, retirarVideo } from "@/acciones/servidor";
import { porcentaje } from "@/locales/formato";
import { BotonEnlace } from "@/locales/marco";
import { mmss } from "@/locales/moderacion/textos";
import { Etiq } from "@/locales/operacion/piezas";
import { Icono } from "@/locales/Icono";
import {
  elegidoDe, fraseSugerido, fraseTipo, fuenteDe, minuscula, NO_SE_SABE, preguntaEs, segundosVistos, valorDe,
} from "./contenido-video";
import { DialogoServidor, type CampoServidor } from "./DialogoServidor";

const ESTADO: Record<EstadoPremioVideo, { texto: string; tono: "exito" | "activa" | "neutra" }> = {
  reconocido: { texto: "Reconocido", tono: "exito" },
  confirmado: { texto: "Confirmado", tono: "exito" },
  por_confirmar: { texto: "Por confirmar", tono: "activa" },
  no_aparece: { texto: "No sale", tono: "neutra" },
  sin_analizar: { texto: "Sin analizar", tono: "neutra" },
};

const cuandoSale = (p: PremioVideo) =>
  p.estado === "no_aparece" || p.desde === undefined || p.hasta === undefined
    ? "Sin segundos marcados"
    : [`De ${mmss(p.desde)} a ${mmss(p.hasta)}`, p.estado !== "confirmado" && p.seguridadPb !== undefined && `seguridad del ${porcentaje(p.seguridadPb / 100)}`].filter(Boolean).join(" · ");

/** Arma la dirección de un diálogo de este video: `{ accion: "premio", premio, producto: "confirmar" }`. */
type Enlace = (x: Record<string, string>) => string;

/** Lo que se ve y falta confirmar, con sus botones si la persona puede decidir. */
function PorConfirmar({ frase, children }: { frase: string; children?: ReactNode }) {
  return (
    <div className="pn-nota pn-por-confirmar" role="note">
      <Icono nombre="video" />
      <span>{frase}</span>
      {children && <div className="pn-grupo-botones">{children}</div>}
    </div>
  );
}

const dato = (etiqueta: string, d: DatoContenido) => {
  const nota = fuenteDe(d);
  return { etiqueta, valor: valorDe(d), ...(nota ? { nota } : {}) };
};

function FilaPremio({ p, href, puede }: { p: PremioVideo; href: Enlace; puede: boolean }) {
  const falta = p.estado === "por_confirmar" || p.estado === "sin_analizar";
  const boton = falta && !p.sugerido ? "Confirmar" : "Corregir";
  return (
    <li>
      <div className="pn-premios__cabeza">
        <div>
          <b>{p.nombre}</b>
          <p>{cuandoSale(p)}</p>
          {p.diceElRifador !== undefined && <p className="pn-tenue">{p.diceElRifador ? "Quien rifa dice que sale" : "Quien rifa dice que no sale"}</p>}
        </div>
        <div className="pn-premios__lado">
          <Etiq texto={ESTADO[p.estado].texto} tono={ESTADO[p.estado].tono} />
          {puede && (
            <BotonEnlace compacto href={href({ accion: "premio", premio: p.id })} scroll={false} aria-label={`${boton}: ${p.nombre}`}>
              {boton}
            </BotonEnlace>
          )}
        </div>
      </div>
      <Datos columnas={2} filas={[dato("Producto", p.producto), dato("Marca", p.marca)]} />
      {p.sugerido && (
        <PorConfirmar frase={fraseSugerido(p.producto, p.sugerido)}>
          {puede && (
            <>
              {p.sugerido.contradice && p.producto.nombre && (
                <BotonEnlace compacto href={href({ accion: "premio", premio: p.id, producto: "dejar" })} scroll={false}>
                  Dejar {minuscula(p.producto.nombre)}
                </BotonEnlace>
              )}
              <BotonEnlace compacto href={href({ accion: "premio", premio: p.id, producto: "confirmar" })} scroll={false} aria-label={`Confirmar: ${minuscula(p.sugerido.nombre)}`}>
                Confirmar
              </BotonEnlace>
            </>
          )}
        </PorConfirmar>
      )}
    </li>
  );
}

const SIN_VER = { fallo: "No pudimos ver este video.", sin_analizar: "Todavía no lo hemos visto." } as const;

function SeccionContenido({ c, href, puede }: { c: ContenidoVideo; href: Enlace; puede: boolean }) {
  const cosas = c.tambien.map((x) => [x.nombre, segundosVistos(x.segundos)].filter(Boolean).join(" (") + (x.segundos.length > 0 ? ")" : ""));
  const conocido = c.formato.codigo !== undefined;
  return (
    <SeccionDetalle
      titulo="Lo que se ve en el video"
      {...(puede && c.formatos.length > 0
        ? {
            accion: (
              <BotonEnlace compacto href={href({ accion: "tipo" })} scroll={false}>
                {conocido ? "Cambiar el tipo" : "Elegir el tipo"}
              </BotonEnlace>
            ),
          }
        : {})}
    >
      <div className="pn-premios-contenido">
        {c.estado !== "listo" && <p>{SIN_VER[c.estado]}</p>}
        {(conocido || c.estado === "listo") && <Datos columnas={2} filas={[dato("Tipo de video", c.formato)]} />}
        {!conocido && c.parece && (
          <PorConfirmar frase={fraseTipo(c.parece)}>
            {puede && (
              <BotonEnlace compacto href={href({ accion: "tipo", formato: "confirmar" })} scroll={false} aria-label={`Confirmar: ${c.parece.nombre}`}>
                Confirmar
              </BotonEnlace>
            )}
          </PorConfirmar>
        )}
        {cosas.length > 0 && <p className="pn-tenue">También se ve: {cosas.join(", ")}</p>}
      </div>
    </SeccionDetalle>
  );
}

export function SeccionPremiosVideo({ premios, href, editable = true }: { premios: PremiosVideo; href: Enlace; /** Un video rechazado o retirado ya no se corrige. */ editable?: boolean }) {
  if (premios.premios.length === 0) return null;
  const puede = premios.puede && editable;
  return (
    <>
      <SeccionDetalle titulo={premios.premios.length === 1 ? "El premio en el video" : "Los premios en el video"}>
        {premios.faltan > 0 && <p className="pn-tenue">{premios.texto}</p>}
        <ul className="pn-premios pn-premios--video">
          {premios.premios.map((p) => (
            <FilaPremio key={p.id} p={p} href={href} puede={puede} />
          ))}
        </ul>
      </SeccionDetalle>
      <SeccionContenido c={premios.contenido} href={href} puede={puede} />
    </>
  );
}

/** En qué segundos sale: el servidor los pide cada vez que se guarda algo de un premio. */
const camposSegundos = (p: PremioVideo): CampoServidor[] => [
  { nombre: "aparece", tipo: "opciones", etiqueta: "En el video", valor: p.estado === "no_aparece" ? "no" : "si", opciones: [{ valor: "si", texto: "Sí sale" }, { valor: "no", texto: "No sale" }] },
  { nombre: "desde", tipo: "texto", etiqueta: "Desde", opcional: true, valor: p.desde === undefined ? "" : mmss(p.desde), maximo: 6, ayuda: "Minuto y segundo, por ejemplo 0:10." },
  { nombre: "hasta", tipo: "texto", etiqueta: "Hasta", opcional: true, valor: p.hasta === undefined ? "" : mmss(p.hasta), maximo: 6 },
];

/** La lista del servidor, con lo que ya está puesto aunque no venga en ella, y «No se sabe». */
function campoContenido(nombre: "producto" | "marca", etiqueta: string, opciones: OpcionContenido[], valor: string, puestos: { codigo?: string; nombre?: string }[]): CampoServidor[] {
  const extra = puestos.flatMap((x) => (x.codigo && x.nombre && !opciones.some((o) => o.codigo === x.codigo) ? [{ codigo: x.codigo, nombre: x.nombre }] : []));
  const todas = [...opciones, ...extra];
  if (todas.length === 0) return [];
  return [{
    nombre, tipo: "lista", etiqueta, opcional: true, valor, sinVacia: valor !== "",
    opciones: [...todas.map((o) => ({ valor: o.codigo, texto: o.nombre })), { valor: NO_SE_SABE, texto: "No se sabe" }],
  }];
}

/** `producto` de la dirección: «confirmar» trae puesto lo que se vio; «dejar», lo que ya estaba. */
function DialogoPremio({ p, premios, id, producto, volver }: { p: PremioVideo; premios: PremiosVideo; id: string; producto: string | undefined; volver: string }) {
  const s = p.sugerido;
  const modo = s && producto === "confirmar" ? "confirmar" : s && p.producto.codigo && producto === "dejar" ? "dejar" : "corregir";
  const elegido = modo === "confirmar" && s ? s.codigo : elegidoDe(p.producto);
  const pregunta = modo === "confirmar" ? s?.nombre : modo === "dejar" ? p.producto.nombre : undefined;
  return (
    <DialogoServidor
      key={`${p.id}-${modo}`}
      titulo={pregunta ? preguntaEs(pregunta) : "¿Qué premio es y cuándo sale?"}
      detalle={`${p.nombre}. El video dura ${mmss(premios.duracion)}. ${pregunta ? "Al guardar también confirmas cuándo sale." : "Descubrir usa esto para mostrárselo a quien le gusta."}`}
      abierto
      hrefCerrar={volver}
      accion={corregirPremioVideo}
      ocultos={{ id, premio: p.id, producto_antes: elegidoDe(p.producto), marca_antes: elegidoDe(p.marca), ...(pregunta ? { confirma: "producto" } : {}) }}
      textoBoton="Guardar"
      ancho={460}
      campos={[
        ...campoContenido("producto", "Producto", p.productos, elegido, [p.producto, ...(s ? [s] : [])]),
        ...campoContenido("marca", "Marca", p.marcas, elegidoDe(p.marca), [p.marca]),
        ...camposSegundos(p),
      ]}
    />
  );
}

function DialogoTipo({ c, id, confirmar, volver }: { c: ContenidoVideo; id: string; confirmar: boolean; volver: string }) {
  const valor = (confirmar ? c.parece?.codigo : undefined) ?? c.formato.codigo ?? "";
  return (
    <DialogoServidor
      key={`tipo-${confirmar}`}
      titulo="¿Qué tipo de video es?"
      detalle="Descubrir lo usa para mostrar videos parecidos a los que la gente ve."
      abierto
      hrefCerrar={volver}
      accion={corregirTipoVideo}
      ocultos={{ id }}
      textoBoton="Guardar"
      ancho={460}
      campos={[{ nombre: "formato", tipo: "lista", etiqueta: "Tipo de video", valor, sinVacia: valor !== "", opciones: c.formatos.map((f) => ({ valor: f.codigo, texto: f.nombre })) }]}
    />
  );
}

export function DialogosVideoServidor({
  d, premios, premio, producto, formato, accion, volver, motivos, puedeRetirar,
}: {
  d: DetalleVideo;
  /** `null` si no llegaron o si este video ya no se corrige. */
  premios: PremiosVideo | null;
  premio: string | undefined;
  producto: string | undefined;
  formato: string | undefined;
  accion: string | undefined;
  volver: string;
  motivos: OpcionMotivo[];
  puedeRetirar: boolean;
}) {
  const p = premios?.puede && accion === "premio" ? premios.premios.find((x) => x.id === premio) : undefined;
  return (
    <>
      {premios && p && <DialogoPremio p={p} premios={premios} id={d.id} producto={producto} volver={volver} />}
      {premios?.puede && accion === "tipo" && <DialogoTipo c={premios.contenido} id={d.id} confirmar={formato === "confirmar"} volver={volver} />}
      <DialogoServidor
        titulo="¿Retirar este video?"
        detalle={`Deja de salir en Descubrir. ${d.rifador.nombre} lee el motivo y puede subir otro. La rifa sigue como está.`}
        abierto={accion === "retirar" && puedeRetirar}
        hrefCerrar={volver}
        accion={retirarVideo}
        ocultos={{ id: d.id }}
        textoBoton="Retirar"
        tono="rechazar"
        motivo={{ opciones: motivos, minimo: 20 }}
      />
    </>
  );
}
