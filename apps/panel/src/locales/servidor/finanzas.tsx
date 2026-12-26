/**
 * Finanzas · «Derechos» y «Comisiones» con el servidor: las sumas, los segmentos, los filtros y la tabla completa,
 * con su reporte en PDF y Excel. En Derechos se registra el giro que ya se hizo en el banco (?accion=girar&id=RF-…),
 * otra persona lo aprueba (?accion=pedido-si|pedido-no&pedido=AP-…) y queda con su soporte (?accion=ver-giro&id=RF-…).
 */
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { Cifra, Datos } from "@clover/ui-web";
import { registrarGiro } from "@/acciones/servidor";
import type { Repositorio } from "@/datos";
import type { FilaLibroComisiones, FilaLibroDerechos, FiltroLibro, GiroDerechos, LibroDescargable, LibroFinanzas, RifaLibro } from "@/datos/tipos/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { DetalleVacio } from "@/locales/estados";
import { fecha, fechaHora, NOMBRE_LOTERIA, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BotonEnlace, EnlaceQuieto, EnlaceTexto, Paginacion } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { PedidosPendientes } from "./automatica";
import { CamposRango, ErrorRango, rangoDe } from "./CamposRango";
import { DialogoServidor } from "./DialogoServidor";
import { DialogosPedido } from "./DialogosPedido";
import { hrefArchivo } from "./rifas";

const RUTA = "/finanzas";
const SIN_DIALOGO = { id: undefined, accion: undefined, pedido: undefined };
const LIMPIO = { pagina: undefined, ...SIN_DIALOGO };

const SEGMENTOS = {
  derechos: [["todos", "Todos"], ["por_liquidar", "Por liquidar"], ["por_girar", "Por girar"], ["girados", "Girados"], ["devueltos", "Devueltos"]],
  comisiones: [["todas", "Todas"], ["por_liquidar", "Por liquidar"], ["liquidadas", "Liquidadas"]],
} as const;

const rifas = (n: number) => (n === 1 ? "1 rifa" : `${numero(n)} rifas`);
const dia = (f: string) => fecha(`${f}T12:00:00-05:00`);
const plata = (v: number | undefined) => (v === undefined ? <span className="pn-tenue">Sin liquidar</span> : pesos(v));

function CeldaRifa({ r, nota }: { r: RifaLibro; nota?: string | undefined }) {
  return (
    <td>
      <span className="cl-tabla__principal">{r.nombre}</span>
      <span className="cl-tabla__sub">
        <EnlaceTexto href={`/rifas?pestana=todas&id=${r.id}`}>{r.id}</EnlaceTexto> · {r.rifador}
        {nota ? ` · ${nota}` : ""}
      </span>
    </td>
  );
}

function CeldaSorteo({ r }: { r: RifaLibro }) {
  return (
    <td>
      {r.sorteo ? fecha(r.sorteo) : "Sin fecha"}
      <span className="cl-tabla__sub">{r.loteria ? (NOMBRE_LOTERIA[r.loteria as keyof typeof NOMBRE_LOTERIA] ?? "Número al azar") : "Número al azar"}</span>
    </td>
  );
}

type ConHref = (accion: string, extra?: Record<string, string>) => string;

/** Lo que se compara con el soporte del banco. */
export function DatosGiro({ giro, rifa }: { giro: GiroDerechos; rifa?: string }) {
  return (
    <Datos
      filas={[
        ...(rifa ? [{ etiqueta: "Rifa", valor: rifa }] : []),
        { etiqueta: "Valor", valor: pesos(giro.valor) },
        { etiqueta: "Fecha del giro", valor: dia(giro.fecha) },
        { etiqueta: "Referencia", valor: giro.referencia },
        {
          etiqueta: "Soporte",
          valor: giro.soporte ? (
            <a className="cl-enlace" href={hrefArchivo(giro.soporte)} target="_blank" rel="noopener noreferrer">
              Abrir el soporte
            </a>
          ) : (
            "No se puede abrir"
          ),
        },
      ]}
    />
  );
}

