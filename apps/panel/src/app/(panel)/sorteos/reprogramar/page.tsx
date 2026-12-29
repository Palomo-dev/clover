/**
 * TA1 · Otra fecha para un sorteo con número aleatorio. Las reglas las dice el servidor: con autoridad, un acto y
 * dos personas; una rifa Verificada por Clover, un motivo y una. Siempre dentro de la franja del sorteo.
 * Estados: ?id=RF-… · ?accion=nueva|confirmar&fecha=<id>.
 */
import { redirect } from "next/navigation";
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { IdRifa } from "@/datos/tipos/comun";
import type { FilaReprogramacion } from "@/datos/tipos/servidor";
import { aprobarReprogramacionAzar, reprogramarAzar } from "@/acciones/servidor";
import { param, type Parametros } from "@/locales/cola";
import { cuando, fechaHora } from "@/locales/formato";
import { BarraDecision, BotonEnlace, EnlaceTexto, Pagina } from "@/locales/marco";
import { Etiq, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { DialogoServidor, type CampoServidor } from "@/locales/servidor/DialogoServidor";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Otra fecha para el sorteo" };

const TITULO = "Otra fecha para el sorteo";
const ESTADO: Record<FilaReprogramacion["estado"], { texto: string; tono: "neutra" | "activa" | "exito" | "alerta" }> = {
  solicitada: { texto: "Se pidió a la autoridad", tono: "neutra" },
  registrada: { texto: "Falta la segunda persona", tono: "activa" },
  aprobada: { texto: "Aprobada", tono: "exito" },
  rechazada: { texto: "Rechazada", tono: "alerta" },
};

export default async function Reprogramar({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A6", "sorteos.ver");
  const id = param(p, "id") ?? "";
  if (!/^RF-\d+$/.test(id)) redirect("/sorteos");
  const x = await obtenerRepositorio().reprogramacionAzar(token, id as IdRifa);
  if (!x.ok) return <NoDisponible titulo={TITULO} mensaje={x.mensaje} />;
  const d = x.valor;
  const accion = param(p, "accion");
  const ruta = `/sorteos/reprogramar?id=${id}`;
  const porConfirmar = d.filas.find((f) => f.estado === "registrada");
  const yaFirme = porConfirmar?.registrada?.quien === sesion.persona.clave;
  const franja = d.horaDesde && d.horaHasta ? `Entre las ${d.horaDesde} y las ${d.horaHasta}.` : "";
  const campos: CampoServidor[] = [
    { nombre: "fecha", tipo: "fecha", etiqueta: "Día", min: sesion.ahora.slice(0, 10) },
    { nombre: "hora", tipo: "hora", etiqueta: "Hora", ...(d.horaDesde ? { min: d.horaDesde } : {}), ...(d.horaHasta ? { max: d.horaHasta } : {}), ...(franja ? { ayuda: franja } : {}) },
    ...(d.pideActo ? [{ nombre: "acto", tipo: "texto" as const, etiqueta: "Acto de la autoridad", ayuda: "Número y fecha del acto que autoriza el cambio." }] : []),
    { nombre: "texto", tipo: "area", etiqueta: "Por qué cambia", opcional: !d.pideMotivo, ayuda: "Lo leen quienes compraron.", ...(d.pideMotivo ? { minimo: 10 } : {}) },
  ];
  return (
    <Pagina titulo={TITULO} descripcion={d.personas === 2 ? "La registra una persona y la confirma otra" : "La pone una persona, con un motivo"} acciones={<BotonEnlace href={`/sorteos?id=${id}`}>Volver al sorteo</BotonEnlace>}>
      <Detalle
        estado={
          <>
            <Etiq texto={d.porque || "Sin ganador"} tono="activa" />
            {d.rifa.verificada && <Etiq texto="Verificada por Clover" tono="base" />}
          </>
        }
        titulo={d.rifa.nombre}
        referencia={d.rifa.id}
        vence={{ etiqueta: d.abierta ? "Era" : "Sorteo", valor: cuando(d.sorteo, sesion.ahora) }}
        {...(d.puede && (d.abierta || porConfirmar)
          ? {
              acciones: (
                <BarraDecision responsable={porConfirmar ? (yaFirme ? "Ya la registraste. Falta otra persona." : "Con tu aprobación se completan las dos.") : franja}>
                  {porConfirmar ? (
                    !yaFirme && (
                      <BotonEnlace tono="aprobar" href={`${ruta}&accion=confirmar`}>
                        Confirmar la fecha
                      </BotonEnlace>
                    )
                  ) : (
                    <BotonEnlace tono="negro" href={`${ruta}&accion=nueva`}>
                      Poner otra fecha
                    </BotonEnlace>
                  )}
                </BarraDecision>
              ),
            }
          : {})}
      >
        <SeccionDetalle titulo="Cómo se cambia">
          <Datos
            filas={[
              { etiqueta: "Quién", valor: d.personas === 2 ? "Dos personas distintas" : "Una persona del equipo" },
              { etiqueta: "Qué se pide", valor: d.pideActo ? "El acto de la autoridad" : "Un motivo" },
              { etiqueta: "A qué hora", valor: d.horaDesde ? `De ${d.horaDesde} a ${d.horaHasta}` : "Sin franja" },
            ]}
          />
        </SeccionDetalle>
        <SeccionDetalle titulo="Cambios de fecha" accion={<EnlaceTexto href={`/bitacora?rifa=${id}`}>Ver en la bitácora</EnlaceTexto>}>
          {d.filas.length === 0 ? (
            <p className="pn-tenue">Nadie la ha cambiado.</p>
          ) : (
            <ul className="pn-premios">
              {d.filas.map((f) => (
                <li key={f.id}>
                  <div>
                    <b>{f.nuevaFecha ? fechaHora(f.nuevaFecha) : f.fechaPropuesta ? `Se propuso ${fechaHora(f.fechaPropuesta)}` : "Sin fecha todavía"}</b>
                    <p>
                      {[
                        f.motivo,
                        f.acto && `Acto ${f.acto}`,
                        f.registrada && `La puso ${NOMBRE_PERSONA[f.registrada.quien] ?? f.registrada.quien} el ${fechaHora(f.registrada.cuando)}`,
                        f.aprobada && `La confirmó ${NOMBRE_PERSONA[f.aprobada.quien] ?? f.aprobada.quien}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="pn-premios__lado">
                    <Etiq {...ESTADO[f.estado]} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SeccionDetalle>
      </Detalle>
      <DialogoServidor
        titulo="Poner otra fecha"
        detalle={d.personas === 2 ? "Queda en firme cuando otra persona la confirme." : "Queda en firme ya mismo. Les avisamos a quienes compraron."}
        abierto={accion === "nueva" && d.puede && d.abierta && !porConfirmar}
        hrefCerrar={ruta}
        accion={reprogramarAzar}
        ocultos={{ rifa: id }}
        textoBoton={d.personas === 2 ? "Registrar la fecha" : "Cambiar la fecha"}
        campos={campos}
      />
      {porConfirmar && (
        <DialogoServidor
          titulo="¿Confirmar esta fecha?"
          detalle={porConfirmar.nuevaFecha ? `El sorteo pasa al ${fechaHora(porConfirmar.nuevaFecha)}. Les avisamos a quienes compraron.` : "Les avisamos a quienes compraron."}
          abierto={accion === "confirmar" && d.puede && !yaFirme}
          hrefCerrar={ruta}
          accion={aprobarReprogramacionAzar}
          ocultos={{ rifa: id, id: porConfirmar.id }}
          textoBoton="Confirmar la fecha"
          tono="aprobar"
        />
      )}
    </Pagina>
  );
}
