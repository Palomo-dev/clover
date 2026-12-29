/**
 * Certificados de Cámara de Comercio nuevos. El vigente sigue sirviendo hasta que alguien apruebe el que llegó.
 * Estados: ?estado=en_revision|devuelta|aprobada|todas · ?id=… · ?accion=aprobar|devolver.
 */
import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { aprobarCertificado, devolverCertificado } from "@/acciones/servidor";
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

export const metadata = { title: "Certificados" };

const RUTA = "/perfiles/certificados";
const ESTADOS = [
  { codigo: "en_revision", texto: "Por revisar" },
  { codigo: "devuelta", texto: "Devueltos" },
  { codigo: "aprobada", texto: "Aprobados" },
  { codigo: "todas", texto: "Todos" },
] as const;
const TONO = { en_revision: "activa", aprobada: "exito", devuelta: "neutra" } as const;

const abrir = (ref: string | undefined, si: string, no: string) =>
  ref ? (
    <a className="cl-enlace" href={hrefArchivo(ref)} target="_blank" rel="noopener noreferrer">
      {si}
    </a>
  ) : (
    no
  );

export default async function Certificados({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A3", "perfiles.ver");
  const repo = obtenerRepositorio();
  const estado = ESTADOS.find((e) => e.codigo === param(p, "estado"))?.codigo ?? "en_revision";
  const [r, espera] = await Promise.all([repo.certificados(token, estado), estado === "en_revision" ? null : repo.certificados(token, "en_revision")]);
  if (!r.ok) return <NoDisponible titulo="Certificados" mensaje={r.mensaje} />;
  const { filas, puede } = r.valor;
  const pendientes = espera ? (espera.ok ? espera.valor.filas.length : 0) : filas.length;
  const c = filas.find((x) => x.id === param(p, "id")) ?? filas[0];
  const accion = param(p, "accion");
  const base: Parametros = c ? { ...p, id: c.id } : p;
  const volver = urlCon(RUTA, base, { accion: undefined });
  const con = (a: string) => urlCon(RUTA, base, { accion: a });
  const seDecide = puede && c?.estado === "en_revision";
  return (
    <Pagina
      titulo="Certificados"
      descripcion={pendientes === 0 ? "Ninguno por revisar" : `${numero(pendientes)} por revisar · mientras tanto sirve el anterior`}
      acciones={<BotonEnlace href="/perfiles">Volver a Perfiles</BotonEnlace>}
      pestanas={
        <Pestanas
          etiqueta="Estado de los certificados"
          ruta={RUTA}
          parametros={{}}
          clave="estado"
          actual={estado}
          pestanas={ESTADOS.map((e) => ({ ...e, ...(e.codigo === "en_revision" ? { conteo: pendientes } : {}) }))}
        />
      }
      cola={
        <Cola
          etiqueta="Certificados"
          ruta={RUTA}
          parametros={p}
          rotulos={["Empresa", "Llegó"]}
          total={filas.length}
          porPagina={Math.max(1, filas.length)}
          vacia={
            estado === "en_revision" ? (
              <ColaVacia titulo="Quedaste al día" texto="Llegan cuando una empresa renueva su certificado." />
            ) : (
              <ColaVacia titulo="No hay certificados aquí" texto="Mira en otra pestaña." />
            )
          }
        >
          {filas.map((x) => (
            <Fila key={x.id} href={urlCon(RUTA, { estado }, { id: x.id })} elegida={x.id === c?.id} titulo={x.empresa} detalle={x.nit ? `NIT ${x.nit}` : ""} dato={cuando(x.enviado, sesion.ahora)} datoDetalle={x.estadoTexto} />
          ))}
        </Cola>
      }
    >
      {!c ? (
        <DetalleVacio titulo="Nada por revisar" texto="Aquí comparas el certificado nuevo con los datos de la empresa." />
      ) : (
        <>
          <Detalle
            estado={<Etiq texto={c.estadoTexto} tono={TONO[c.estado]} />}
            titulo={c.empresa}
            {...(c.nit ? { referencia: `NIT ${c.nit}` } : {})}
            {...(seDecide
              ? {
                  acciones: (
                    <BarraDecision responsable="Compara la empresa, el NIT y el representante.">
                      <BotonEnlace tono="rechazar" href={con("devolver")}>
                        Devolver
                      </BotonEnlace>
                      <BotonEnlace tono="aprobar" href={con("aprobar")}>
                        Aprobar el certificado
                      </BotonEnlace>
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionDetalle titulo="La empresa" {...(c.usuario ? { accion: <EnlaceTexto href={`/perfiles?pestana=todos&id=${c.usuario}`}>Ver el perfil</EnlaceTexto> } : {})}>
              <Datos
                filas={[
                  { etiqueta: "Razón social", valor: c.empresa },
                  ...(c.nit ? [{ etiqueta: "NIT", valor: c.nit }] : []),
                  ...(c.representante ? [{ etiqueta: "Representante legal", valor: c.representante }] : []),
                  { etiqueta: c.estado === "aprobada" ? "Certificado" : "Certificado nuevo", valor: abrir(c.nuevo, "Abrir el archivo", "No se puede abrir") },
                  ...(c.vigente ? [{ etiqueta: "Certificado vigente", valor: abrir(c.vigente, "Abrir el archivo", "") }] : []),
                ]}
              />
            </SeccionDetalle>
            <Lectura lineas={c.lectura} />
            <SeccionDetalle titulo="La revisión">
              <Datos
                filas={[
                  { etiqueta: "Llegó", valor: fechaHora(c.enviado) },
                  ...(c.resuelto ? [{ etiqueta: c.estado === "aprobada" ? "Aprobado" : "Devuelto", valor: fechaHora(c.resuelto) }] : []),
                  ...(c.reviso ? [{ etiqueta: "Lo revisó", valor: c.reviso }] : []),
                  ...(c.motivo ? [{ etiqueta: "Motivo", valor: c.motivo }] : []),
                  ...(c.motivoDetalle ? [{ etiqueta: "Lo que leyó la empresa", valor: c.motivoDetalle }] : []),
                ]}
              />
            </SeccionDetalle>
          </Detalle>
          <DialogoServidor
            titulo="¿Aprobar este certificado?"
            detalle={`Reemplaza al vigente de ${c.empresa}.`}
            abierto={accion === "aprobar" && seDecide}
            hrefCerrar={volver}
            accion={aprobarCertificado}
            ocultos={{ id: c.id }}
            textoBoton="Aprobar"
            tono="aprobar"
            campos={[{ nombre: "revisado", tipo: "casilla", etiqueta: "Comparé la empresa, el NIT y el representante, y tiene menos de 30 días." }]}
          />
          <DialogoServidor
            titulo="¿Devolver este certificado?"
            detalle={`${c.empresa} lee el motivo y manda otro. Mientras tanto sigue vigente el anterior.`}
            abierto={accion === "devolver" && seDecide}
            hrefCerrar={volver}
            accion={devolverCertificado}
            ocultos={{ id: c.id }}
            textoBoton="Devolver"
            tono="rechazar"
            motivo={{ opciones: accion === "devolver" ? await listaDe(repo, token, "devolver_certificado") : [] }}
          />
        </>
      )}
    </Pagina>
  );
}
