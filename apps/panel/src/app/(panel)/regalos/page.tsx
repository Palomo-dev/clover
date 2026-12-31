/**
 * Regalos de los rifadores a quienes compraron. Casi todo va solo; aquí llega lo que el sistema no pudo cerrar.
 * Estados: ?pestana=por_resolver|en_curso|cumplidos|todos · ?id=RG-… · ?ganador=… ·
 * ?accion=comprobar|escribir|plazo|sancionar|resolver|pedir-prueba|aceptar-prueba|levantar|detener.
 */
import { Detalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { SegmentoRegalos } from "@/datos/tipos/servidor";
import {
  aceptarPruebaRegalo, detenerRegalo, escribirRegalo, levantarFrenoRegalo, pedirPruebaRegalo, resolverRegalo, sancionarRegalo, ultimoPlazoRegalo,
} from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Dialogo, PieDialogo } from "@/locales/Dialogo";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, numero } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace, Cola, Fila, Herramientas, Pagina, Pestanas } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { PedidosPendientes } from "@/locales/servidor/automatica";
import { DialogosPedido } from "@/locales/servidor/DialogosPedido";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { Comprobacion, Metricas, SeccionesRegalo } from "@/locales/servidor/regalos";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Regalos" };

const RUTA = "/regalos";
const TITULO = "Regalos";
const SEGMENTOS: SegmentoRegalos[] = ["por_resolver", "en_curso", "cumplidos", "todos"];
const LISTA: Record<string, string> = { detener: "detener_regalo", "aceptar-prueba": "aceptar_prueba_regalo", sancionar: "sancionar_regalo", levantar: "levantar_freno_regalo", "pedido-no": "sop_rechazo_configuracion" };

