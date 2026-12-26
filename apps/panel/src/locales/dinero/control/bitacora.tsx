/**
 * A10 Bitácora (y pestaña «Bitácora» de A12): buscador y filtros, tabla a todo el ancho y, al
 * abrir un registro, la tabla angosta con su detalle al lado. Solo lectura: nada cambia la bitácora.
 */
import { Acciones, Datos, Detalle, SeccionDetalle, type FilaDatos } from "@clover/ui-web";
import type { CodigoEventoUsuario, DetalleRegistroBitacora, FilaBitacora, OrigenBitacora, TipoAccionBitacora } from "@/datos/tipos/dinero";
import { EVENTO_USUARIO, TEXTO_ORIGEN, TEXTO_TIPO_ACCION } from "@/datos/tipos/dinero";
import type { Resultado } from "@/datos/tipos/comun";
import type { Parametros } from "@/locales/cola";
import { CajaIcono } from "@/locales/estados";
import { fechaHora } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto } from "@/locales/marco";
import { CamposFechas } from "./CamposFechas";
import { aDia, plano, puestosBitacora, textoEvento, urlLista, type FiltrosBitacoraUrl } from "./filtros";
import { BarraFiltros, CampoFiltro, CasillasFiltro, DialogoFiltros, Dos, EnlaceTabla } from "./piezas";

/** Textos largos del filtro «Origen»; la etiqueta de la fila usa el corto. */
const ORIGEN_LARGO: Record<OrigenBitacora, string> = {
  persona: "Persona del equipo",
  rifador: "Rifador",
  comprador: "Comprador",
  asistente: "Asistente",
  regla: "Regla automática",
  sistema: "Sistema",
};

/** Lo que la búsqueda mantiene: los filtros y las fechas. */
const FILTROS = ["desde", "hasta", "rifa", "quien", "usuario_codigo", "tipo", "origen", "evento"];

export function BarraBitacora({ ruta, parametros, f }: { ruta: string; parametros: Parametros; f: FiltrosBitacoraUrl }) {
  return (
    <BarraFiltros
      ruta={ruta}
      parametros={parametros}
      buscar="Persona, rifa o código"
      conservar={FILTROS}
      botones={[{ texto: `${aDia(f.desde)} – ${aDia(f.hasta)}`, icono: "fecha" }, { texto: "Acción" }, { texto: "Origen" }, { texto: "Evento" }]}
      puestos={puestosBitacora(ruta, parametros, f.filtro)}
    />
  );
}

export function FiltrosBitacora({ ruta, parametros, f }: { ruta: string; parametros: Parametros; f: FiltrosBitacoraUrl }) {
  const { filtro } = f;
  const opciones = <K extends string>(textos: Record<K, string>) => (Object.keys(textos) as K[]).map((k) => ({ valor: k, texto: textos[k] }));
  return (
    <DialogoFiltros ruta={ruta} parametros={parametros} conservar={["q"]} hrefLimpiar={ruta} textoVer="Ver los registros" ancho={700}>
      <CamposFechas desde={f.desde} hasta={f.hasta} idBase="filtros" />
      <div className="pn-rejilla-3">
        <CampoFiltro nombre="rifa" etiqueta="Rifa" valor={filtro.rifa ?? ""} ejemplo="RF-00142" />
        <CampoFiltro nombre="usuario_codigo" etiqueta="Código de usuario" valor={filtro.codigoUsuario ?? ""} ejemplo="US-104871" />
        <CampoFiltro nombre="quien" etiqueta="Persona" valor={filtro.quien ?? ""} ejemplo="Nombre, usuario o alias" />
      </div>
      <CasillasFiltro nombre="tipo" etiqueta="Acción" columnas={2} marcadas={filtro.tipos ?? []} opciones={opciones<TipoAccionBitacora>(TEXTO_TIPO_ACCION)} />
      <div className="pn-rejilla-2">
        <CasillasFiltro nombre="origen" etiqueta="Origen" marcadas={filtro.origenes ?? []} opciones={opciones<OrigenBitacora>(ORIGEN_LARGO)} />
        <CasillasFiltro
          nombre="evento"
          etiqueta="Evento"
          columnas={2}
          marcadas={filtro.eventos ?? []}
          opciones={(Object.keys(EVENTO_USUARIO) as CodigoEventoUsuario[]).map((k) => ({ valor: k, texto: EVENTO_USUARIO[k].texto }))}
        />
      </div>
    </DialogoFiltros>
  );
}

