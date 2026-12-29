/** Videos con el servidor: qué premio sale en cada momento, corregirlo y retirar un video publicado. */
import { SeccionDetalle } from "@clover/ui-web";
import type { OpcionMotivo } from "@/datos/tipos/comun";
import type { DetalleVideo } from "@/datos/tipos/moderacion";
import type { EstadoPremioVideo, PremiosVideo } from "@/datos/tipos/servidor";
import { corregirPremioVideo, retirarVideo } from "@/acciones/servidor";
import { porcentaje } from "@/locales/formato";
import { BotonEnlace } from "@/locales/marco";
import { mmss } from "@/locales/moderacion/textos";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "./DialogoServidor";

const ESTADO: Record<EstadoPremioVideo, { texto: string; tono: "exito" | "activa" | "neutra" }> = {
  reconocido: { texto: "Reconocido", tono: "exito" },
  confirmado: { texto: "Confirmado", tono: "exito" },
  por_confirmar: { texto: "Por confirmar", tono: "activa" },
  no_aparece: { texto: "No sale", tono: "neutra" },
  sin_analizar: { texto: "Sin analizar", tono: "neutra" },
};

type Premio = PremiosVideo["premios"][number];

const cuandoSale = (p: Premio) =>
  p.estado === "no_aparece" || p.desde === undefined || p.hasta === undefined
    ? "Sin segundos marcados"
    : [`De ${mmss(p.desde)} a ${mmss(p.hasta)}`, p.estado !== "confirmado" && p.seguridadPb !== undefined && `seguridad del ${porcentaje(p.seguridadPb / 100)}`].filter(Boolean).join(" · ");

export function SeccionPremiosVideo({ premios, href, editable = true }: { premios: PremiosVideo; href: (premio: string) => string; /** Un video retirado ya no se corrige. */ editable?: boolean }) {
  if (premios.premios.length === 0) return null;
  return (
    <SeccionDetalle titulo={premios.premios.length === 1 ? "El premio en el video" : "Los premios en el video"}>
      {premios.faltan > 0 && <p className="pn-tenue">{premios.texto}</p>}
      <ul className="pn-premios">
        {premios.premios.map((p) => (
          <li key={p.id}>
            <div>
              <b>{p.nombre}</b>
              <p>{cuandoSale(p)}</p>
              {p.diceElRifador !== undefined && <p className="pn-tenue">{p.diceElRifador ? "Quien rifa dice que sale" : "Quien rifa dice que no sale"}</p>}
            </div>
            <div className="pn-premios__lado">
              <Etiq texto={ESTADO[p.estado].texto} tono={ESTADO[p.estado].tono} />
              {premios.puede && editable && (
                <BotonEnlace compacto href={href(p.id)} scroll={false} aria-label={`Corregir cuándo sale: ${p.nombre}`}>
                  {p.estado === "por_confirmar" || p.estado === "sin_analizar" ? "Confirmar" : "Corregir"}
                </BotonEnlace>
              )}
            </div>
          </li>
        ))}
      </ul>
    </SeccionDetalle>
  );
}

export function DialogosVideoServidor({
  d, premios, premio, accion, volver, motivos, puedeRetirar,
}: {
  d: DetalleVideo;
  premios: PremiosVideo | null;
  premio: string | undefined;
  accion: string | undefined;
  volver: string;
  motivos: OpcionMotivo[];
  puedeRetirar: boolean;
}) {
  const p = premios?.puede ? premios.premios.find((x) => x.id === premio) : undefined;
  return (
    <>
      {p && (
        <DialogoServidor
          key={p.id}
          titulo="¿Cuándo sale este premio?"
          detalle={`${p.nombre}. El video dura ${mmss(premios?.duracion ?? d.duracion)}. Descubrir usa estos segundos para mostrar el premio que toca.`}
          abierto={accion === "premio"}
          hrefCerrar={volver}
          accion={corregirPremioVideo}
          ocultos={{ id: d.id, premio: p.id }}
          textoBoton="Guardar"
          ancho={460}
          campos={[
            { nombre: "aparece", tipo: "opciones", etiqueta: "En el video", valor: p.estado === "no_aparece" ? "no" : "si", opciones: [{ valor: "si", texto: "Sí sale" }, { valor: "no", texto: "No sale" }] },
            { nombre: "desde", tipo: "texto", etiqueta: "Desde", opcional: true, valor: p.desde === undefined ? "" : mmss(p.desde), maximo: 6, ayuda: "Minuto y segundo, por ejemplo 0:10." },
            { nombre: "hasta", tipo: "texto", etiqueta: "Hasta", opcional: true, valor: p.hasta === undefined ? "" : mmss(p.hasta), maximo: 6 },
          ]}
        />
      )}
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