export default async function Regalos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("RG", "regalos.ver");
  const repo = obtenerRepositorio();
  const ahora = sesion.ahora;
  const segmento = SEGMENTOS.find((s) => s === param(p, "pestana")) ?? "por_resolver";
  const accion = param(p, "accion");
  const q = param(p, "q");
  const pagina = Number(param(p, "pagina") ?? 1);
  const cola = await repo.colaRegalos(token, { segmento, pagina, porPagina: 8, ...(q ? { busqueda: q } : {}) });
  if (!cola.ok) return <NoDisponible titulo={TITULO} mensaje={cola.mensaje} />;
  const { segmentos, filas } = cola.valor;
  const id = param(p, "id") ?? (segmento === "todos" ? undefined : filas.elementos[0]?.codigo);
  const detalle = id ? await repo.detalleRegalo(token, id) : null;
  const d = detalle?.ok ? detalle.valor : null;
  const SIN = { accion: undefined, ganador: undefined, pedido: undefined };
  const base: Parametros = id ? { ...p, id } : p;
  const volver = urlCon(RUTA, base, SIN);
  const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, base, { ...SIN, accion: a, ...extra });
  const g = d?.ganadores.find((x) => x.id === param(p, "ganador"));
  const motivos = accion && LISTA[accion] ? await listaDe(repo, token, LISTA[accion]) : [];
  const comprobacion = d && accion === "comprobar" ? await repo.comprobarRegalo(token, d.codigo) : null;
  const metricas = segmento === "todos" && !d ? await repo.metricasRegalos(token) : null;
  const deSancion = sesion.permisos.includes("sanciones.decidir") || sesion.permisos.includes("regalos.gestionar") ? await repo.pedidosAprobacion(token, "regalo.sancionar") : null;
  const pedidos = deSancion?.ok ? deSancion.valor : [];
  const ocultos = { id: d?.codigo ?? "", ganador: g?.id ?? "" };

  return (
    <Pagina
      titulo={TITULO}
      descripcion={segmentos.por_resolver > 0 ? `${numero(segmentos.por_resolver)} por resolver · los demás van solos` : "Nada por resolver"}
      pestanas={
        <Pestanas
          etiqueta="Estado de los regalos"
          ruta={RUTA}
          parametros={p}
          actual={segmento}
          soltar={["q", "ganador"]}
          pestanas={[
            { codigo: "por_resolver", texto: "Por resolver", conteo: segmentos.por_resolver },
            { codigo: "en_curso", texto: "En curso", conteo: segmentos.en_curso },
            { codigo: "cumplidos", texto: "Cumplidos" },
            { codigo: "todos", texto: "Todos" },
          ]}
        />
      }
      cola={
        <Cola
          etiqueta="Cola de regalos"
          ruta={RUTA}
          parametros={p}
          rotulos={["Regalo y rifador", segmento === "por_resolver" ? "Vence" : "Cuándo"]}
          total={filas.total}
          pagina={pagina}
          porPagina={filas.porPagina}
          herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Regalo, rifa o rifador" />}
          vacia={
            <ColaSinFilas
              ruta={RUTA}
              parametros={p}
              ninguno="Ningún regalo"
              titulo={segmento === "por_resolver" ? "Todo va solo" : "Todavía no hay regalos aquí"}
              texto={segmento === "por_resolver" ? "Aquí llega solo lo que el sistema no puede resolver." : "Aparecen cuando un rifador crea uno."}
            />
          }
        >
          {filas.elementos.map((f) => {
            const fecha = f.vence ?? f.elegir;
            return (
              <Fila
                key={f.codigo}
                href={urlCon(RUTA, p, { id: f.codigo, accion: undefined, ganador: undefined })}
                elegida={f.codigo === id}
                titulo={f.nombre || f.que}
                detalle={`${f.codigo} · ${f.rifador}`}
                dato={fecha ? cuando(fecha, ahora) : ""}
                datoDetalle={f.porResolver[0]?.motivo ?? f.estadoTexto}
              />
            );
          })}
        </Cola>
      }
    >
      {metricas?.ok && <Metricas m={metricas.valor} />}
      <div className="pn-pila">
      {segmento === "por_resolver" && <PedidosPendientes pedidos={pedidos} con={con} />}
      <DialogosPedido pedido={pedidos.find((x) => x.codigo === param(p, "pedido"))} accion={accion} volver={volver} motivos={motivos} />
      {!d ? (
        <DetalleVacio
          titulo={detalle && !detalle.ok ? "No pudimos abrir este regalo" : filas.total === 0 ? "Nada por resolver" : "Elige un regalo"}
          texto={detalle && !detalle.ok ? detalle.mensaje : filas.total === 0 ? `${numero(segmentos.en_curso)} ${segmentos.en_curso === 1 ? "regalo está" : "regalos están"} en curso.` : "Aquí ves a quien ganó, la prueba y cómo se eligió."}
        />
      ) : (
        <>
          <Detalle
            inicio={
              <span className="pn-caja" aria-hidden="true">
                <Icono nombre="regalo" tam={24} />
              </span>
            }
            estado={<Etiq texto={d.estadoTexto} tono={d.porResolver.length > 0 ? "activa" : d.estado === "cumplido" || d.estado === "cerrado" ? "exito" : "neutra"} />}
            titulo={d.que}
            referencia={[d.codigo, d.rifa, d.premio, d.rifador].filter(Boolean).join(" · ")}
            {...(d.vence ? { vence: { etiqueta: "Vence", valor: cuando(d.vence, ahora) } } : d.elegir && !d.elegidos ? { vence: { etiqueta: "Se elige", valor: cuando(d.elegir, ahora) } } : {})}
            {...(d.puedeDetener && d.puede
              ? {
                  acciones: (
                    <BarraDecision responsable="No necesita aprobación.">
                      <BotonEnlace tono="rechazar" href={con("detener")}>
                        Detener este regalo
                      </BotonEnlace>
                    </BarraDecision>
                  ),
                }
              : {})}
          >
            <SeccionesRegalo d={d} con={con} />
          </Detalle>
          <Dialogo titulo="Cómo se eligió" detalle={`Prueba de ${d.codigo}`} abierto={accion === "comprobar"} hrefCerrar={volver} ancho={600}>
            {comprobacion?.ok ? <Comprobacion c={comprobacion.valor} /> : <p>{comprobacion ? comprobacion.mensaje : ""}</p>}
            <PieDialogo hrefCerrar={volver} cancelar="Cerrar" />
          </Dialogo>
          <DialogoServidor titulo="¿Detener este regalo?" detalle={`No se elige a nadie. Les avisamos al rifador y a ${numero(d.participan)} ${d.participan === 1 ? "persona" : "personas"}.`} abierto={accion === "detener" && d.puedeDetener} hrefCerrar={volver} accion={detenerRegalo} ocultos={{ id: d.codigo }} textoBoton="Detener" tono="rechazar" motivo={{ opciones: motivos }} />
          {g && (
            <>
              <DialogoServidor titulo={`Escribir a ${d.rifador}`} detalle="Le llega al chat de Soporte y al correo." abierto={accion === "escribir" && g.acciones.escribir} hrefCerrar={volver} accion={escribirRegalo} ocultos={ocultos} textoBoton="Enviar" campos={[{ nombre: "texto", tipo: "area", etiqueta: "Mensaje", minimo: 10 }]} />
              <DialogoServidor titulo="¿Dar un último plazo?" detalle="El rifador sigue sin poder crear regalos ni rifas hasta que entregue." abierto={accion === "plazo" && g.acciones.ultimoPlazo} hrefCerrar={volver} accion={ultimoPlazoRegalo} ocultos={ocultos} textoBoton="Dar el plazo" campos={[{ nombre: "hasta", tipo: "fechaHora", etiqueta: "Hasta", min: ahora.slice(0, 16) }, { nombre: "texto", tipo: "area", etiqueta: "Qué te dijo", minimo: 10 }]} />
              <DialogoServidor
                titulo="¿Cómo se resuelve?" detalle="Les avisamos a los dos con tu respuesta." abierto={accion === "resolver" && g.acciones.resolver} hrefCerrar={volver} accion={resolverRegalo} ocultos={ocultos} textoBoton="Resolver"
                campos={[
                  { nombre: "respuesta", tipo: "opciones", etiqueta: "Qué pasa ahora", opciones: [{ valor: "entregar_otra_vez", texto: "El rifador lo entrega otra vez" }, { valor: "si_se_entrego", texto: "Sí se entregó: la persona ve la prueba completa" }, { valor: "bono_mismo_valor", texto: "El rifador entrega un bono del mismo valor" }] },
                  { nombre: "texto", tipo: "area", etiqueta: "Explícalo", minimo: 10 },
                ]}
              />
              <DialogoServidor titulo="¿Pedir otra prueba?" detalle={`Le escribimos a ${d.rifador.replace(/\.$/, "")}.`} abierto={accion === "pedir-prueba" && g.acciones.revisarPrueba} hrefCerrar={volver} accion={pedirPruebaRegalo} ocultos={ocultos} textoBoton="Pedir la prueba" campos={[{ nombre: "texto", tipo: "area", etiqueta: "Mensaje", minimo: 10 }]} />
              <DialogoServidor titulo="¿Aceptar esta prueba?" detalle={`${g.alias} todavía tiene que confirmar que lo recibió.`} abierto={accion === "aceptar-prueba" && g.acciones.revisarPrueba} hrefCerrar={volver} accion={aceptarPruebaRegalo} ocultos={ocultos} textoBoton="Aceptarla" motivo={{ opciones: motivos }} />
              <DialogoServidor titulo="¿Levantar el freno?" detalle={`${d.rifador} podrá crear regalos y rifas otra vez.`} abierto={accion === "levantar" && g.acciones.levantarFreno} hrefCerrar={volver} accion={levantarFrenoRegalo} ocultos={ocultos} textoBoton="Levantar el freno" motivo={{ opciones: motivos }} />
              <DialogoServidor
                titulo={`¿Proponer una sanción a ${d.rifador}?`} detalle="Se aplica cuando otra persona la apruebe." abierto={accion === "sancionar" && g.acciones.sancionar} hrefCerrar={volver} accion={sancionarRegalo} ocultos={ocultos} textoBoton="Proponer" tono="rechazar"
                campos={[{ nombre: "tipo", tipo: "opciones", etiqueta: "Sanción", valor: "advertencia", opciones: [{ valor: "advertencia", texto: "Advertencia" }, { valor: "suspension", texto: "Suspender 7 días: no publica rifas ni regalos nuevos" }] }]}
                motivo={{ opciones: motivos }}
              />
            </>
          )}
        </>
      )}
      </div>
    </Pagina>
  );
}
