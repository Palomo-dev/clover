/**
 * Videollamadas de Perfiles: quien no pudo verificarse con la cámara habla con una persona del equipo.
 * Estados: ?id=… · ?accion=agendar|aprobar|rechazar|no-asistio.
 */
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { porComparar } from "@/datos/tipos/operacion";
import { agendarVideollamada, aprobarVideollamada, noAsistioVideollamada, rechazarVideollamada } from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Razon } from "@/locales/bloques";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, numero } from "@/locales/formato";
import { BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceTexto, Fila, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { FotoPersona } from "@/locales/moderacion/conversacion";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Videollamadas" };

const RUTA = "/perfiles/videollamadas";

export default async function Videollamadas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "perfiles.ver");
  const repo = obtenerRepositorio();
  const [r, porRevisar] = await Promise.all([repo.videollamadas(token), repo.colaPerfiles(token, { pestana: "por_revisar", porPagina: 1 })]);
  if (!r.ok) return <NoDisponible titulo="Videollamadas" mensaje={r.mensaje} />;
  const { filas, puede } = r.valor;
  const v = filas.find((x) => x.id === param(p, "id")) ?? filas[0];
  const accion = param(p, "accion");
  const base: Parametros = v ? { ...p, id: v.id } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const con = (a: string) => urlCon(RUTA, base, { accion: a });
  const agendada = v?.estado === "agendada";
  // Antes de la hora no hay con quién hablar: ni se aprueba ni se dice que no llegó. El servidor tampoco deja.
  const espera = agendada && v.agendadaPara !== undefined && Date.parse(v.agendadaPara) > Date.parse(sesion.ahora);
  const parecidas = accion === "aprobar" && v?.usuario ? porComparar((await repo.detallePerfil(token, v.usuario as `US-${string}`))?.repetidas) : [];
  return (
    <Pagina
      titulo="Perfiles"
      descripcion={filas.length === 0 ? "Nadie espera una videollamada" : `${numero(filas.length)} ${filas.length === 1 ? "persona espera" : "personas esperan"}`}
      pestanas={
        <Pestanas
          etiqueta="Estado de los perfiles"
          ruta="/perfiles"
          parametros={{}}
          actual="videollamadas"
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: porRevisar.pestanas.por_revisar },
            { codigo: "aprobados", texto: "Aprobados" },
            { codigo: "rechazados", texto: "Rechazados" },
            { codigo: "todos", texto: "Todos" },
            { codigo: "videollamadas", texto: "Videollamadas", conteo: filas.length, href: RUTA },
          ]}
        />
      }
      cola={
        <Cola
          etiqueta="Videollamadas"
          ruta={RUTA}
          parametros={p}
          rotulos={["Persona", "Cuándo"]}
          total={filas.length}
          porPagina={Math.max(1, filas.length)}
          vacia={<ColaVacia titulo="Nadie espera una videollamada" texto="Llega quien no pudo verificarse con la cámara." />}
        >
          {filas.map((x) => (
            <Fila
              key={x.id}
              href={urlCon(RUTA, {}, { id: x.id })}
              elegida={x.id === v?.id}
              inicio={<FotoPersona id={x.usuario} nombre={x.nombre} />}
              titulo={x.nombre}
              detalle={[x.usuario, x.representante].filter(Boolean).join(" · ")}
              dato={cuando(x.agendadaPara ?? x.agendarAntesDe ?? x.pedida, sesion.ahora)}
              datoDetalle={x.estadoTexto}
            />
          ))}
        </Cola>
      }
    >
      {!v ? (
        <DetalleVacio titulo="Nada por agendar" texto="Cuando alguien pida una videollamada, la agendas desde aquí." />
      ) : (
        <>
          <Detalle
            estado={<Etiq texto={v.estadoTexto} tono={v.estado === "pedida" ? "activa" : "neutra"} />}
            inicio={<FotoPersona id={v.usuario} nombre={v.nombre} grande />}
            titulo={v.nombre}
            {...(v.usuario ? { referencia: v.usuario } : {})}
            {...(v.agendadaPara ? { vence: { etiqueta: "Es", valor: cuando(v.agendadaPara, sesion.ahora) } } : v.agendarAntesDe ? { vence: { etiqueta: "Agendar antes de", valor: cuando(v.agendarAntesDe, sesion.ahora) } } : {})}
            {...(puede && v.estado !== "resuelta"
              ? {
                  acciones: (
                    <BarraDecision responsable={agendada ? "Compara su cara con el documento durante la llamada." : "Le llega el enlace por correo y a la app."} notas={espera && <Razon id="v-cita-razon">Aprueba después de hablar. Si la van a hacer antes, cambia la cita.</Razon>}>
                      <BotonEnlace {...(agendada ? {} : { tono: "negro" as const })} href={con("agendar")}>
                        {agendada ? "Cambiar la cita" : "Agendar"}
                      </BotonEnlace>
                      {agendada && (
                        <>
                          {espera ? <BotonConCandado id="v-cita">No llegó</BotonConCandado> : <BotonEnlace href={con("no-asistio")}>No llegó</BotonEnlace>}
                          <BotonEnlace tono="rechazar" href={con("rechazar")}>
                            Rechazar
                          </BotonEnlace>
                          {espera ? (
                            <BotonConCandado id="v-cita">Aprobar</BotonConCandado>
                          ) : (
                            <BotonEnlace tono="aprobar" href={con("aprobar")}>
                              Aprobar
                            </BotonEnlace>
                          )}
                        </>
                      )}
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionDetalle titulo="La cita" {...(v.usuario ? { accion: <EnlaceTexto href={`/perfiles?pestana=todos&id=${v.usuario}`}>Ver el perfil</EnlaceTexto> } : {})}>
              <Datos
                filas={[
                  { etiqueta: "La pidió", valor: fechaHora(v.pedida) },
                  { etiqueta: "Agendada para", valor: v.agendadaPara ? fechaHora(v.agendadaPara) : "Sin agendar" },
                  ...(v.enlace ? [{ etiqueta: "Enlace", valor: <a className="cl-enlace" href={v.enlace} target="_blank" rel="noopener noreferrer">Entrar a la videollamada</a> }] : []),
                  { etiqueta: "Veces que no llegó", valor: numero(v.inasistencias) },
                ]}
              />
            </SeccionDetalle>
          </Detalle>
          <DialogoServidor titulo={agendada ? "Cambiar la cita" : "Agendar la videollamada"} detalle={v.nombre} abierto={accion === "agendar" && puede} hrefCerrar={volver} accion={agendarVideollamada} ocultos={{ id: v.id }} textoBoton="Agendar" campos={[{ nombre: "cuando", tipo: "fechaHora", etiqueta: "Día y hora", min: sesion.ahora.slice(0, 16) }, { nombre: "enlace", tipo: "texto", etiqueta: "Enlace", ayuda: "Tiene que empezar por https.", maximo: 500 }]} />
          <DialogoServidor titulo="¿Aprobar este perfil?" detalle={`${v.nombre} queda con el perfil verificado.`} abierto={accion === "aprobar" && puede && agendada && !espera} hrefCerrar={volver} accion={aprobarVideollamada} ocultos={{ id: v.id }} textoBoton="Aprobar" tono="aprobar" campos={[{ nombre: "revisado", tipo: "casilla", etiqueta: "Comparé su cara con el documento, en vivo." }, ...(parecidas.length > 0 ? [{ nombre: "personas_distintas", tipo: "casilla" as const, etiqueta: `Su cara se parece a la de ${parecidas.map((x) => x.nombre).join(" y ")}, y comprobé que son dos personas.` }] : []), { nombre: "texto", tipo: "area", etiqueta: "Por qué apruebas", opcional: parecidas.length === 0, ayuda: parecidas.length > 0 ? "Escribe al menos 20 letras." : "Si la revisión automática lo frenó, escribe al menos 20 letras." }]} />
          <DialogoServidor titulo="¿Rechazar este perfil?" detalle={v.nombre} abierto={accion === "rechazar" && puede && agendada} hrefCerrar={volver} accion={rechazarVideollamada} ocultos={{ id: v.id }} textoBoton="Rechazar" tono="rechazar" motivo={{ opciones: accion === "rechazar" ? await listaDe(repo, token, "rechazo_perfil") : [] }} campos={[{ nombre: "nuevo_intento", tipo: "casilla", etiqueta: "Puede volver a intentarlo.", marcada: true }]} />
          <DialogoServidor titulo="¿No llegó a la cita?" detalle="Vuelve a la cola para agendar otra vez." abierto={accion === "no-asistio" && puede && agendada && !espera} hrefCerrar={volver} accion={noAsistioVideollamada} ocultos={{ id: v.id }} textoBoton="No llegó" />
        </>
      )}
    </Pagina>
  );
}
