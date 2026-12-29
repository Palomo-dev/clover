/**
 * Moderación · fotos que ve mucha gente (grupos, novedades y grupos públicos). Se publican cuando alguien
 * del equipo las aprueba. Estados: ?estado=en_revision|publicada|rechazada|todas · ?id=… · ?accion=publicar|rechazar.
 */
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { frenada, MINIMO_EXPLICACION } from "@/datos/tipos/automatica";
import { publicarFoto, rechazarFoto } from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaVacia, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, Cola, Fila, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { hrefArchivo } from "@/locales/servidor/rifas";
import { Luz, SemaforoRevision, sinColor } from "@/locales/servidor/Semaforo";
import { exigirPantalla } from "@/locales/sesion";
import { tienePermiso } from "@/reglas/permisos";

export const metadata = { title: "Fotos" };

const RUTA = "/videos/fotos";
const ESTADOS = [
  { codigo: "en_revision", texto: "Por revisar" },
  { codigo: "publicada", texto: "Publicadas" },
  { codigo: "rechazada", texto: "Rechazadas" },
  { codigo: "todas", texto: "Todas" },
] as const;
const ETIQUETA = { en_revision: ["Por revisar", "activa"], publicada: ["Publicada", "exito"], rechazada: ["Rechazada", "neutra"] } as const;