function EstadoDerechos({ f, puedePedir, con }: { f: FilaLibroDerechos; puedePedir: boolean; con: ConHref }) {
  if (f.giroPedido) {
    return (
      <>
        <Etiq texto="Giro por aprobar" tono="activa" />
        <span className="cl-tabla__sub">Pedido el {fechaHora(f.giroPedido.cuando)}</span>
      </>
    );
  }
  return (
    <>
      <Etiq texto={f.estadoTexto} tono={f.estado === "por_girar" ? "activa" : f.estado === "girados" ? "exito" : "neutra"} />
      {f.giro ? <span className="cl-tabla__sub">El {dia(f.giro.fecha)}</span> : f.recibido && <span className="cl-tabla__sub">Recibidos el {fecha(f.recibido)}</span>}
      {f.giro ? (
        <span className="pn-tras-estado">
          <BotonEnlace compacto href={con("ver-giro", { id: f.rifa.id })} scroll={false} aria-label={`Ver el giro de ${f.rifa.id}`}>
            Ver el giro
          </BotonEnlace>
        </span>
      ) : (
        puedePedir &&
        f.estado === "por_girar" &&
        f.porGirar > 0 && (
          <span className="pn-tras-estado">
            <BotonEnlace compacto href={con("girar", { id: f.rifa.id })} scroll={false} aria-label={`Registrar el giro de ${f.rifa.id}`}>
              Registrar el giro
            </BotonEnlace>
          </span>
        )
      )}
    </>
  );
}

