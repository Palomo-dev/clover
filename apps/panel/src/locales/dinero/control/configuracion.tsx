/**
 * A11 · Configuración: textos de los valores y las piezas de cada pestaña (tarjeta de un cambio
 * pendiente, tablas de cambios, matriz de permisos). Componentes de servidor sin estado.
 */
import type { ReactNode } from "react";
import type { Persona, Rol } from "@/datos/tipos/comun";
import type { Ajuste, Bloqueo, CambioConfiguracion, Configuracion, DiaSemana, ObjetoCambio, ObjetoServidor, ValorCambio, ValorMatriz } from "@/datos/tipos/dinero";
import { OTRO_MOTIVO } from "@/datos/tipos/dinero";
import { Razon } from "@/locales/bloques";
import { Icono } from "@/locales/Icono";
import { fechaHora, numero, pesos, porcentaje } from "@/locales/formato";
import { BarraDecision, BotonConCandado, BotonEnlace, EnlaceTexto } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { nombrePersona, Pasos } from "../piezas";
import { aDia } from "./filtros";
import { textoMotivoConfiguracion } from "./ventas";

export const DIA: Record<DiaSemana, string> = {
  lunes: "Lunes", martes: "Martes", miercoles: "Miércoles", jueves: "Jueves", viernes: "Viernes", sabado: "Sábado", domingo: "Domingo",
};

// ───────────────────────────── Textos ─────────────────────────────

export function textoAjuste(a: Pick<Ajuste, "unidad">, v: number): string {
  if (a.unidad === "porcentaje") return porcentaje(v);
  if (a.unidad === "pesos") return pesos(v);
  if (a.unidad === "si_no") return v ? "Encendido" : "Apagado";
  if (a.unidad === "boletos") return `${numero(v)} boletos`;
  if (a.unidad === "mb") return `${numero(v)} MB`;
  if (a.unidad === "dias") return `${numero(v)} días`;
  return numero(v);
}

/** Un enlace no cabe en el tamaño de una cifra. */
const claseValor = (c: CambioConfiguracion) => (c.objeto.tipo === "pagina_resultados" ? "pn-ct-cambio__texto" : "pn-numero");

export function textoValor(cfg: Configuracion, o: ObjetoCambio | ObjetoServidor, v: ValorCambio): string {
  if (o.tipo === "ajuste") {
    const a = cfg.ajustes.find((x) => x.clave === o.clave);
    return a && typeof v === "number" ? textoAjuste(a, v) : String(v);
  }
  if (o.tipo === "loteria") {
    if (typeof v === "boolean") return v ? "Habilitada" : "Deshabilitada";
    return o.campo === "dia" ? (DIA[v as DiaSemana] ?? String(v)) : String(v);
  }
  if (o.tipo === "ventas") return v === true ? "Suspendidas" : v === false ? "Activas" : String(v);
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return v === "habilitado" ? "Habilitado" : v === "por_validar" ? "Por validar" : String(v);
}

/** «C. Ríos». */
function nombreCorto(nombre: string): string {
  const [n = "", ...resto] = nombre.split(" ");
  return resto.length ? `${n.charAt(0)}. ${resto.join(" ")}` : n;
}

function aprobaron(c: CambioConfiguracion, equipo: Persona[]): string {
  const quienes = [c.doble.primera, c.doble.segunda].flatMap((x) => (x ? [nombreCorto(nombrePersona(x.quien, equipo))] : []));
  return quienes.join(" y ");
}

// ───────────────────────────── Un cambio pendiente ─────────────────────────────

