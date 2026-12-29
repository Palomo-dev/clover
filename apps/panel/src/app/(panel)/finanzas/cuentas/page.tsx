/**
 * Finanzas · cuentas bancarias de quienes rifan. Sin confirmar no sale ningún pago a esa cuenta.
 * Estados: ?estado=por_confirmar|devuelta|confirmada|todas · ?id=… · ?accion=confirmar|devolver.
 */
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { CuentaBancariaRifador } from "@/datos/tipos/servidor";
import { confirmarCuentaBancaria, devolverCuentaBancaria } from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, Cola, EnlaceTexto, Fila, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { Lectura } from "@/locales/servidor/Lectura";
import { hrefArchivo } from "@/locales/servidor/rifas";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Cuentas bancarias" };

const RUTA = "/finanzas/cuentas";
const ESTADOS = [
  { codigo: "por_confirmar", texto: "Por confirmar" },
  { codigo: "devuelta", texto: "Devueltas" },
  { codigo: "confirmada", texto: "Confirmadas" },
  { codigo: "todas", texto: "Todas" },
] as const;
const TONO = { por_confirmar: "activa", confirmada: "exito", devuelta: "neutra" } as const;

const numeroDe = (c: CuentaBancariaRifador) => `${c.banco} •••• ${c.ultimos4}`;

