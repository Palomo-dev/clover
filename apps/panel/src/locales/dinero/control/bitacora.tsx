/**
 * A10 Bitácora (y pestaña «Bitácora» de A12): filtros, tabla a todo el ancho y panel
 * lateral de 480 px con el registro. Solo lectura: ninguna pieza cambia la bitácora.
 */
import Link from "next/link";
import type { CodigoEventoUsuario, DetalleRegistroBitacora, FilaBitacora, OrigenBitacora, TipoAccionBitacora } from "@/datos/tipos/dinero";
import { EVENTO_USUARIO, TEXTO_ORIGEN, TEXTO_TIPO_ACCION } from "@/datos/tipos/dinero";
import type { Resultado } from "@/datos/tipos/comun";
import type { Parametros } from "@/locales/cola";
import { EnlaceFila } from "@/locales/cola";
import { Razon } from "@/locales/bloques";
import { Icono } from "@/locales/Icono";
import { fechaHora } from "@/locales/formato";
import { CamposFechas } from "./CamposFechas";
import { ChipFiltro } from "./ChipFiltro";
import { aDia, textoEvento, textosFiltroBitacora, urlLista, type FiltrosBitacoraUrl } from "./filtros";
import { ConDatos, FilaDato } from "./piezas";

/** Textos largos del filtro «Origen» (g2 §A10.3); la etiqueta de la fila usa el corto. */
const ORIGEN_LARGO: Record<OrigenBitacora, string> = {
  persona: "Persona del equipo",
  rifador: "Rifador",
  comprador: "Comprador",
  asistente: "Asistente",
  regla: "Regla automática",
  sistema: "Sistema",
};

export function FiltrosBitacora({ ruta, f }: { ruta: string; f: FiltrosBitacoraUrl }) {
  const t = textosFiltroBitacora(f.filtro);
  const tipos = f.filtro.tipos ?? [];
  const origenes = f.filtro.origenes ?? [];
  const eventos = f.filtro.eventos ?? [];
  const aplicar = (
    <button type="submit" className="cl-btn cl-btn--secundario px-g2-aplicar">
      Aplicar
    </button>
  );
  return (
    <form method="get" action={ruta} className="px-g2-filtros" role="search" aria-label="Filtros de la bitácora">
      <ChipFiltro texto={t.rifa} activo={!!f.filtro.rifa} etiqueta="Filtrar por rifa">
        <label className="cl-campo">
          <span className="cl-campo__etiqueta">Id de la rifa</span>
          <span className="cl-entrada cl-entrada--mono">
            <input name="rifa" defaultValue={f.filtro.rifa ?? ""} placeholder="RF-00142" autoComplete="off" />
          </span>
        </label>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={t.usuario} activo={!!f.filtro.quien} etiqueta="Filtrar por usuario">
        <label className="cl-campo">
          <span className="cl-campo__etiqueta">Usuario</span>
          <span className="cl-entrada">
            <input name="quien" defaultValue={f.filtro.quien ?? ""} placeholder="Nombre, agomez o laura.r" autoComplete="off" />
          </span>
          <span className="cl-campo__ayuda">Nombre, usuario del panel o alias de la app.</span>
        </label>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={t.tipos} activo={tipos.length > 0} etiqueta="Filtrar por tipo de acción">
        <fieldset className="px-g2-opciones">
          <legend className="cl-campo__etiqueta">Tipo de acción</legend>
          {(Object.keys(TEXTO_TIPO_ACCION) as TipoAccionBitacora[]).map((k) => (
            <label key={k} className="cl-casilla">
              <input type="checkbox" name="tipo" value={k} defaultChecked={tipos.includes(k)} />
              <span className="cl-casilla__texto">{TEXTO_TIPO_ACCION[k]}</span>
            </label>
          ))}
        </fieldset>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={t.origenes} activo={origenes.length > 0} etiqueta="Filtrar por origen">
        <fieldset className="px-g2-opciones">
          <legend className="cl-campo__etiqueta">Origen</legend>
          {(Object.keys(ORIGEN_LARGO) as OrigenBitacora[]).map((k) => (
            <label key={k} className="cl-casilla">
              <input type="checkbox" name="origen" value={k} defaultChecked={origenes.includes(k)} />
              <span className="cl-casilla__texto">{ORIGEN_LARGO[k]}</span>
            </label>
          ))}
        </fieldset>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={t.codigo} activo={!!f.filtro.codigoUsuario} etiqueta="Filtrar por código de usuario">
        <label className="cl-campo">
          <span className="cl-campo__etiqueta">Código de usuario</span>
          <span className="cl-entrada cl-entrada--mono">
            <input name="usuario_codigo" defaultValue={f.filtro.codigoUsuario ?? ""} placeholder="US-104871" autoComplete="off" />
          </span>
          <span className="cl-campo__ayuda">Lo que hizo ese usuario de la app y lo que le pasó.</span>
        </label>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro texto={t.eventos} activo={eventos.length > 0} etiqueta="Filtrar por evento">
        <fieldset className="px-g2-opciones">
          <legend className="cl-campo__etiqueta">Evento</legend>
          {(Object.keys(EVENTO_USUARIO) as CodigoEventoUsuario[]).map((k) => (
            <label key={k} className="cl-casilla">
              <input type="checkbox" name="evento" value={k} defaultChecked={eventos.includes(k)} />
              <span className="cl-casilla__texto">
                <span className="cl-mono">{EVENTO_USUARIO[k].codigo}</span> · {EVENTO_USUARIO[k].texto}
              </span>
            </label>
          ))}
        </fieldset>
        {aplicar}
      </ChipFiltro>
      <ChipFiltro
        icono="fecha"
        activo={f.activos && (f.desde !== "2026-12-01" || f.hasta !== "2026-12-04")}
        etiqueta="Filtrar por fechas"
        texto={
          <>
            <span className="cl-oculto">Fechas: </span>
            <span className="cl-dato">
              {aDia(f.desde)} – {aDia(f.hasta)}
            </span>
          </>
        }
      >
        <CamposFechas desde={f.desde} hasta={f.hasta} />
        {aplicar}
      </ChipFiltro>
      {f.filtro.busqueda && <input type="hidden" name="q" value={f.filtro.busqueda} />}
      <Link className="cl-btn cl-btn--texto" href={ruta}>
        Limpiar filtros
      </Link>
    </form>
  );
}