export function TarjetaCambio({
  c,
  cfg,
  equipo,
  acciones,
  yo,
  hoy,
  hrefAprobar,
  hrefRechazar,
  hayVarios = false,
}: {
  c: CambioConfiguracion;
  cfg: Configuracion;
  equipo: Persona[];
  acciones: { aprobar: true | Bloqueo; rechazar: true | Bloqueo } | undefined;
  yo: string;
  /** «2026-12-04». */
  hoy: string;
  hrefAprobar: string;
  hrefRechazar: string;
  /** Con más de un pedido en la vista el botón va en negro: solo hay un Trébol. */
  hayVarios?: boolean;
}) {
  const ventas = c.objeto.tipo === "ventas";
  const propuse = c.doble.primera.quien === yo;
  const puede = acciones?.aprobar === true;
  const idRazon = `decidir-${c.id}`;
  const aprobar = ventas ? "Reanudar las ventas" : "Aprobar el cambio";
  return (
    <section className="pn-tarjeta" aria-labelledby={`pendiente-${c.id}`}>
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id={`pendiente-${c.id}`}>
          {ventas ? "Reanudar las ventas" : c.nombre}
        </h2>
        <Etiq texto="1 de 2" tono="activa" />
      </div>
      <div className="pn-ct-pendiente">
        <div className="pn-ct-cambio">
          <div className="pn-caja-gris">
            <p className="pn-etiqueta">Hoy</p>
            <p className={claseValor(c)}>{textoValor(cfg, c.objeto, c.anterior)}</p>
          </div>
          <Icono nombre="adelante" />
          <div className="pn-caja-gris is-nuevo">
            <p className="pn-etiqueta">{ventas ? "Al aprobar" : `Desde el ${aDia(c.vigenteDesde)}`}</p>
            <p className={claseValor(c)}>{textoValor(cfg, c.objeto, c.nuevo)}</p>
          </div>
        </div>
        <div>
          <p>{c.doble.motivo.detalle || textoMotivoConfiguracion(c.doble.motivo.codigo)}</p>
          <p className="pn-tenue">
            {[
              c.doble.motivo.codigo !== OTRO_MOTIVO && c.doble.motivo.detalle ? `Motivo: ${textoMotivoConfiguracion(c.doble.motivo.codigo).toLowerCase()}` : "",
              c.comunicado ? `${c.comunicado.nombre}, ${aDia(c.comunicado.fecha)}` : "",
            ].filter(Boolean).join(" · ")}
          </p>
          {c.efecto && (
            <p className="pn-tenue">
              Un rifador que vende {pesos(c.efecto.vendido)} recibiría {pesos(c.efecto.netoNuevo)} en lugar de {pesos(c.efecto.netoActual)}.
            </p>
          )}
        </div>
        <Pasos
          etiqueta="Las dos aprobaciones"
          pasos={[
            { estado: "hecho", titulo: `${nombrePersona(c.doble.primera.quien, equipo)} lo ${ventas ? "pidió" : "propuso"}`, detalle: fechaHora(c.doble.primera.cuando) },
            { estado: "ahora", titulo: "Falta la segunda aprobación", detalle: "Otra persona con permiso" },
          ]}
        />
      </div>
      {puede ? (
        <BarraDecision responsable={ventas ? "Con tu aprobación, las ventas vuelven ya." : c.vigenteDesde > hoy ? "Con tu aprobación queda programado." : "Con tu aprobación empieza a regir."}>
          <BotonEnlace tono="rechazar" href={hrefRechazar}>
            Rechazar
          </BotonEnlace>
          <BotonEnlace tono={hayVarios ? "negro" : "aprobar"} href={hrefAprobar}>
            {aprobar}
          </BotonEnlace>
        </BarraDecision>
      ) : (
        <BarraDecision
          notas={
            <Razon id={`${idRazon}-razon`}>
              {propuse ? `Lo ${ventas ? "pediste" : "propusiste"} tú. Lo aprueba otra persona con permiso.` : "Lo aprueba otra persona con permiso."}
            </Razon>
          }
        >
          {propuse && (
            <>
              <BotonConCandado id={idRazon}>Rechazar</BotonConCandado>
              <BotonConCandado id={idRazon}>{aprobar}</BotonConCandado>
            </>
          )}
        </BarraDecision>
      )}
    </section>
  );
}

// ───────────────────────────── Cambios aprobados ─────────────────────────────