export default async function CuentasBancarias({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A7", "finanzas.ver");
  const repo = obtenerRepositorio();
  const estado = ESTADOS.find((e) => e.codigo === param(p, "estado"))?.codigo ?? "por_confirmar";
  const [r, espera] = await Promise.all([repo.cuentasBancarias(token, estado), estado === "por_confirmar" ? null : repo.cuentasBancarias(token, "por_confirmar")]);
  if (!r.ok) return <NoDisponible titulo="Cuentas bancarias" mensaje={r.mensaje} />;
  const { filas, puede } = r.valor;
  const pendientes = espera ? (espera.ok ? espera.valor.filas.length : 0) : filas.length;
  const c = filas.find((x) => x.id === param(p, "id")) ?? filas[0];
  const accion = param(p, "accion");
  const base: Parametros = c ? { ...p, id: c.id } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const con = (a: string) => urlCon(RUTA, base, { accion: a });
  const sePuedeConfirmar = puede && c !== undefined && c.estado !== "confirmada";
  const sePuedeDevolver = puede && c !== undefined && c.estado !== "devuelta";
  return (
    <Pagina
      titulo="Cuentas bancarias"
      descripcion={pendientes === 0 ? "Ninguna por confirmar" : `${numero(pendientes)} por confirmar · sin confirmar no sale ningún pago`}
      acciones={<BotonEnlace href="/finanzas">Volver a Finanzas</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Estado de las cuentas"
          ruta={RUTA}
          parametros={{}}
          clave="estado"
          actual={estado}
          pestanas={ESTADOS.map((e) => ({ ...e, ...(e.codigo === "por_confirmar" ? { conteo: pendientes } : {}) }))}
        />
      }
      cola={
        <Cola
          etiqueta="Cuentas bancarias"
          ruta={RUTA}
          parametros={p}
          rotulos={["Rifador y cuenta", "Registrada"]}
          total={filas.length}
          porPagina={Math.max(1, filas.length)}
          vacia={
            estado === "por_confirmar" ? (
              <ColaVacia titulo="Quedaste al día" texto="Llegan cuando un rifador registra o cambia su cuenta." />
            ) : (
              <ColaVacia titulo="No hay cuentas aquí" texto="Mira en otra pestaña." />
            )
          }
        >
          {filas.map((x) => (
            <Fila
              key={x.id}
              href={urlCon(RUTA, { estado }, { id: x.id })}
              elegida={x.id === c?.id}
              titulo={x.rifador}
              detalle={numeroDe(x)}
              dato={cuando(x.registrada, sesion.ahora)}
              datoDetalle={x.titularCoincide ? x.estadoTexto : "Otro titular"}
            />
          ))}
        </Cola>
      }
    >
      {!c ? (
        <DetalleVacio titulo="Nada por confirmar" texto="Aquí comparas la cuenta con su certificación." />
      ) : (
        <>
          <Detalle
            estado={<Etiq texto={c.estadoTexto} tono={TONO[c.estado]} />}
            titulo={c.rifador}
            referencia={numeroDe(c)}
            {...(sePuedeConfirmar || sePuedeDevolver
              ? {
                  acciones: (
                    <BarraDecision responsable={c.estado === "confirmada" ? "Si la devuelves, sus pagos se detienen." : "Compara el titular con la certificación."}>
                      {sePuedeDevolver && (
                        <BotonEnlace tono="rechazar" href={con("devolver")}>
                          Devolver
                        </BotonEnlace>
                      )}
                      {sePuedeConfirmar && (
                        <BotonEnlace tono="aprobar" href={con("confirmar")}>
                          Confirmar la cuenta
                        </BotonEnlace>
                      )}
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionDetalle titulo="La cuenta" {...(c.usuario && tienePermiso(sesion, "perfiles.ver") ? { accion: <EnlaceTexto href={`/perfiles?pestana=todos&id=${c.usuario}`}>Ver el perfil</EnlaceTexto> } : {})}>
              <Datos
                filas={[
                  { etiqueta: "Titular de la cuenta", valor: c.titular },
                  { etiqueta: "Titular del perfil", valor: c.rifador },
                  { etiqueta: "¿Es el mismo?", valor: c.titularCoincide ? "Sí" : <b className="pn-rojo">No, revísalo</b> },
                  { etiqueta: "Banco", valor: c.banco },
                  { etiqueta: "Tipo", valor: c.tipo },
                  { etiqueta: "Termina en", valor: c.ultimos4 },
                  {
                    etiqueta: "Certificación",
                    valor: c.certificacion ? (
                      <a className="cl-enlace" href={hrefArchivo(c.certificacion)} target="_blank" rel="noopener noreferrer">
                        Abrir el archivo
                      </a>
                    ) : (
                      "No se puede abrir"
                    ),
                  },
                ]}
              />
            </SeccionDetalle>
            <Lectura lineas={c.lectura} />
            <SeccionDetalle titulo="La revisión">
              <Datos
                filas={[
                  { etiqueta: "Registrada", valor: fechaHora(c.registrada) },
                  ...(c.confirmada ? [{ etiqueta: "Confirmada", valor: fechaHora(c.confirmada) }] : []),
                  ...(c.devuelta ? [{ etiqueta: "Devuelta", valor: fechaHora(c.devuelta) }] : []),
                  ...(c.reviso ? [{ etiqueta: "La revisó", valor: c.reviso }] : []),
                  ...(c.motivo ? [{ etiqueta: "Motivo", valor: c.motivo }] : []),
                  ...(c.motivoDetalle ? [{ etiqueta: "Lo que leyó el rifador", valor: c.motivoDetalle }] : []),
                ]}
              />
            </SeccionDetalle>
          </Detalle>
          <DialogoServidor
            titulo="¿Confirmar esta cuenta?"
            detalle={`Los pagos de ${c.rifador} llegarán a ${numeroDe(c)}.${c.titularCoincide ? "" : " El titular no es el del perfil."}`}
            abierto={accion === "confirmar" && sePuedeConfirmar}
            hrefCerrar={volver}
            accion={confirmarCuentaBancaria}
            ocultos={{ id: c.id }}
            textoBoton="Confirmar"
            tono="aprobar"
            campos={[{ nombre: "revisado", tipo: "casilla", etiqueta: "Comparé el titular y el número con la certificación." }]}
          />
          <DialogoServidor
            titulo="¿Devolver esta cuenta?"
            detalle={`${c.rifador} lee el motivo y tu explicación, y registra la cuenta otra vez. Mientras tanto no le sale ningún pago.`}
            abierto={accion === "devolver" && sePuedeDevolver}
            hrefCerrar={volver}
            accion={devolverCuentaBancaria}
            ocultos={{ id: c.id }}
            textoBoton="Devolver"
            tono="rechazar"
            motivo={{ opciones: accion === "devolver" ? await listaDe(repo, token, "devolver_cuenta_bancaria") : [] }}
          />
        </>
      )}
    </Pagina>
  );
}
