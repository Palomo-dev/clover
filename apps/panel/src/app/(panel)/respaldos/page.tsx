/**
 * Respaldos: Clover responde si el rifador no entrega el premio a tiempo. La cola con lo que espera a una persona,
 * cada caso hasta que el premio queda entregado, y el fondo. Estados: ?pestana=por_atender|activos|cerrados|fondo ·
 * ?id=RC-… (o ?caso=CR-…) · ?accion=llamar|cotizar|comprar|devolver|cita|entregar|entrego|cobrar|tope|tope-no|poliza-si|poliza-no|anular|aportar.
 */
import { Detalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import type { FilaRespaldo, SegmentoRespaldos } from "@/datos/tipos/servidor";
import {
  aceptarPoliza, anularRespaldo, aportarFondo, aprobarCompra, citarRespaldo, cobrarRespaldo, devolverCompra, entregarRespaldo, pedirTope, rechazarPoliza, rechazarTope,
  registrarLlamada, rifadorEntrego, subirCotizacion,
} from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import { BarraDecision, BotonEnlace, Cola, Fila, Herramientas, Pagina, Pestanas, VencenHoy } from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { Etiq } from "@/locales/operacion/piezas";
import { PedidosPendientes } from "@/locales/servidor/automatica";
import { DialogosPedido } from "@/locales/servidor/DialogosPedido";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { ESTADO_CASO, Fondo, SeccionesCasoRespaldo, SeccionesRespaldo } from "@/locales/servidor/respaldos";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Respaldos" };

const RUTA = "/respaldos";
const TITULO = "Respaldos";
const SEGMENTOS: SegmentoRespaldos[] = ["por_atender", "activos", "cerrados"];
const PENDIENTE: Record<string, string> = { tope: "Pasa el tope", poliza: "Póliza por revisar" };
const LISTA: Record<string, string> = { tope: "tope_respaldo", anular: "anular_respaldo", comprar: "comprar_respaldo", aportar: "fondo_respaldo", "pedido-no": "sop_rechazo_configuracion" };

const loQueEspera = (f: FilaRespaldo) => (f.pendiente === "caso" && f.caso ? ESTADO_CASO[f.caso.estado] : (PENDIENTE[f.pendiente ?? ""] ?? f.estadoTexto));

export default async function Respaldos({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("RC", "respaldos.ver");
  const repo = obtenerRepositorio();
  const ahora = sesion.ahora;
  const pestana = param(p, "pestana") ?? "por_atender";
  const segmento = SEGMENTOS.find((s) => s === pestana) ?? "por_atender";
  const accion = param(p, "accion");
  const q = param(p, "q");
  const pagina = Number(param(p, "pagina") ?? 1);
  const cola = await repo.colaRespaldos(token, { segmento, pagina, porPagina: 8, ...(q ? { busqueda: q } : {}) });
  if (!cola.ok) return <NoDisponible titulo={TITULO} mensaje={cola.mensaje} />;
  const { segmentos, filas } = cola.valor;

  // «Abrir en Respaldos» del tablero llega con el caso: se busca el respaldo que lo tiene.
  const caso = param(p, "caso");
  const id = param(p, "id") ?? (caso ? filas.elementos.find((f) => f.caso?.codigo === caso)?.codigo : undefined) ?? filas.elementos[0]?.codigo;
  const SIN = { accion: undefined, pedido: undefined };
  const base: Parametros = pestana === "fondo" || !id ? p : { ...p, id };
  const volver = urlCon(RUTA, base, SIN);
  const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, base, { ...SIN, accion: a, ...extra });
  const motivos = accion && LISTA[accion] ? await listaDe(repo, token, LISTA[accion]) : [];
  const puedeReporte = sesion.permisos.includes("respaldos.ver");
  const enUso = filas.elementos.filter((f) => f.pendiente === "caso").length;

  const marco = {
    titulo: TITULO,
    ...(segmento === "por_atender" && pestana !== "fondo" ? { marcas: <VencenHoy n={enUso} texto={`${enUso} en uso`} /> } : {}),
    descripcion: "Clover responde si el rifador no entrega a tiempo · solo rifas Verificadas por Clover",
    ...(puedeReporte
      ? {
          acciones: (
            <>
              <a className="cl-btn cl-btn--secundario" href="/respaldos/reporte?formato=pdf" download>
                <Icono nombre="descargar" />
                Reporte
              </a>
              <a className="cl-btn cl-btn--secundario" href="/respaldos/reporte?formato=xlsx" download>
                Excel
              </a>
            </>
          ),
        }
      : {}),
    pestanas: (
      <Pestanas
        etiqueta="Estado de los respaldos"
        ruta={RUTA}
        parametros={p}
        actual={pestana}
        soltar={["q", "caso", "pedido"]}
        pestanas={[
          { codigo: "por_atender", texto: "Por atender", conteo: segmentos.por_atender },
          { codigo: "activos", texto: "Activos", conteo: segmentos.activos },
          { codigo: "cerrados", texto: "Cerrados" },
          { codigo: "fondo", texto: "Fondo" },
        ]}
      />
    ),
  };

  if (pestana === "fondo") {
    const fondo = await repo.fondoRespaldo(token);
    if (!fondo.ok) return <NoDisponible titulo={TITULO} mensaje={fondo.mensaje} />;
    const f = fondo.valor;
    const puedeAportar = sesion.permisos.includes("respaldos.pagar");
    return (
      <Pagina
        {...marco}
        acciones={
          <>
            {marco.acciones}
            {puedeAportar && <BotonEnlace tono="negro" href={con("aportar")}>Registrar un aporte</BotonEnlace>}
          </>
        }
      >
        <Fondo f={f} con={con} />
        <DialogoServidor
          titulo="Registrar un aporte al fondo"
          detalle="Entra al fondo cuando otra persona lo apruebe."
          abierto={accion === "aportar" && puedeAportar}
          hrefCerrar={volver}
          accion={aportarFondo}
          ocultos={{}}
          textoBoton="Pedir aprobación"
          campos={[
            { nombre: "valor", tipo: "numero", etiqueta: "Valor", unidad: "pesos" },
            { nombre: "referencia", tipo: "texto", etiqueta: "Referencia de la transferencia" },
          ]}
          motivo={{ opciones: motivos }}
        />
        <DialogosPedido pedido={f.pedidos.find((x) => x.codigo === param(p, "pedido"))} accion={accion} volver={volver} motivos={motivos} />
      </Pagina>
    );
  }

  const detalle = id ? await repo.detalleRespaldo(token, id) : null;
  const d = detalle?.ok ? detalle.valor : null;
  const c = d?.casoAbierto && d.casoAbierto.estado !== "cancelado" ? d.casoAbierto : undefined;
  const a = c?.acciones;
  const segunda = !!c?.compra?.primera && !c.compra.segunda;
  const yo = sesion.persona.clave;
  const pedido = (accion: string) => !!d?.pedidos.some((x) => x.accion === accion);
  // La segunda aprobación la da otra persona: a quien ya aprobó no se le ofrece el botón.
  const yaAprobe = segunda && c?.compra?.primera === yo;

  const botones =
    d && (
      <>
        {a?.rechazarCompra && c?.compra && <BotonEnlace href={con("devolver")}>Volver a cotizar</BotonEnlace>}
        {a?.llamar && <BotonEnlace {...(c?.estado === "por_llamar" ? { tono: "negro" as const } : {})} href={con("llamar")}>Registrar llamada</BotonEnlace>}
        {a?.rifadorEntrego && <BotonEnlace href={con("entrego")}>El rifador ya entregó</BotonEnlace>}
        {a?.cobrar && c && c.cobro.debe > 0 && <BotonEnlace href={con("cobrar")}>Registrar un pago del rifador</BotonEnlace>}
        {a?.cotizar && <BotonEnlace tono="negro" href={con("cotizar")}>{c?.cotizacion ? "Cambiar la cotización" : "Subir la cotización"}</BotonEnlace>}
        {a?.entregar && !c?.cita && <BotonEnlace href={con("cita")}>Agendar la entrega</BotonEnlace>}
        {a?.entregar && <BotonEnlace tono="negro" href={con("entregar")}>Subir el acta</BotonEnlace>}
        {a?.aprobarCompra && !yaAprobe && <BotonEnlace tono="aprobar" href={con("comprar")}>{segunda ? "Aprobar la compra, 2 de 2" : "Aprobar la compra, 1 de 2"}</BotonEnlace>}
        {d.acciones.anular && !c && !pedido("respaldo.anular") && <BotonEnlace tono="rechazar" href={con("anular")}>Anular el respaldo</BotonEnlace>}
        {d.pendiente === "tope" && d.acciones.pedirTope && (
          <>
            <BotonEnlace tono="rechazar" href={con("tope-no")}>No publicar</BotonEnlace>
            {!pedido("respaldo.tope_mayor") && <BotonEnlace tono="negro" href={con("tope")}>Pedir un tope mayor</BotonEnlace>}
          </>
        )}
        {d.acciones.revisarPoliza && (
          <>
            <BotonEnlace tono="rechazar" href={con("poliza-no")}>Rechazar la póliza</BotonEnlace>
            <BotonEnlace tono="aprobar" href={con("poliza-si")}>Aceptar la póliza</BotonEnlace>
          </>
        )}
      </>
    );
  const hayBotones =
    !!d && (!!a && (a.llamar || a.rifadorEntrego || a.cotizar || a.entregar || a.aprobarCompra || a.rechazarCompra || (a.cobrar && (c?.cobro.debe ?? 0) > 0)) || (d.acciones.anular && !c && !pedido("respaldo.anular")) || (d.pendiente === "tope" && d.acciones.pedirTope) || d.acciones.revisarPoliza);
  const pie = yaAprobe ? "Ya aprobaste la compra. Falta otra persona." : c ? ESTADO_CASO[c.estado] : d?.estado === "activo" ? "Se activó solo al publicar la rifa." : pedido("respaldo.tope_mayor") ? "Falta que otra persona apruebe el tope." : d?.pendiente === "tope" ? "Pide un tope mayor o no la publiques." : d?.estadoTexto;

  return (
    <Pagina
      {...marco}
      cola={
        <Cola
          etiqueta="Cola de respaldos"
          ruta={RUTA}
          parametros={p}
          rotulos={["Premio y rifador", "Cubre"]}
          total={filas.total}
          pagina={pagina}
          porPagina={filas.porPagina}
          herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Código, rifa o rifador" />}
          vacia={
            <ColaSinFilas
              ruta={RUTA}
              parametros={p}
              ninguno="Ningún respaldo"
              titulo={segmento === "por_atender" ? "Nadie está en mora" : segmento === "activos" ? "No hay respaldos activos" : "Todavía no se cierra ninguno"}
              texto={segmento === "por_atender" ? "Si un rifador no entrega a tiempo, aparece aquí." : "Cada rifa Verificada por Clover tiene el suyo."}
            />
          }
        >
          {filas.elementos.map((f) => (
            <Fila
              key={f.codigo}
              href={urlCon(RUTA, p, { id: f.codigo, caso: undefined, accion: undefined })}
              elegida={f.codigo === id}
              titulo={f.rifa.nombre}
              detalle={`${f.codigo} · ${f.rifador.nombre}`}
              dato={pesos(f.cubreHasta)}
              datoDetalle={loQueEspera(f)}
            />
          ))}
        </Cola>
      }
    >
      {!d ? (
        <DetalleVacio
          titulo={detalle && !detalle.ok ? "No pudimos abrir este respaldo" : filas.total === 0 ? "Nada por atender" : "Elige un respaldo"}
          texto={detalle && !detalle.ok ? detalle.mensaje : `${numero(segmentos.activos)} ${segmentos.activos === 1 ? "respaldo activo" : "respaldos activos"}.`}
        />
      ) : (
        <div className="pn-pila">
          <PedidosPendientes pedidos={d.pedidos.filter((x) => x.accion !== "respaldo.comprar")} con={con} />
          <Detalle
            inicio={<MiniPremio nombre={d.rifa.nombre} rifa={d.rifa.id} />}
            estado={
              <>
                <Etiq texto={d.pendiente && d.pendiente !== "caso" ? (PENDIENTE[d.pendiente] ?? d.estadoTexto) : d.estadoTexto} tono={d.pendiente ? "activa" : d.estado === "activo" ? "exito" : "neutra"} />
                {c && <Etiq texto={ESTADO_CASO[c.estado]} tono={c.estado === "entregado" ? "exito" : "neutra"} />}
                <Etiq texto="Verificada por Clover" tono="base" />
              </>
            }
            titulo={d.rifa.nombre}
            referencia={[d.codigo, d.rifa.id, d.rifador.nombre].filter(Boolean).join(" · ")}
            {...(d.venceEntrega ? { vence: { etiqueta: Date.parse(d.venceEntrega) < Date.parse(ahora) ? "Venció" : "Vence la entrega", valor: cuando(d.venceEntrega, ahora) } } : {})}
            {...(hayBotones ? { acciones: <BarraDecision responsable={pie}>{botones}</BarraDecision> } : {})}
          >
            {c && <SeccionesCasoRespaldo d={d} c={c} ahora={ahora} />}
            <SeccionesRespaldo d={d} conCaso={!!c} />
          </Detalle>
          <DialogosPedido pedido={d.pedidos.find((x) => x.codigo === param(p, "pedido"))} accion={accion} volver={volver} motivos={motivos} />
          {c && a && (
            <>
              <DialogoServidor
                titulo="Registrar la llamada" detalle={d.rifador.nombre} abierto={accion === "llamar" && a.llamar} hrefCerrar={volver} accion={registrarLlamada} ocultos={{ id: c.codigo }} textoBoton="Guardar"
                campos={[
                  { nombre: "resultado", tipo: "opciones", etiqueta: "Qué pasó", opciones: [{ valor: "va_a_entregar", texto: "Contestó y va a entregar" }, { valor: "no_va_a_entregar", texto: "Contestó y no va a entregar" }, { valor: "no_contesto", texto: "No contestó" }] },
                  { nombre: "texto", tipo: "area", etiqueta: "Qué dijo", opcional: true },
                ]}
              />
              <DialogoServidor
                titulo="Subir la cotización" detalle={`Del almacén que vende ${c.premio.nombre}. Se declaró por ${pesos(c.premio.valor)}.`} abierto={accion === "cotizar" && a.cotizar} hrefCerrar={volver} accion={subirCotizacion} ocultos={{ id: c.codigo }} textoBoton="Guardar" ancho={600}
                campos={[
                  { nombre: "proveedor", tipo: "texto", etiqueta: "Almacén" },
                  { nombre: "descripcion", tipo: "texto", etiqueta: "Qué cotiza" },
                  { nombre: "valor", tipo: "numero", etiqueta: "Lo que paga Clover", unidad: "pesos" },
                  { nombre: "mismo", tipo: "opciones", etiqueta: "Es el mismo premio", valor: "si", opciones: [{ valor: "si", texto: "Sí, el mismo" }, { valor: "no", texto: "No, uno equivalente" }] },
                  { nombre: "valor_comercial", tipo: "numero", etiqueta: "Valor comercial del equivalente", unidad: "pesos", si: { campo: "mismo", valor: "no" }, ayuda: `${pesos(c.premio.valor)} o más, lo que vale el premio de la rifa.` },
                  { nombre: "por_que", tipo: "area", etiqueta: "Por qué es equivalente", minimo: 10, si: { campo: "mismo", valor: "no" }, ayuda: "Quien ganó tiene que aceptarlo." },
                  { nombre: "archivo", tipo: "archivo", etiqueta: "Cotización", acepta: "application/pdf,image/jpeg,image/png", ayuda: "PDF o foto, hasta 10 MB." },
                ]}
              />
              <DialogoServidor
                titulo={`¿Comprar el premio por ${pesos(c.compra?.valor ?? c.cotizacion?.valor ?? 0)}?`} detalle={segunda ? "Con tu aprobación se completan las dos y se puede comprar." : "Falta que otra persona también apruebe."} abierto={accion === "comprar" && a.aprobarCompra && !yaAprobe} hrefCerrar={volver} accion={aprobarCompra} ocultos={{ id: c.codigo }} textoBoton={segunda ? "Aprobar 2 de 2" : "Aprobar 1 de 2"} tono="aprobar"
                campos={[
                  { nombre: "mismo", tipo: "casilla", etiqueta: "Es el mismo premio o uno equivalente." },
                  { nombre: "no_entrego", tipo: "casilla", etiqueta: "Llamamos al rifador y no entregó." },
                ]}
                {...(segunda ? {} : { motivo: { opciones: motivos } })}
              />
              <DialogoServidor titulo="¿Volver a cotizar?" detalle="La compra no se hace. Hay que subir otra cotización." abierto={accion === "devolver" && a.rechazarCompra} hrefCerrar={volver} accion={devolverCompra} ocultos={{ id: c.codigo }} textoBoton="Volver a cotizar" campos={[{ nombre: "texto", tipo: "area", etiqueta: "Por qué", minimo: 10 }]} />
              <DialogoServidor
                titulo="Agendar la entrega" detalle={`Le avisamos a ${c.ganador}.`} abierto={accion === "cita" && a.entregar} hrefCerrar={volver} accion={citarRespaldo} ocultos={{ id: c.codigo }} textoBoton="Agendar"
                campos={[
                  { nombre: "fecha", tipo: "fecha", etiqueta: "Día", min: ahora.slice(0, 10) },
                  { nombre: "franja", tipo: "lista", etiqueta: "Franja", opciones: ["08:00-12:00", "12:00-16:00", "16:00-20:00"].map((x) => ({ valor: x, texto: x.replace("-", " a ") })) },
                ]}
              />
              <DialogoServidor
                titulo="Cerrar la entrega" detalle={`Con el acta firmada por ${c.ganador} y una foto.`} abierto={accion === "entregar" && a.entregar} hrefCerrar={volver} accion={entregarRespaldo} ocultos={{ id: c.codigo }} textoBoton="Cerrar la entrega"
                campos={[
                  { nombre: "acta", tipo: "archivo", etiqueta: "Acta firmada", acepta: "application/pdf", ayuda: "PDF, hasta 10 MB." },
                  ...(c.declaracionRecibida ? [] : [{ nombre: "declaracion", tipo: "archivo" as const, etiqueta: "Declaración juramentada", acepta: "application/pdf", ayuda: "Quien ganó no la firmó en la app. Sube la de papel, en PDF." }]),
                  { nombre: "foto", tipo: "archivo", etiqueta: "Foto de la entrega", acepta: "image/jpeg,image/png" },
                  { nombre: "serial", tipo: "texto", etiqueta: "Serial", opcional: true },
                  { nombre: "lugar", tipo: "texto", etiqueta: "Dónde se entregó", opcional: true },
                ]}
              />
              <DialogoServidor titulo="¿El rifador ya entregó el premio?" detalle="Se cancela la compra y se cierra el caso." abierto={accion === "entrego" && a.rifadorEntrego} hrefCerrar={volver} accion={rifadorEntrego} ocultos={{ id: c.codigo }} textoBoton="Cerrar el caso" />
              <DialogoServidor titulo="Registrar un pago del rifador" detalle={`Debe ${pesos(c.cobro.debe)}.`} abierto={accion === "cobrar" && a.cobrar} hrefCerrar={volver} accion={cobrarRespaldo} ocultos={{ id: c.codigo }} textoBoton="Guardar" campos={[{ nombre: "valor", tipo: "numero", etiqueta: "Valor", unidad: "pesos" }, { nombre: "referencia", tipo: "texto", etiqueta: "Referencia" }]} />
            </>
          )}
          <DialogoServidor titulo="Pedir un tope mayor" detalle={`Hoy cubre hasta ${pesos(d.tope.aprobado ?? d.tope.general)}. Lo aprueban dos personas y sale del fondo.`} abierto={accion === "tope" && d.acciones.pedirTope} hrefCerrar={volver} accion={pedirTope} ocultos={{ id: d.codigo }} textoBoton="Pedir aprobación" campos={[{ nombre: "valor", tipo: "numero", etiqueta: "Nuevo tope", valor: String(d.cubreHasta), unidad: "pesos" }]} motivo={{ opciones: motivos }} />
          <DialogoServidor titulo="¿No publicar esta rifa?" detalle="Le decimos al rifador que puede traer la póliza de una aseguradora." abierto={accion === "tope-no" && d.acciones.pedirTope} hrefCerrar={volver} accion={rechazarTope} ocultos={{ id: d.codigo }} textoBoton="No publicar" tono="rechazar" campos={[{ nombre: "texto", tipo: "area", etiqueta: "Por qué", minimo: 10 }]} />
          <DialogoServidor titulo="¿Aceptar la póliza?" detalle={d.poliza ? `${d.poliza.aseguradora} · ${d.poliza.numero} · ${pesos(d.poliza.valor)}` : ""} abierto={accion === "poliza-si" && d.acciones.revisarPoliza} hrefCerrar={volver} accion={aceptarPoliza} ocultos={{ id: d.codigo }} textoBoton="Aceptar la póliza" tono="aprobar" />
          <DialogoServidor titulo="¿Rechazar la póliza?" detalle="El rifador puede subir otra." abierto={accion === "poliza-no" && d.acciones.revisarPoliza} hrefCerrar={volver} accion={rechazarPoliza} ocultos={{ id: d.codigo }} textoBoton="Rechazar la póliza" tono="rechazar" campos={[{ nombre: "texto", tipo: "area", etiqueta: "Por qué", minimo: 10 }]} />
          <DialogoServidor titulo="¿Anular este respaldo?" detalle="La rifa deja de venderse y se devuelve la plata a quienes compraron. Lo aprueban dos personas." abierto={accion === "anular" && d.acciones.anular} hrefCerrar={volver} accion={anularRespaldo} ocultos={{ id: d.codigo }} textoBoton="Pedir aprobación" tono="rechazar" motivo={{ opciones: motivos }} />
        </div>
      )}
    </Pagina>
  );
}