/** Lo que hizo, en gris: la rifa, el detalle y, si toca a un usuario de la app, su evento. */
function sobreQue(f: FilaBitacora): string {
  const partes = [f.rifa?.id, f.detalle ?? f.rifa?.nombre, f.evento && `${textoEvento(f.evento.codigo)} de ${f.evento.usuario}`];
  return partes.filter(Boolean).join(" · ");
}

/** Fecha y hora · Quién · Qué hizo · Origen. Angosta, al lado de un registro abierto, no lleva el origen. */
export function TablaRegistros({
  filas,
  ruta,
  parametros,
  elegido,
  angosta = false,
}: {
  filas: FilaBitacora[];
  ruta: string;
  parametros: Parametros;
  elegido?: string;
  angosta?: boolean;
}) {
  const p = plano(parametros, ["accion"]);
  return (
    <table className={`cl-tabla pn-bitacora${angosta ? " is-angosta" : ""}`}>
      <caption className="cl-oculto">Registros de la bitácora, del más reciente al más antiguo</caption>
      <thead>
        <tr>
          <th scope="col" aria-sort="descending">
            Fecha y hora
          </th>
          <th scope="col">Quién</th>
          <th scope="col">Qué hizo</th>
          {!angosta && <th scope="col">Origen</th>}
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={`${f.id}-${f.cuando}`} aria-selected={elegido === f.id ? true : undefined}>
            <td className="cl-tabla__dato">
              <EnlaceTabla href={urlLista(ruta, p, { id: elegido === f.id ? undefined : f.id })} etiqueta={`${elegido === f.id ? "Cerrar" : "Abrir"} el registro ${f.id} del ${fechaHora(f.cuando)}`}>
                {fechaHora(f.cuando)}
              </EnlaceTabla>
            </td>
            <td>
              <Dos principal={f.responsable} {...(angosta ? {} : { detalle: f.responsableDetalle })} />
            </td>
            <td>
              <Dos principal={f.accion} detalle={sobreQue(f)} />
              {f.motivo && !angosta && <span className="cl-tabla__sub">Motivo: {f.motivo}</span>}
            </td>
            {!angosta && (
              <td>
                <span className="cl-etiqueta">{TEXTO_ORIGEN[f.origen]}</span>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** «04/12/2026 09:15:22»: la hora del registro con segundos. */
function conSegundos(iso: string): string {
  const s = String(new Date(iso).getUTCSeconds()).padStart(2, "0");
  return `${fechaHora(iso)}:${s}`;
}

function datosDe(r: DetalleRegistroBitacora): FilaDatos[] {
  const partes = r.responsableCompleto.split(" · ");
  const deEquipo = partes.length === 3 && (r.actor.tipo === "persona" || r.actor.tipo === "usuario");
  const sobre = r.objeto ?? r.detalle;
  return [
    { etiqueta: "Fecha y hora", valor: conSegundos(r.cuando) },
    deEquipo ? { etiqueta: "Quién", valor: partes[0], nota: partes[1] } : { etiqueta: "Quién", valor: r.responsableCompleto },
    ...(deEquipo ? [{ etiqueta: "Rol", valor: partes[2] }] : []),
    ...(r.sesion ? [{ etiqueta: "Entró", valor: r.sesion }] : []),
    ...(sobre ? [{ etiqueta: "Sobre", valor: sobre }] : []),
    ...(r.rifa ? [{ etiqueta: "Rifa", valor: r.rifa.nombre ? `${r.rifa.id} · ${r.rifa.nombre}` : r.rifa.id }] : []),
    ...(r.evento ? [{ etiqueta: "Evento", valor: textoEvento(r.evento.codigo), nota: r.evento.usuario }] : []),
    ...(r.ip ? [{ etiqueta: "Dirección IP", valor: r.ip }] : []),
  ];
}

/** El registro completo, al lado de la tabla. */
export function DetalleRegistro({
  resultado,
  hrefCerrar,
  hrefRegistro,
  conEnlaces = true,
}: {
  resultado: Resultado<DetalleRegistroBitacora>;
  hrefCerrar: string;
  hrefRegistro: (id: string) => string;
  /** En A12 no hay enlaces a acciones. */
  conEnlaces?: boolean;
}) {
  if (!resultado.ok) {
    return (
      <section className="cl-detalle pn-nada" aria-label="Registro" role="alert">
        <CajaIcono nombre="buscar" gris grande />
        <h2 className="cl-h2">No encontramos ese registro</h2>
        <p>{resultado.mensaje}</p>
        <div className="pn-botones">
          <BotonEnlace compacto href={hrefCerrar}>
            Ver toda la bitácora
          </BotonEnlace>
        </div>
      </section>
    );
  }
  const r = resultado.valor;
  const enlaces = conEnlaces ? r.enlaces : [];
  return (
    <Detalle
      estado={
        <>
          <span className="cl-etiqueta cl-etiqueta--neutra">{TEXTO_ORIGEN[r.origen]}</span>
          <EnlaceQuieto className="cl-btn-icono pn-cerrar" href={hrefCerrar} aria-label="Cerrar el registro">
            <Icono nombre="cerrar" tam={16} />
          </EnlaceQuieto>
        </>
      }
      titulo={r.accion}
      referencia={r.id}
      acciones={
        <Acciones responsable="Este registro no se puede editar ni borrar.">
          {enlaces.map((e, i) => (
            <BotonEnlace key={e.ruta} href={e.ruta} tono={i === enlaces.length - 1 ? "negro" : "blanco"} scroll>
              {e.texto}
            </BotonEnlace>
          ))}
        </Acciones>
      }
    >
      <SeccionDetalle>
        <Datos columnas={2} filas={datosDe(r)} />
      </SeccionDetalle>
      {(r.antes || r.despues) && (
        <SeccionDetalle titulo="Cambio">
          <div className="pn-ct-cambio">
            {r.antes && (
              <div className="pn-caja-gris">
                <span className="pn-etiqueta">Antes</span>
                <p className="pn-ct-cambio__texto">{r.antes}</p>
              </div>
            )}
            {r.antes && r.despues && <Icono nombre="adelante" />}
            {r.despues && (
              <div className="pn-caja-gris is-nuevo">
                <span className="pn-etiqueta">Después</span>
                <p className="pn-ct-cambio__texto">{r.despues}</p>
              </div>
            )}
          </div>
        </SeccionDetalle>
      )}
      {r.motivo && (
        <SeccionDetalle titulo="Motivo">
          <p>{r.motivo}</p>
        </SeccionDetalle>
      )}
      <SeccionDetalle titulo="Huella">
        <p className="pn-ct-huella">{r.huella}</p>
        {(r.anterior || r.siguiente) && (
          <p className="pn-ct-enlaces">
            {r.anterior && (
              <EnlaceQuieto className="cl-enlace" href={hrefRegistro(r.anterior)} aria-label={`Registro anterior, ${r.anterior}`}>
                Registro anterior
              </EnlaceQuieto>
            )}
            {r.siguiente && (
              <EnlaceQuieto className="cl-enlace" href={hrefRegistro(r.siguiente)} aria-label={`Registro siguiente, ${r.siguiente}`}>
                Registro siguiente
              </EnlaceQuieto>
            )}
          </p>
        )}
      </SeccionDetalle>
    </Detalle>
  );
}