export default async function Fotos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A13", "fotos.decidir");
  const repo = obtenerRepositorio();
  const estado = ESTADOS.find((e) => e.codigo === param(p, "estado"))?.codigo ?? "en_revision";
  const [r, espera] = await Promise.all([repo.fotosPorRevisar(token, estado), estado === "en_revision" ? null : repo.fotosPorRevisar(token, "en_revision")]);
  if (!r.ok) return <NoDisponible titulo="Fotos" mensaje={r.mensaje} />;
  const { filas, puede } = r.valor;
  const pendientes = espera ? (espera.ok ? espera.valor.filas.length : 0) : filas.length;
  const f = filas.find((x) => x.codigo === param(p, "id")) ?? filas[0];
  const accion = param(p, "accion");
  const base: Parametros = f ? { ...p, id: f.codigo } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const con = (a: string) => urlCon(RUTA, base, { accion: a });
  const enRevision = f?.estado === "en_revision";
  const explicar = frenada(f?.revision);
  return (
    <Pagina
      titulo="Fotos"
      descripcion={pendientes === 0 ? "Ninguna por revisar" : `${numero(pendientes)} por revisar · nadie las ve hasta que las publiques`}
      acciones={<BotonEnlace href="/videos">Ir a Videos</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Estado de las fotos"
          ruta={RUTA}
          parametros={{}}
          clave="estado"
          actual={estado}
          pestanas={ESTADOS.map((e) => ({ ...e, ...(e.codigo === "en_revision" ? { conteo: pendientes } : {}) }))}
        />
      }
      cola={
        <Cola
          etiqueta="Fotos"
          ruta={RUTA}
          parametros={p}
          rotulos={["Foto", "Subida"]}
          total={filas.length}
          porPagina={Math.max(1, filas.length)}
          vacia={
            estado === "en_revision" ? (
              <ColaVacia titulo="Quedaste al día" texto="Llegan las de grupos, novedades y grupos públicos." />
            ) : (
              <ColaVacia titulo="No hay fotos aquí" texto="Mira en otra pestaña." />
            )
          }
        >
          {filas.map((x) => (
            <Fila
              key={x.codigo}
              href={urlCon(RUTA, { estado }, { id: x.codigo })}
              elegida={x.codigo === f?.codigo}
              titulo={x.que}
              detalle={[x.codigo, x.subio.nombre].filter(Boolean).join(" · ")}
              dato={cuando(x.subida, sesion.ahora)}
              datoDetalle={x.estado === "en_revision" ? <Luz revision={x.revision} /> : ETIQUETA[x.estado][0]}
            />
          ))}
        </Cola>
      }
    >
      {!f ? (
        <DetalleVacio titulo="Nada por revisar" texto="Elige una foto para verla completa." />
      ) : (
        <>
          <Detalle
            estado={<Etiq texto={ETIQUETA[f.estado][0]} tono={ETIQUETA[f.estado][1]} />}
            titulo={f.que}
            referencia={[f.codigo, f.donde].filter(Boolean).join(" · ")}
            {...(puede && f.estado !== "rechazada"
              ? {
                  acciones: (
                    <BarraDecision responsable={enRevision ? "Le avisamos a quien la subió si no se publica." : "Si la quitas, nadie más la ve."}>
                      <BotonEnlace tono="rechazar" href={con("rechazar")}>
                        {enRevision ? "Rechazar" : "Quitar la foto"}
                      </BotonEnlace>
                      {enRevision && (
                        <BotonEnlace tono="aprobar" href={con("publicar")}>
                          Publicar
                        </BotonEnlace>
                      )}
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionDetalle titulo="La foto">
              {f.archivo ? (
                <a className="pn-foto-revision" href={hrefArchivo(f.archivo)} target="_blank" rel="noopener noreferrer" aria-label="Abrir la foto completa">
                  {/* eslint-disable-next-line @next/next/no-img-element -- la sirve el servidor con la sesión de quien revisa */}
                  <img src={hrefArchivo(f.archivo)} alt={`${f.que} que subió ${f.subio.nombre}`} />
                </a>
              ) : (
                <p className="pn-tenue">El archivo no se puede abrir.</p>
              )}
              {f.texto && <p>«{f.texto}»</p>}
            </SeccionDetalle>
            <SemaforoRevision {...(f.revision ? { revision: f.revision } : {})} enlace={tienePermiso(sesion, "revision.ver")} vacio={sinColor(f.estado === "en_revision")} />
            <SeccionDetalle titulo="De quién es">
              <Datos
                filas={[
                  { etiqueta: "La subió", valor: [f.subio.nombre, f.subio.codigo].filter(Boolean).join(" · ") },
                  { etiqueta: "Dónde", valor: f.donde || "Sin nombre" },
                  ...(f.rifa ? [{ etiqueta: "Rifa", valor: f.rifa }] : []),
                  { etiqueta: "Subida", valor: fechaHora(f.subida) },
                  ...(f.decidida ? [{ etiqueta: "Decidida", valor: fechaHora(f.decidida) }] : []),
                  ...(f.motivo ? [{ etiqueta: "Motivo", valor: f.motivo }] : []),
                  ...(f.motivoDetalle ? [{ etiqueta: "Nota del equipo", valor: f.motivoDetalle }] : []),
                ]}
              />
            </SeccionDetalle>
          </Detalle>
          <DialogoServidor
            titulo="¿Publicar esta foto?"
            detalle="La ve toda la gente del grupo o del canal."
            abierto={accion === "publicar" && puede && enRevision}
            hrefCerrar={volver}
            accion={publicarFoto}
            ocultos={{ id: f.codigo }}
            textoBoton="Publicar"
            tono="aprobar"
            campos={explicar ? [{ nombre: "texto", tipo: "area", etiqueta: "Por qué la publicas", minimo: MINIMO_EXPLICACION, ayuda: "La revisión automática la frenó. Queda en la bitácora." }] : []}
          />
          <DialogoServidor
            titulo={enRevision ? "¿Rechazar esta foto?" : "¿Quitar esta foto?"}
            detalle={`${f.subio.nombre} recibe el motivo. El detalle solo lo lee el equipo.`}
            abierto={accion === "rechazar" && puede && f.estado !== "rechazada"}
            hrefCerrar={volver}
            accion={rechazarFoto}
            ocultos={{ id: f.codigo }}
            textoBoton={enRevision ? "Rechazar" : "Quitar"}
            tono="rechazar"
            motivo={{ opciones: accion === "rechazar" ? await listaDe(repo, token, "rechazar_foto") : [] }}
          />
        </>
      )}
    </Pagina>
  );
}