function TablaDerechos({ filas, puedePedir, con }: { filas: FilaLibroDerechos[]; puedePedir: boolean; con: ConHref }) {
  return (
    <table className="cl-tabla cl-tabla--estatica">
      <caption className="cl-solo-lector">Derechos de explotación por rifa</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col">Sorteo</th>
          <th scope="col" className="cl-tabla__num">Total emitido</th>
          <th scope="col" className="cl-tabla__num">Pagado</th>
          <th scope="col" className="cl-tabla__num">Por devolver</th>
          <th scope="col" className="cl-tabla__num">Por girar</th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id}>
            <CeldaRifa r={f.rifa} />
            <CeldaSorteo r={f.rifa} />
            <td className="cl-tabla__num">{pesos(f.totalEmitido)}</td>
            <td className="cl-tabla__num">
              {pesos(f.pagado)}
              <span className="cl-tabla__sub">{f.tarifa}</span>
            </td>
            <td className="cl-tabla__num">{plata(f.porDevolver)}</td>
            <td className="cl-tabla__num">{pesos(f.porGirar)}</td>
            <td>
              <EstadoDerechos f={f} puedePedir={puedePedir} con={con} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TablaComisiones({ filas }: { filas: FilaLibroComisiones[] }) {
  return (
    <table className="cl-tabla cl-tabla--estatica">
      <caption className="cl-solo-lector">Comisión de Clover por rifa</caption>
      <thead>
        <tr>
          <th scope="col">Rifa</th>
          <th scope="col">Sorteo</th>
          <th scope="col" className="cl-tabla__num">Vendido</th>
          <th scope="col" className="cl-tabla__num">Comisión</th>
          <th scope="col" className="cl-tabla__num">Pasarela</th>
          <th scope="col" className="cl-tabla__num">Neto</th>
          <th scope="col">Estado</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.rifa.id}>
            <CeldaRifa r={f.rifa} nota={f.verificada ? "Verificada por Clover" : undefined} />
            <CeldaSorteo r={f.rifa} />
            <td className="cl-tabla__num">{pesos(f.vendido)}</td>
            <td className="cl-tabla__num">
              {plata(f.comision)}
              <span className="cl-tabla__sub">{f.tarifa}</span>
            </td>
            <td className="cl-tabla__num">{plata(f.pasarela)}</td>
            <td className="cl-tabla__num">{plata(f.neto)}</td>
            <td>
              <Etiq texto={f.estadoTexto} tono={f.estado === "liquidada" ? "exito" : "neutra"} />
              {f.liquidada && <span className="cl-tabla__sub">El {fecha(f.liquidada)}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Pide la tabla con lo que dice la URL (`segmento`, `q`, `loteria`, `rifador`, `desde`, `hasta`, `pagina`) y la pinta. */
export async function Libro({ cual, repo, token, p, puedePedir = false, hoy }: { cual: "derechos" | "comisiones"; repo: Repositorio; token: string; p: Parametros; puedePedir?: boolean; hoy: string }) {
  const segmentos: readonly (readonly [string, string])[] = SEGMENTOS[cual];
  const segmento = segmentos.find(([v]) => v === param(p, "segmento"))?.[0] ?? (segmentos[0]?.[0] as string);
  const rango = rangoDe(p);
  const { desde, hasta, alReves } = rango;
  const q = param(p, "q")?.trim();
  const loteria = param(p, "loteria");
  const rifador = param(p, "rifador");
  const filtro: FiltroLibro = {
    segmento,
    ...(q ? { busqueda: q } : {}),
    ...(loteria && loteria in NOMBRE_LOTERIA ? { loteria } : {}),
    ...(rifador ? { rifador } : {}),
    ...(desde && !alReves ? { desde } : {}),
    ...(hasta && !alReves ? { hasta } : {}),
  };
  const pedido = { ...filtro, pagina: Math.max(1, Math.floor(Number(param(p, "pagina") ?? 1)) || 1) };

  let libro: LibroFinanzas<unknown>;
  let tabla: ReactNode;
  let porAprobar: ReactNode = null;
  let dialogos: ReactNode = null;
  if (cual === "derechos") {
    const [r, giros] = await Promise.all([repo.derechosFinanzas(token, pedido), repo.pedidosAprobacion(token, "derechos.registrar_giro")]);
    if (!r.ok) return <SinLibro mensaje={r.mensaje} error={r.error} />;
    libro = r.valor;
    const accion = param(p, "accion");
    const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, p, { ...SIN_DIALOGO, accion: a, ...extra });
    const volver = urlCon(RUTA, p, SIN_DIALOGO);
    const f = r.valor.filas.elementos.find((x) => x.rifa.id === param(p, "id"));
    const pedidos = giros.ok ? giros.valor : [];
    tabla = <TablaDerechos filas={r.valor.filas.elementos} puedePedir={puedePedir} con={con} />;
    porAprobar = <PedidosPendientes pedidos={pedidos} con={con} />;
    dialogos = (
      <>
        {f && (
          <DialogoServidor
            titulo="Registrar el giro"
            detalle={`${f.rifa.nombre} · ${f.rifa.id}. Son ${pesos(f.porGirar)} para el operador. Clover no mueve esta plata: anota aquí el giro que ya hiciste en el banco.`}
            abierto={accion === "girar" && puedePedir && !f.giro && !f.giroPedido}
            hrefCerrar={volver}
            accion={registrarGiro}
            ocultos={{ rifa: f.rifa.id }}
            textoBoton="Pedir la aprobación"
            campos={[
              { nombre: "valor", tipo: "numero", etiqueta: "Valor girado", unidad: "pesos" },
              { nombre: "fecha", tipo: "fecha", etiqueta: "Fecha del giro", max: hoy },
              { nombre: "referencia", tipo: "texto", etiqueta: "Referencia del banco", maximo: 64 },
              { nombre: "soporte_ref", tipo: "archivo", etiqueta: "Soporte del banco", acepta: "application/pdf,image/jpeg,image/png", ayuda: "PDF o foto, hasta 10 MB." },
              { nombre: "nota", tipo: "area", etiqueta: "Nota", opcional: true, maximo: 1000, filas: 2, ayuda: "La lee quien lo aprueba." },
            ]}
          />
        )}
        {f?.giro && (
          <Dialogo titulo="Giro de los derechos" detalle={`${f.rifa.nombre} · ${f.rifa.id}`} abierto={accion === "ver-giro"} hrefCerrar={volver}>
            <div className="pn-dialogo__forma">
              <DatosGiro giro={f.giro} />
              <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
            </div>
          </Dialogo>
        )}
        <DialogosPedido pedido={pedidos.find((x) => x.codigo === param(p, "pedido"))} accion={accion} volver={volver} />
      </>
    );
  } else {
    const r = await repo.comisionesFinanzas(token, pedido);
    if (!r.ok) return <SinLibro mensaje={r.mensaje} error={r.error} />;
    libro = r.valor;
    tabla = <TablaComisiones filas={r.valor.filas.elementos} />;
  }

  const t = (k: string) => libro.totales[k] ?? 0;
  const filtrado = !!q || !!filtro.loteria || !!rifador || !!param(p, "desde") || !!param(p, "hasta");
  const archivo = (que: LibroDescargable, formato: "pdf" | "xlsx") => {
    const b = new URLSearchParams({ cual: que, formato });
    // Compradores va por fecha de compra, no de sorteo: sale completo.
    if (que === "compradores") return `${RUTA}/reportes?${b}`;
    for (const [k, v] of Object.entries({ segmento, q, loteria: filtro.loteria, rifador, desde: filtro.desde, hasta: filtro.hasta })) if (v) b.set(k, v);
    return `${RUTA}/reportes?${b}`;
  };
  return (
    <div className="pn-hoja-servidor pn-comisiones pn-libro">
      {porAprobar}
      <div className="pn-cifras">
        {cual === "derechos" ? (
          <>
            <Cifra etiqueta="Pagado por los rifadores" valor={pesos(t("pagado"))} detalle={rifas(t("rifas"))} />
            <Cifra etiqueta="Total emitido" valor={pesos(t("total_emitido"))} detalle="Los derechos se calculan sobre esto" />
            <Cifra className="pn-cifra-menta" etiqueta="Por girar al operador" valor={pesos(t("por_girar"))} />
          </>
        ) : (
          <>
            <Cifra etiqueta="Vendido" valor={pesos(t("vendido"))} detalle={`${rifas(t("rifas"))} ${t("rifas") === 1 ? "liquidada" : "liquidadas"}`} />
            <Cifra etiqueta="Comisión de Clover" valor={pesos(t("comision"))} />
            <Cifra etiqueta="Pasarela" valor={pesos(t("pasarela"))} />
            <Cifra className="pn-cifra-menta" etiqueta="Neto para rifadores" valor={pesos(t("neto"))} />
          </>
        )}
      </div>
      <section className="pn-tarjeta" aria-label={cual === "derechos" ? "Derechos" : "Comisiones"}>
        <div className="pn-tarjeta__cabeza">
          <nav className="pn-subcolas" aria-label="Estado">
            {segmentos.map(([v, texto]) => (
              <EnlaceQuieto
                key={v}
                className={`cl-etiqueta cl-etiqueta--${v === segmento ? "activa" : "neutra"}`}
                href={urlCon(RUTA, p, { ...LIMPIO, segmento: v })}
                aria-current={v === segmento ? "page" : undefined}
              >
                {texto} {(libro.conteos[v] ?? 0) > 0 && <b>{numero(libro.conteos[v] ?? 0)}</b>}
              </EnlaceQuieto>
            ))}
          </nav>
          <div className="pn-botones">
            <a className="cl-enlace" href={archivo(cual, "pdf")} download>
              Bajar en PDF
            </a>
            <a className="cl-enlace" href={archivo(cual, "xlsx")} download>
              Bajar en Excel
            </a>
            <a className="cl-enlace" href={archivo("compradores", "xlsx")} download>
              Compradores en Excel
            </a>
          </div>
        </div>
        <div className="pn-barra-filtros">
          <form className="pn-herramientas" action={RUTA} method="get" role="search">
            <input type="hidden" name="pestana" value={cual} />
            <input type="hidden" name="segmento" value={segmento} />
            {rifador && <input type="hidden" name="rifador" value={rifador} />}
            <span className="cl-entrada cl-entrada--buscar">
              <Icono nombre="buscar" tam={16} />
              <input name="q" type="search" placeholder="Rifa o rifador" aria-label="Rifa o rifador" defaultValue={q ?? ""} />
            </span>
            <span className="cl-entrada">
              <select name="loteria" aria-label="Lotería" defaultValue={filtro.loteria ?? ""}>
                <option value="">Todas las loterías</option>
                {Object.entries(NOMBRE_LOTERIA).map(([v, nombre]) => (
                  <option key={v} value={v}>
                    {nombre}
                  </option>
                ))}
              </select>
              <Icono nombre="abajo" tam={16} />
            </span>
            <CamposRango p={p} rango={rango} de="Sorteo" />
            <button type="submit" className="cl-btn cl-btn--secundario cl-btn--compacto">
              Ver
            </button>
            {filtrado && <EnlaceTexto href={urlCon(RUTA, { pestana: cual }, { segmento })}>Quitar filtros</EnlaceTexto>}
          </form>
          <ErrorRango rango={rango} />
        </div>
        {libro.filas.total === 0 ? (
          <p className="pn-tarjeta__vacia">
            {filtrado ? "Ninguna rifa cumple esos filtros." : cual === "derechos" ? "No hay derechos en este estado. Las rifas Verificadas por Clover no los pagan." : "No hay comisiones en este estado."}
          </p>
        ) : (
          <>
            <div className="pn-tabla-ancha" tabIndex={0} role="group" aria-label={cual === "derechos" ? "Derechos por rifa" : "Comisiones por rifa"}>
              {tabla}
            </div>
            {libro.filas.total > libro.filas.porPagina ? (
              <Paginacion total={libro.filas.total} pagina={libro.filas.pagina} porPagina={libro.filas.porPagina} ruta={RUTA} parametros={p} />
            ) : (
              <p className="pn-ct-pie">{rifas(libro.filas.total)}</p>
            )}
          </>
        )}
      </section>
      {dialogos}
    </div>
  );
}

function SinLibro({ mensaje, error }: { mensaje: string; error: string }) {
  if (error === "sin_permiso") redirect("/sin-permiso");
  return <DetalleVacio titulo="No pudimos cargar esta tabla" texto={mensaje} />;
}