export function TablaCambios({
  titulo,
  cambios,
  cfg,
  equipo,
  columnas,
  hrefTodo,
}: {
  titulo: string;
  cambios: CambioConfiguracion[];
  cfg: Configuracion;
  equipo: Persona[];
  /** «Hoy» y «Nuevo» en los programados; «Antes» y «Ahora» en los que ya rigen. */
  columnas: [string, string];
  hrefTodo?: string;
}) {
  const id = `t-${columnas[0].toLowerCase()}`;
  return (
    <section className="pn-tarjeta" aria-labelledby={id}>
      <div className="pn-tarjeta__cabeza">
        <h2 className="cl-h3" id={id}>
          {titulo}
        </h2>
        {hrefTodo && <EnlaceTexto href={hrefTodo}>Ver todo en la bitácora</EnlaceTexto>}
      </div>
      <table className="cl-tabla cl-tabla--estatica pn-ct-cambios">
        <caption className="cl-oculto">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">Cambio</th>
            <th scope="col">{columnas[0]}</th>
            <th scope="col">{columnas[1]}</th>
            <th scope="col">Aprobaron</th>
            <th scope="col">Desde</th>
          </tr>
        </thead>
        <tbody>
          {cambios.map((c) => (
            <tr key={c.id}>
              <td className="cl-tabla__principal">{c.objeto.tipo === "ventas" ? "Reanudar las ventas" : c.nombre}</td>
              <td>{textoValor(cfg, c.objeto, c.anterior)}</td>
              <td>{textoValor(cfg, c.objeto, c.nuevo)}</td>
              <td>{aprobaron(c, equipo)}</td>
              <td>{aDia(c.vigenteDesde)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ───────────────────────────── Tarjeta de una pestaña ─────────────────────────────

/** Título de la tarjeta y, si aplica, «Pide doble aprobación». */
export function CabezaAjustes({ titulo, id, doble }: { titulo: string; id?: string; doble?: string }) {
  return (
    <div className="pn-tarjeta__cabeza">
      <h2 className="cl-h3" id={id}>
        {titulo}
      </h2>
      {doble && (
        <span id={doble}>
          <Etiq texto="Pide doble aprobación" icono="candado" />
        </span>
      )}
    </div>
  );
}

/** Tarjeta con su título y su pie en gris. */
export function TarjetaAjustes({ titulo, doble, pie, texto, children }: { titulo: string; doble?: string; pie?: ReactNode; texto?: ReactNode; children: ReactNode }) {
  const id = `t-${titulo.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section className="pn-tarjeta" aria-labelledby={id}>
      <CabezaAjustes titulo={titulo} id={id} {...(doble ? { doble } : {})} />
      {texto && <p className="pn-tarjeta__texto pn-ct-texto">{texto}</p>}
      {children}
      {pie && <p className="pn-ct-pie">{pie}</p>}
    </section>
  );
}

// ───────────────────────────── Permisos por rol ─────────────────────────────

const ROL_CORTO: Partial<Record<Rol, string>> = { superadministrador: "Superadmin.", fiscalizacion: "Autoridad" };

function CeldaMatriz({ v }: { v: ValorMatriz }) {
  if (v === "si")
    return (
      <span role="img" aria-label="Sí">
        <Icono nombre="check" tam={16} />
      </span>
    );
  if (v === "proponer") return <span className="pn-tenue">Propone</span>;
  if (v === "ver") return <span className="pn-tenue">Ver</span>;
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="cl-oculto">No</span>
    </>
  );
}

export function TablaPermisos({ cfg }: { cfg: Configuracion }) {
  return (
    <table className="cl-tabla cl-tabla--estatica pn-ct-matriz">
      <caption className="cl-oculto">Permisos por rol</caption>
      <thead>
        <tr>
          <th scope="col">Permiso</th>
          {cfg.roles.map((x) => (
            <th key={x.rol} scope="col">
              {ROL_CORTO[x.rol] ?? x.texto}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {cfg.matriz.map((m) => (
          <tr key={m.codigo}>
            <th scope="row">{m.permiso}</th>
            {cfg.roles.map((x) => (
              <td key={x.rol}>
                <CeldaMatriz v={m.valores[x.rol]} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
