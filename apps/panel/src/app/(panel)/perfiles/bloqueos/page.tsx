/** Perfiles · cuentas bloqueadas: por qué, quién y desde cuándo. Estados: ?estado=vigente|levantado|todos · ?id= · ?accion=levantar. */
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { levantarBloqueoCuenta } from "@/acciones/dinero";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, Cola, EnlaceTexto, Fila, Pagina, Pestanas } from "@/locales/marco";
import { Etiq, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { FotoPersona } from "@/locales/moderacion/conversacion";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Cuentas bloqueadas" };

const RUTA = "/perfiles/bloqueos";
const ESTADOS = [
  { codigo: "vigente", texto: "Bloqueadas" },
  { codigo: "levantado", texto: "Levantadas" },
  { codigo: "todos", texto: "Todas" },
] as const;

export default async function CuentasBloqueadas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "reclamos.ver");
  const repo = obtenerRepositorio();
  const estado = ESTADOS.find((e) => e.codigo === param(p, "estado"))?.codigo ?? "vigente";
  const pagina = Math.max(1, Number(param(p, "pagina") ?? 1) || 1);
  const [x, motivos, paraLevantar] = await Promise.all([
    repo.bloqueosCuentas(token, estado, pagina),
    listaDe(repo, token, "bloquear_cuenta"),
    listaDe(repo, token, "levantar_bloqueo_cuenta"),
  ]);
  if (!x.ok) return <NoDisponible titulo="Cuentas bloqueadas" mensaje={x.mensaje} />;
  const { elementos, total, porPagina, puede } = x.valor;
  const b = elementos.find((q) => q.id === param(p, "id")) ?? elementos[0];
  const texto = (codigo: string) => [...motivos, ...paraLevantar].find((m) => m.codigo === codigo)?.texto ?? "Otro motivo";
  const base: Parametros = b ? { ...p, id: b.id } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const levantar = puede && b?.vigente === true;
  return (
    <Pagina
      titulo="Cuentas bloqueadas"
      descripcion={estado === "vigente" ? (total === 0 ? "Ninguna bloqueada" : `${numero(total)} ${total === 1 ? "bloqueada" : "bloqueadas"}`) : `${numero(total)} en esta pestaña`}
      acciones={<BotonEnlace href="/perfiles">Volver a Perfiles</BotonEnlace>}
      pestanas={<Pestanas etiqueta="Estado del bloqueo" ruta={RUTA} parametros={{}} clave="estado" actual={estado} pestanas={[...ESTADOS]} />}
      cola={
        <Cola
          etiqueta="Cuentas bloqueadas"
          ruta={RUTA}
          parametros={p}
          rotulos={["Cuenta y motivo", estado === "levantado" ? "Levantada" : "Bloqueada"]}
          total={total}
          pagina={pagina}
          porPagina={porPagina}
          nota="El bloqueo se pone desde el perfil o desde una alerta de fraude."
          vacia={<ColaVacia titulo={estado === "vigente" ? "Ninguna cuenta bloqueada" : "No hay cuentas aquí"} texto="Se bloquean desde el perfil o desde una alerta de fraude." />}
        >
          {elementos.map((q) => (
            <Fila
              key={q.id}
              href={urlCon(RUTA, { estado, pagina: param(p, "pagina") }, { id: q.id })}
              elegida={q.id === b?.id}
              inicio={<FotoPersona id={q.usuario.id} nombre={q.usuario.nombre} />}
              titulo={q.usuario.nombre}
              detalle={`${q.usuario.id} · ${texto(q.motivo)}`}
              dato={cuando(estado === "levantado" ? (q.levantamiento?.cuando ?? q.bloqueo.cuando) : q.bloqueo.cuando, sesion.ahora)}
              datoDetalle={q.vigente ? "Bloqueada" : "Levantada"}
            />
          ))}
        </Cola>
      }
    >
      {!b ? (
        <DetalleVacio titulo="Nada que ver aquí" texto="Cuando se bloquee una cuenta, aquí ves el motivo y puedes levantarlo." />
      ) : (
        <>
          <Detalle
            inicio={<FotoPersona id={b.usuario.id} nombre={b.usuario.nombre} grande />}
            titulo={b.usuario.nombre}
            referencia={b.usuario.id}
            estado={<Etiq texto={b.vigente ? "Bloqueada" : "Bloqueo levantado"} tono={b.vigente ? "activa" : "neutra"} />}
            {...(b.vigente
              ? {
                  acciones: (
                    <BarraDecision responsable="Con la cuenta bloqueada no entra, no compra y no publica.">
                      {levantar && (
                        <BotonEnlace tono="negro" href={urlCon(RUTA, base, { accion: "levantar" })}>
                          Levantar el bloqueo
                        </BotonEnlace>
                      )}
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionDetalle titulo="Por qué se bloqueó" accion={<EnlaceTexto href={`/perfiles?pestana=todos&id=${b.usuario.id}`}>Ver el perfil</EnlaceTexto>}>
              <Datos
                filas={[
                  { etiqueta: "Motivo", valor: texto(b.motivo) },
                  { etiqueta: "Explicación", valor: b.detalle || "Sin explicación" },
                  { etiqueta: "La bloqueó", valor: NOMBRE_PERSONA[b.bloqueo.quien] ?? b.bloqueo.quien },
                  { etiqueta: "Cuándo", valor: fechaHora(b.bloqueo.cuando) },
                ]}
              />
            </SeccionDetalle>
            {b.levantamiento && (
              <SeccionDetalle titulo="Por qué se levantó">
                <Datos
                  filas={[
                    { etiqueta: "Motivo", valor: texto(b.levantamiento.motivo) },
                    { etiqueta: "Explicación", valor: b.levantamiento.detalle || "Sin explicación" },
                    { etiqueta: "Lo levantó", valor: NOMBRE_PERSONA[b.levantamiento.quien] ?? b.levantamiento.quien },
                    { etiqueta: "Cuándo", valor: fechaHora(b.levantamiento.cuando) },
                  ]}
                />
              </SeccionDetalle>
            )}
          </Detalle>
          <DialogoServidor
            titulo="¿Levantar este bloqueo?"
            detalle={`${b.usuario.nombre} vuelve a entrar y a usar Clover. Le avisamos.`}
            abierto={param(p, "accion") === "levantar" && levantar}
            hrefCerrar={volver}
            accion={levantarBloqueoCuenta}
            ocultos={{ id: b.id, usuario: b.usuario.id }}
            textoBoton="Levantar"
            motivo={{ opciones: paraLevantar }}
          />
        </>
      )}
    </Pagina>
  );
}
