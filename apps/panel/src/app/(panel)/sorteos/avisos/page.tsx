/** Avisos a la autoridad: lo que Clover tiene que contarle sobre un sorteo y si ya salió. ?ver=todos muestra también los enviados. */
import { obtenerRepositorio } from "@/datos";
import { param, type Parametros } from "@/locales/cola";
import { DetalleVacio } from "@/locales/estados";
import { fechaHora, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceTexto, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Avisos a la autoridad" };

const RUTA = "/sorteos/avisos";

export default async function AvisosAutoridad({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A6", "sorteos.ver");
  const ver = param(p, "ver") === "todos" ? "todos" : "pendientes";
  const x = await obtenerRepositorio().avisosAutoridad(token, ver === "pendientes");
  if (!x.ok) return <NoDisponible titulo="Avisos a la autoridad" mensaje={x.mensaje} />;
  const d = x.valor;
  return (
    <Pagina
      titulo="Avisos a la autoridad"
      descripcion={d.pendientes === 0 ? "Nada por enviar" : `${numero(d.pendientes)} por enviar`}
      acciones={<BotonEnlace href="/sorteos">Volver a Sorteos</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Avisos"
          ruta={RUTA}
          parametros={p}
          clave="ver"
          actual={ver}
          pestanas={[
            { codigo: "pendientes", texto: "Por enviar", conteo: d.pendientes },
            { codigo: "todos", texto: "Todos" },
          ]}
        />
      }
    >
      {!d.correoConfigurado && (
        <p className="pn-nota pn-nota--fuerte" role="note">
          <Icono nombre="alerta" />
          <span>{d.mensaje ?? "Falta el correo de la autoridad. Los avisos quedan guardados aquí y salen apenas esté."}</span>
          {tienePermiso(sesion, "configuracion.ver") && (
            <BotonEnlace compacto href="/configuracion?pestana=paises">
              Ver el correo
            </BotonEnlace>
          )}
        </p>
      )}
      {d.avisos.length === 0 ? (
        <DetalleVacio titulo={ver === "pendientes" ? "Nada por enviar" : "Todavía no hay avisos"} texto="Aparecen si un sorteo se detiene, se suspende o cambia de fecha." />
      ) : (
        <section className="pn-tarjeta" aria-label="Avisos">
          <table className="cl-tabla cl-tabla--estatica">
            <caption className="cl-solo-lector">Avisos a la autoridad, primero los más recientes</caption>
            <thead>
              <tr>
                <th scope="col">Aviso</th>
                <th scope="col">Rifa</th>
                <th scope="col">Se creó</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {d.avisos.map((a) => (
                <tr key={a.id}>
                  <td>
                    <span className="cl-tabla__principal">{a.asunto}</span>
                    <span className="cl-tabla__sub">{a.texto}</span>
                  </td>
                  <td>{a.rifa ? <EnlaceTexto href={`/sorteos?id=${a.rifa}`}>{a.rifa}</EnlaceTexto> : "Sin rifa"}</td>
                  <td>{fechaHora(a.creado)}</td>
                  <td>
                    <Etiq texto={a.enviado ? "Enviado" : "Por enviar"} tono={a.enviado ? "exito" : "activa"} />
                    <span className="cl-tabla__sub">
                      {a.enviado ? [a.destino, a.enviadoEn && fechaHora(a.enviadoEn)].filter(Boolean).join(" · ") : a.intentos > 0 ? `${numero(a.intentos)} ${a.intentos === 1 ? "intento" : "intentos"}` : ""}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </Pagina>
  );
}