/** Tabla de la bitácora: Fecha y hora · Responsable · Acción (con la rifa) · Detalle · Origen. */
export function TablaRegistros({
  filas,
  ruta,
  parametros,
  elegido,
}: {
  filas: FilaBitacora[];
  ruta: string;
  parametros: Parametros;
  elegido?: string;
}) {
  return (
    <table className="cl-tabla">
      <caption className="cl-oculto">Registros de la bitácora, del más reciente al más antiguo</caption>
      <thead>
        <tr>
          <th scope="col" style={{ width: 184 }} aria-sort="descending">
            <span className="px-g2-orden">
              Fecha y hora
              <Icono nombre="abajo" />
            </span>
          </th>
          <th scope="col" style={{ width: "max(216px, 18.5%)" }}>
            Responsable
          </th>
          <th scope="col" style={{ width: "max(256px, 22%)" }}>
            Acción
          </th>
          <th scope="col">Detalle</th>
          <th scope="col" style={{ width: 148 }}>
            Origen
          </th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={`${f.id}-${f.cuando}`} aria-selected={elegido === f.id ? true : undefined}>
            <td className="cl-tabla__dato">
              <EnlaceFila href={urlLista(ruta, parametros, { id: f.id, accion: undefined })} etiqueta={`Abrir el registro ${f.id} del ${fechaHora(f.cuando)}`}>
                {fechaHora(f.cuando)}
              </EnlaceFila>
            </td>
            <td>
              <span className="cl-tabla__principal">{f.responsable}</span>
              <span className="cl-tabla__sub">{f.responsableDetalle}</span>
            </td>
            <td>
              {f.accion}
              {f.evento && (
                <span className="px-g2-sub-mono px-una-linea">
                  {textoEvento(f.evento.codigo)} · {f.evento.usuario}
                </span>
              )}
              {f.rifa ? (
                <span className="cl-tabla__sub px-una-linea">
                  <span className="cl-mono">{f.rifa.id}</span>
                  {f.rifa.nombre ? ` · ${f.rifa.nombre}` : ""}
                </span>
              ) : f.evento ? null : (
                <span className="cl-tabla__sub">—</span>
              )}
            </td>
            <td>
              {f.detalle ? <ConDatos texto={f.detalle} /> : "—"}
              {f.motivo && (
                <span className="cl-tabla__sub">
                  Motivo: <ConDatos texto={f.motivo} />
                </span>
              )}
            </td>
            <td>
              <span className="px-g2-origen">
                <span className="cl-etiqueta">{TEXTO_ORIGEN[f.origen]}</span>
                <span className="px-g2-abrir" aria-hidden="true">
                  <Icono nombre="adelante" />
                </span>
              </span>
            </td>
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

/** «Daniel Cárdenas · dcardenas · Superadministrador» con el usuario en Mono. */
function Responsable({ r }: { r: DetalleRegistroBitacora }) {
  const partes = r.responsableCompleto.split(" · ");
  if (partes.length !== 3 || (r.actor.tipo !== "persona" && r.actor.tipo !== "usuario")) return <>{r.responsableCompleto}</>;
  return (
    <>
      {partes[0]} · <span className="cl-dato">{partes[1]}</span> · {partes[2]}
    </>
  );
}

/** Panel lateral de 480 px con el registro completo (6.b). */
export function PanelRegistro({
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
  const cerrar = (
    <Link className="cl-btn-icono px-g2-dialogo-cerrar" href={hrefCerrar} aria-label="Cerrar" scroll={false}>
      <Icono nombre="cerrar" />
    </Link>
  );
  if (!resultado.ok) {
    return (
      <aside className="px-g2-lateral" aria-label="Registro">
        <div className="cl-detalle__cabeza">
          <div className="px-g2-titulo">
            <span className="cl-rotulo">Registro</span>
            <h2 className="cl-h3">No encontramos ese registro</h2>
          </div>
          {cerrar}
        </div>
        <div className="cl-detalle__cuerpo">
          <p className="cl-cuerpo cl-texto-2" role="alert">
            {resultado.mensaje}
          </p>
        </div>
      </aside>
    );
  }
  const r = resultado.valor;
  const huella = r.huella.length > 32 ? [r.huella.slice(0, 32), r.huella.slice(32)] : [r.huella];
  const enlaces = conEnlaces ? r.enlaces : [];
  return (
    <aside className="px-g2-lateral" aria-labelledby="registro-titulo">
      <div className="cl-detalle__cabeza">
        <div className="px-g2-titulo">
          <span className="cl-rotulo">Registro</span>
          <h2 className="cl-h3 cl-mono" id="registro-titulo">
            {r.id}
          </h2>
        </div>
        {cerrar}
      </div>
      <div className="cl-detalle__cuerpo" style={{ gap: 16 }}>
        <dl>
          <FilaDato etiqueta="Fecha y hora">
            <span className="cl-dato">{conSegundos(r.cuando)}</span>
          </FilaDato>
          <FilaDato etiqueta="Responsable">
            <Responsable r={r} />
          </FilaDato>
          {r.sesion && (
            <FilaDato etiqueta="Sesión">
              <ConDatos texto={r.sesion} />
            </FilaDato>
          )}
          {r.ip && (
            <FilaDato etiqueta="Dirección IP">
              <span className="cl-dato">{r.ip}</span>
            </FilaDato>
          )}
          <FilaDato etiqueta="Acción">{r.accion}</FilaDato>
          {(r.objeto ?? r.detalle) && (
            <FilaDato etiqueta="Objeto">
              <ConDatos texto={r.objeto ?? r.detalle ?? ""} />
            </FilaDato>
          )}
          {r.rifa && (
            <FilaDato etiqueta="Rifa">
              <span className="cl-dato">{r.rifa.id}</span>
              {r.rifa.nombre ? ` · ${r.rifa.nombre}` : ""}
            </FilaDato>
          )}
          {r.antes && (
            <FilaDato etiqueta="Antes">
              <ConDatos texto={r.antes} />
            </FilaDato>
          )}
          {r.despues && (
            <FilaDato etiqueta="Después">
              <ConDatos texto={r.despues} />
            </FilaDato>
          )}
          {r.motivo && <FilaDato etiqueta="Motivo">{r.motivo}</FilaDato>}
          {(r.anterior || r.siguiente) && (
            <FilaDato etiqueta="Anterior · siguiente">
              {r.anterior ? (
                <Link className="cl-dato px-g2-enlace-dato" href={hrefRegistro(r.anterior)} scroll={false} aria-label={`Registro anterior ${r.anterior}`}>
                  {r.anterior}
                </Link>
              ) : (
                "—"
              )}
              {" · "}
              {r.siguiente ? (
                <Link className="cl-dato px-g2-enlace-dato" href={hrefRegistro(r.siguiente)} scroll={false} aria-label={`Registro siguiente ${r.siguiente}`}>
                  {r.siguiente}
                </Link>
              ) : (
                "—"
              )}
            </FilaDato>
          )}
        </dl>
        <div className="px-g2-seccion">
          <span className="cl-rotulo">Huella de integridad</span>
          <p className="px-g2-huella">
            <Icono nombre="candado" />
            <span>
              {huella.map((h, i) => (
                <span key={i} style={{ display: "block" }}>
                  {h}
                </span>
              ))}
            </span>
          </p>
        </div>
      </div>
      <div className="px-g2-lateral__pie">
        <Razon>Este registro no se puede editar ni borrar.</Razon>
        {enlaces.length > 0 && (
          <div className="cl-fila" style={{ gap: 24 }}>
            {enlaces.map((e) => (
              <Link key={e.ruta} className="px-g2-enlace px-g2-enlace--16" href={e.ruta}>
                {e.texto}
              </Link>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
