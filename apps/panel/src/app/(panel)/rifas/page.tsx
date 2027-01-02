import { Datos, Detalle, SeccionDetalle } from "@clover/ui-web";
import { fuenteDeDatos, obtenerRepositorio } from "@/datos";
import { LOTERIAS, type ClavePersona, type Loteria, type Riesgo } from "@/datos/tipos/comun";
import type { CodigoRegla, DetalleRevision, FilaRevision, NivelRifa, PestanaRifas } from "@/datos/tipos/operacion";
import { MODO_POR_LOTERIA, MOTIVOS_REABRIR_RIFA, MOTIVOS_RECHAZO_REAPERTURA, MOTIVOS_RECHAZO_RIFA, motivosDevolverRifa } from "@/datos/tipos/operacion";
import { frenada } from "@/datos/tipos/automatica";
import { aprobarPedido, aprobarPremio, aprobarRifaCon, devolverPremio, pedirAceptarPapel, rechazarPedido } from "@/acciones/servidor";
import { aprobarReapertura, aprobarRifa, devolverRifa, pedirReapertura, rechazarReapertura, rechazarRifa } from "@/acciones/operacion";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { Historial, Razon, Sugerencia } from "@/locales/bloques";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, fechaHora, NOMBRE_LOTERIA, NOMBRE_MODO, numero, pesos } from "@/locales/formato";
import { Icono } from "@/locales/Icono";
import {
  BarraDecision, BotonConCandado, BotonEnlace, Cola, EnlaceTexto, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, Responsable, VencenHoy, type Filtro,
} from "@/locales/marco";
import { MiniPremio } from "@/locales/MiniPremio";
import { exigirPantalla } from "@/locales/sesion";
import { PERMISOS_POR_ROL } from "@/reglas/permisos";
import { DialogoAccion } from "@/locales/operacion/DialogoAccion";
import { DialogoPasar } from "@/locales/operacion/DialogoPasar";
import { paraPasar } from "@/locales/servidor/lista";
import { DialogoArchivo, EtiquetaNivel, Linea } from "@/locales/operacion/documentos";
import { hrefGuardado } from "@/locales/servidor/enlaces";
import { ESTADO_RIFA, Etiq, EtiquetaRiesgo, NOMBRE_PERSONA } from "@/locales/operacion/piezas";
import { DialogoDevolver } from "@/locales/operacion/revision";
import {
  CifraPremio, DetalleRechazada, LoQueEnvio, LoQueEnvioPlegado, nivelDe, NOMBRE_PAGO, nombresRegla, pasosAprobada, pisoDe, queFalta, Reglas, SeccionDevolucion,
  textoMotivo,
} from "@/locales/operacion/rifas";

import { DialogoAprobarConPruebas } from "@/locales/servidor/DialogoAprobarConPruebas";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { CondicionesRifa, DocumentosServidor, FotosDelPremio, PedidosDePapel, PremiosServidor, SemaforoRifa, VideoDelPremio } from "@/locales/servidor/rifas";

export const metadata = { title: "Revisión de rifas" };

const RUTA = "/rifas";
const ROTULOS: Record<PestanaRifas, readonly [string, string]> = {
  borradores: ["Rifa y rifador", "La empezó"],
  en_venta: ["Rifa y rifador", "Aprobada"],
  por_revisar: ["Rifa y rifador", "Vence"],
  devueltas: ["Rifa y rifador", "Qué falta"],
  aprobadas: ["Rifa y rifador", "Aprobada"],
  rechazadas: ["Rifa y motivo", "Rechazada"],
};
const ESTADO: Record<DetalleRevision["estado"], { texto: string; tono: "activa" | "neutra" | "exito" | "alerta"; icono?: "check" | "cerrar" }> = {
  borrador: { texto: "Sin enviar", tono: "neutra" },
  por_revisar: { texto: "En revisión", tono: "activa" },
  devuelta: { texto: "Devuelta", tono: "neutra" },
  aprobada: { texto: "Aprobada", tono: "exito", icono: "check" },
  rechazada: { texto: "Rechazada", tono: "alerta", icono: "cerrar" },
};

const reabriendo = (f: Pick<FilaRevision, "reapertura">) => !!f.reapertura && !f.reapertura.segunda && !f.reapertura.rechazo;

/** Una rifa aprobada sigue su camino: aquí se dice en cuál paso va. */
function despuesDeAprobada(f: FilaRevision): string {
  if (f.estadoRifa && !["aprobada", "radicada"].includes(f.estadoRifa)) return ESTADO_RIFA[f.estadoRifa].texto;
  return f.nivel === "verificada" ? "Lista para publicar" : "En Autorizaciones";
}

/** Lo que dice cada fila a la derecha: cuándo, y qué pasa. */
function datoDeFila(f: FilaRevision): { cuando: string; detalle: string } {
  if (f.estado === "borrador") return { cuando: f.recibido, detalle: "Sin enviar" };
  if (f.estado === "devuelta") return { cuando: f.devolucion?.cuando ?? f.recibido, detalle: queFalta(f.devolucion?.motivos) };
  if (f.estado === "aprobada") return { cuando: f.aprobacion?.cuando ?? f.recibido, detalle: despuesDeAprobada(f) };
  if (f.estado === "rechazada") return { cuando: f.rechazo?.cuando ?? f.recibido, detalle: reabriendo(f) ? "Reapertura 1 de 2" : "Rechazada" };
  return { cuando: f.vence, detalle: f.nivel === "verificada" ? "Verificada" : `Riesgo ${f.riesgo}` };
}

function venceDe(d: DetalleRevision, ahora: string): { etiqueta: string; valor: string } {
  if (d.estado === "por_revisar") return { etiqueta: "Vence", valor: cuando(d.vence, ahora) };
  if (d.estado === "borrador") return { etiqueta: "La empezó", valor: cuando(d.recibido, ahora) };
  return { etiqueta: ESTADO[d.estado].texto, valor: cuando(datoDeFila(d).cuando, ahora) };
}

/**
 * A4 · Revisión de rifas. Estados: ?id= · ?filtros=1 · ?pestana=devueltas · aprobadas · rechazadas ·
 * ?accion=devolver · rechazar · aprobar · reabrir · segunda · rechazar-reapertura · pasar · documento (con ?doc=).
 */
export default async function Rifas({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("A4", "rifas.ver");
  const repo = obtenerRepositorio();
  const parametros = await repo.parametros();
  const pestana = (param(p, "pestana") ?? "por_revisar") as PestanaRifas;
  const cola = await repo.colaRevision(token, {
    pestana,
    ...(param(p, "q") ? { busqueda: param(p, "q") } : {}),
    ...(param(p, "nivel") ? { nivel: param(p, "nivel") as NivelRifa } : {}),
    ...(param(p, "riesgo") ? { riesgo: param(p, "riesgo") as Riesgo } : {}),
    ...(param(p, "loteria") ? { loteria: param(p, "loteria") as Loteria } : {}),
    ...(param(p, "regla") ? { regla: param(p, "regla") as CodigoRegla } : {}),
    ...(param(p, "responsable") ? { responsable: param(p, "responsable") as ClavePersona } : {}),
    pagina: Number(param(p, "pagina") ?? 1),
  });
  const id = param(p, "id") ?? cola.elementos[0]?.id;
  const d = id ? await repo.detalleRevision(token, id as `RF-${string}`) : null;
  const accion = param(p, "accion");
  const pasar = await paraPasar(repo, token, "rifa", accion);
  const SIN = { accion: undefined, doc: undefined, premio: undefined, regla: undefined, pedido: undefined };
  const base: Parametros = d ? { ...p, id: d.id } : p;
  const volver = urlCon(RUTA, base, SIN);
  const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, base, { ...SIN, accion: a, ...extra });
  /** La factura y la póliza guardadas se abren de verdad; un pago, con sus datos. */
  const hrefDocumento = (clave: string, ref?: string) => hrefGuardado(ref) ?? urlCon(RUTA, p, { accion: "documento", doc: clave });
  const ahora = sesion.ahora;
  const r = cola.resumen;
  const equipo = await repo.equipo();
  const decisores = equipo.filter((x) => PERMISOS_POR_ROL[x.rol].includes("rifas.decidir")).map((x) => x.clave);
  const ofrece = (a: string) => d?.acciones.find((x) => x.accion === a);
  const aprobar = ofrece("aprobar");
  const devolver = ofrece("devolver");
  const rechazar = ofrece("rechazar");
  const pedirRe = ofrece("pedir_reapertura");
  const segunda = ofrece("aprobar_reapertura");
  const rechazarRe = ofrece("rechazar_reapertura");
  const conApi = fuenteDeDatos() === "api";
  const nivel = d ? nivelDe(d) : "autorizada";
  // Con la API, el modo guardado en la rifa; por lotería solo se reparte en los datos de ejemplo.
  const modo = !d ? undefined : conApi ? d.modo : sesion.entorno === "ensayo" ? "simulado" : MODO_POR_LOTERIA[d.loteria];
  const tramite = d?.estado === "aprobada" && nivel === "autorizada" ? await repo.detalleTramite(token, d.id) : null;

  // Lo que solo trae el servidor: premios de un combo, comprobaciones, semáforo y documentos.
  const s = d?.servidor;
  const documentos = s && d ? await repo.documentosRifa(token, d.id) : null;
  const elPremio = s?.premios.find((x) => x.id === param(p, "premio"));
  const laRegla = elPremio?.reglas.find((x) => x.clave === param(p, "regla") && x.aceptable);
  const elPedido = s?.pedidos.find((x) => x.codigo === param(p, "pedido"));
  const deLista = async (lista: string) => {
    const m = await repo.motivos(token, lista);
    return m.ok ? m.valor : [];
  };
  const motivosPapel = accion === "papel" ? await deLista("aceptar_papel_premio") : [];
  const motivosNoPapel = accion === "pedido-no" ? await deLista("rechazo_papel_premio") : [];
  const nombres = nombresRegla(parametros);
  const filtros: Filtro[] = [
    { nombre: "nivel", etiqueta: "Nivel", opciones: [{ valor: "", texto: "Todos" }, { valor: "autorizada", texto: "5 garantías" }, { valor: "verificada", texto: "Verificada por Clover" }] },
    { nombre: "riesgo", etiqueta: "Riesgo", opciones: [{ valor: "", texto: "Todos" }, { valor: "alto", texto: "Riesgo alto" }, { valor: "medio", texto: "Riesgo medio" }, { valor: "bajo", texto: "Riesgo bajo" }] },
    {
      nombre: "regla",
      etiqueta: "Regla que no cumple",
      opciones: [
        { valor: "", texto: "Cualquiera" },
        ...Object.entries({ ...nombres, premio_minimo: "Premio por debajo del mínimo" })
          .filter(([k]) => k !== "tamano")
          .map(([k, v]) => ({ valor: k, texto: v })),
      ],
    },
    {
      nombre: "loteria",
      etiqueta: "Lotería",
      opciones: [{ valor: "", texto: "Todas" }, ...LOTERIAS.map((l) => ({ valor: l, texto: NOMBRE_LOTERIA[l].replace(/^Lotería del? /, "") }))],
    },
    { nombre: "responsable", etiqueta: "Responsable", opciones: [{ valor: "", texto: "Cualquiera" }, ...decisores.map((c) => ({ valor: c, texto: NOMBRE_PERSONA[c] }))] },
  ];

  const lista = (
    <Cola
      etiqueta="Cola de rifas"
      ruta={RUTA}
      parametros={p}
      rotulos={ROTULOS[pestana]}
      total={cola.total}
      pagina={cola.pagina}
      porPagina={cola.porPagina}
      herramientas={<Herramientas ruta={RUTA} parametros={p} buscar="Rifa, Id o rifador" etiquetaBuscar="Buscar por rifa, Id o rifador" filtros={filtros} />}
      vacia={
        <ColaSinFilas
          ruta={RUTA}
          parametros={p}
          filtros={filtros}
          ninguno="Ninguna rifa"
          titulo={pestana === "por_revisar" ? "Quedaste al día" : "No hay rifas en esta pestaña."}
        />
      }
    >
      {cola.elementos.map((f) => {
        const dato = datoDeFila(f);
        return (
          <Fila
            key={f.id}
            href={urlCon(RUTA, p, { id: f.id, accion: undefined, doc: undefined, filtros: undefined })}
            elegida={f.id === id}
            titulo={f.nombre}
            detalle={`${f.id} · ${f.estado === "rechazada" && f.rechazo ? textoMotivo(MOTIVOS_RECHAZO_RIFA, f.rechazo.motivo.codigo) : f.rifador}`}
            dato={cuando(dato.cuando, ahora)}
            datoDetalle={dato.detalle}
          />
        );
      })}
    </Cola>
  );

  const barra = !d ? null : aprobar || devolver || rechazar ? (
    <BarraDecision
      responsable={<Responsable {...(d.responsable ? { nombre: NOMBRE_PERSONA[d.responsable] } : {})} />}
      hrefPasar={con("pasar")}
      notas={
        (aprobar?.bloqueo ?? devolver?.bloqueo ?? rechazar?.bloqueo) && <Razon id="r-bloqueo-razon">{(aprobar?.bloqueo ?? devolver?.bloqueo ?? rechazar?.bloqueo)?.texto}</Razon>
      }
    >
      {rechazar?.bloqueo ? (
        <BotonConCandado id="r-bloqueo">Rechazar</BotonConCandado>
      ) : (
        <BotonEnlace tono="rechazar" href={con("rechazar")}>
          Rechazar
        </BotonEnlace>
      )}
      {devolver?.bloqueo ? (
        <BotonConCandado id="r-bloqueo">Devolver</BotonConCandado>
      ) : (
        <BotonEnlace tono={aprobar?.bloqueo ? "negro" : "blanco"} href={con("devolver")}>
          Devolver
        </BotonEnlace>
      )}
      {aprobar?.bloqueo ? (
        <BotonConCandado id="r-bloqueo">Aprobar</BotonConCandado>
      ) : (
        <BotonEnlace tono="aprobar" href={con("aprobar")}>
          Aprobar
        </BotonEnlace>
      )}
    </BarraDecision>
  ) : segunda || rechazarRe ? (
    <BarraDecision
      responsable={!segunda?.bloqueo && "Puedes dar la segunda aprobación: no la rechazaste ni diste la primera."}
      notas={segunda?.bloqueo && <Razon id="r-segunda-razon">{segunda.bloqueo.texto}</Razon>}
    >
      {rechazarRe?.bloqueo ? (
        <BotonConCandado id="r-segunda">Rechazar</BotonConCandado>
      ) : (
        <BotonEnlace tono="rechazar" href={con("rechazar-reapertura")}>
          Rechazar
        </BotonEnlace>
      )}
      {segunda?.bloqueo ? (
        <BotonConCandado id="r-segunda">Dar la segunda aprobación</BotonConCandado>
      ) : (
        <BotonEnlace tono="aprobar" href={con("segunda")}>
          Dar la segunda aprobación
        </BotonEnlace>
      )}
    </BarraDecision>
  ) : pedirRe ? (
    <BarraDecision
      responsable="Reabrir pide doble aprobación: tu pedido es la 1 de 2."
      notas={pedirRe.bloqueo && <Razon id="r-reabrir-razon">{pedirRe.bloqueo.texto}</Razon>}
    >
      {pedirRe.bloqueo ? <BotonConCandado id="r-reabrir">Reabrir la rifa</BotonConCandado> : <BotonEnlace href={con("reabrir")}>Reabrir la rifa</BotonEnlace>}
    </BarraDecision>
  ) : d.estado === "borrador" ? (
    <BarraDecision responsable="Cuando la envíe, llega a «Por revisar»." />
  ) : d.estado === "devuelta" ? (
    <BarraDecision responsable="Esperando al rifador" />
  ) : d.estado === "aprobada" ? (
    <BarraDecision responsable="Quien aprobó esta rifa no puede capturar ni confirmar su sorteo." />
  ) : null;

  // Con el servidor, una rifa Verificada por Clover se aprueba comprobación por comprobación; una frenada, explicando.
  // Los premios con sus fotos, el video y las condiciones se ven igual antes y después de decidir.
  const delServidor = (puede: boolean) =>
    s ? { premios: <PremiosServidor moneda={d.rifa.moneda} s={s} con={con} puede={puede} />, video: <VideoDelPremio s={s} />, condiciones: <CondicionesRifa s={s} moneda={d.rifa.moneda} /> } : {};
  const conPruebas = !!s && (s.comprobaciones.length > 0 || frenada(s.revision));
  const doc = accion === "documento" ? param(p, "doc") : undefined;
  const pago = d?.pagos.find((x) => x.movimiento === doc);
  const archivo = doc === "factura" ? d?.propiedad.archivo : doc === "poliza" ? d?.poliza?.archivo : doc === "apelacion" ? d?.apelacion?.archivo : undefined;

  return (
    <Pagina
      titulo="Revisión de rifas"
      marcas={<VencenHoy n={r.vencenHoy} />}
      descripcion={
        r.porRevisar > 0 ? `${r.porRevisar} por revisar · ${r.riesgoAlto} con riesgo alto · plazo de ${r.plazoHoras} horas` : `Nada por revisar · plazo de ${r.plazoHoras} horas`
      }
      pestanas={
        <Pestanas
          etiqueta="Estado de las rifas"
          ruta={RUTA}
          parametros={p}
          actual={pestana}
          soltar={["doc"]}
          pestanas={[
            { codigo: "por_revisar", texto: "Por revisar", conteo: cola.pestanas.por_revisar },
            ...(conApi ? [{ codigo: "en_venta", texto: "En venta", conteo: cola.pestanas.en_venta }] : []),
            { codigo: "devueltas", texto: "Devueltas", conteo: cola.pestanas.devueltas },
            { codigo: "aprobadas", texto: "Aprobadas" },
            { codigo: "rechazadas", texto: "Rechazadas", conteo: cola.pestanas.rechazadas },
            ...(conApi ? [{ codigo: "borradores", texto: "Sin enviar", conteo: cola.pestanas.borradores }] : []),
          ]}
        />
      }
      cola={lista}
    >
      {param(p, "filtros") === "1" ? (
        <PanelFiltros ruta={RUTA} parametros={p} filtros={filtros} resultado={`${cola.total} ${cola.total === 1 ? "rifa" : "rifas"} con estos filtros`} />
      ) : !d ? (
        cola.total === 0 && pestana === "por_revisar" && !param(p, "q") ? (
          <DetalleVacio titulo="Nada por revisar" texto="Te avisamos en la campana cuando llegue una rifa." />
        ) : (
          <DetalleVacio titulo={cola.total === 0 ? "Aquí ves cada rifa" : "Elige una rifa"} texto="Qué cumple, qué falta y lo que puedes decidir." />
        )
      ) : (
        <Detalle
          estado={
            <>
              <Etiq texto={ESTADO[d.estado].texto} tono={ESTADO[d.estado].tono} {...(ESTADO[d.estado].icono ? { icono: ESTADO[d.estado].icono } : {})} />
              {d.estado === "rechazada" && reabriendo(d) ? <Etiq texto="Reapertura 1 de 2" tono="activa" /> : <EtiquetaNivel nivel={nivel} />}
              {(d.estado === "por_revisar" || d.estado === "devuelta") && <EtiquetaRiesgo riesgo={d.riesgo} largo />}
            </>
          }
          inicio={<MiniPremio nombre={d.nombre} rifa={d.id} lado={64} />}
          titulo={d.nombre}
          referencia={[
            d.id,
            d.rifador,
            d.estado === "rechazada" ? d.rechazo && `La rechazó ${NOMBRE_PERSONA[d.rechazo.quien]}` : d.rifadorDetalle.ciudad,
          ]
            .filter(Boolean)
            .join(" · ")}
          vence={venceDe(d, ahora)}
          acciones={barra}
        >
          {d.estado === "rechazada" ? (
            <DetalleRechazada d={d} hrefDocumento={hrefDocumento} />
          ) : d.estado === "borrador" ? (
            <>
              <SeccionDetalle titulo="El rifador la está armando">
                <Datos
                  columnas={2}
                  filas={[
                    { etiqueta: "Valor del premio", valor: d.rifa.premio > 0 ? pesos(d.rifa.premio, d.rifa.moneda) : "Sin poner" },
                    { etiqueta: "Boletos", valor: d.rifa.boletos > 0 ? `${numero(d.rifa.boletos)} de ${pesos(d.rifa.precio, d.rifa.moneda)}` : "Sin poner" },
                    { etiqueta: "Lotería", valor: NOMBRE_LOTERIA[d.rifa.loteria] ?? "Sin elegir" },
                    { etiqueta: "Sorteo", valor: d.rifa.sorteo ? fechaHora(d.rifa.sorteo) : "Sin elegir" },
                  ]}
                />
              </SeccionDetalle>
              {s && <PremiosServidor moneda={d.rifa.moneda} s={s} con={con} puede={false} />}
              {s && <VideoDelPremio s={s} />}
            </>
          ) : d.estado === "aprobada" ? (
            <>
              <SeccionDetalle titulo="Lo que sigue" accion={tramite && <EnlaceTexto href={`/autorizaciones?id=${d.id}`}>Abrir en Autorizaciones</EnlaceTexto>}>
                <Linea etiqueta="Lo que sigue" pasos={pasosAprobada(d, tramite, ahora)} />
              </SeccionDetalle>
              <CifraPremio d={d} parametros={parametros} />
              <Reglas d={d} parametros={parametros} />
              <LoQueEnvioPlegado d={d} parametros={parametros} hrefDocumento={hrefDocumento} {...delServidor(false)} />
            </>
          ) : (
            <>
              <SeccionDevolucion d={d} parametros={parametros} />
              <CifraPremio d={d} parametros={parametros} />
              <Reglas d={d} parametros={parametros} />
              {s && <PedidosDePapel pedidos={s.pedidos} con={con} />}
              {s && <SemaforoRifa s={s} enlace={sesion.permisos.includes("revision.ver")} />}
              {d.sugerencia && (
                <SeccionDetalle>
                  <Sugerencia sugerencia={d.sugerencia} />
                </SeccionDetalle>
              )}
              {d.estado === "devuelta" ? (
                <LoQueEnvioPlegado d={d} parametros={parametros} hrefDocumento={hrefDocumento} {...delServidor(false)} />
              ) : (
                <LoQueEnvio d={d} parametros={parametros} hrefDocumento={hrefDocumento} {...delServidor(!!devolver && !devolver.bloqueo)} />
              )}
            </>
          )}
          {documentos?.ok && d.estado !== "borrador" && <DocumentosServidor rifa={d.id} documentos={documentos.valor} />}
          <Historial eventos={d.historial} hrefBitacora={`/bitacora?rifa=${d.id}`} />
        </Detalle>
      )}

      {d && (
        <>
          {(archivo || pago) && (
            <DialogoArchivo
              abierto
              hrefCerrar={volver}
              archivo={archivo ?? { nombre: pago?.concepto ?? "" }}
              detalle={archivo ? [archivo.peso, `lo envió ${d.rifador}`, archivo.nota].filter(Boolean).join(" · ") : `Lo pagó ${d.rifador}`}
            >
              {pago && (
                <Datos
                  columnas={2}
                  filas={[
                    { etiqueta: "Movimiento", valor: pago.movimiento },
                    { etiqueta: "Valor", valor: pesos(pago.valor, d?.rifa.moneda) },
                    { etiqueta: "Cuándo", valor: fechaHora(pago.cuando) },
                    { etiqueta: "Estado", valor: NOMBRE_PAGO[pago.estado].replace(/^./, (x) => x.toUpperCase()) },
                  ]}
                />
              )}
            </DialogoArchivo>
          )}
          <DialogoDevolver
            key={`devolver-${d.id}`}
            abierto={accion === "devolver" && !!devolver && !devolver.bloqueo}
            hrefCerrar={volver}
            accion={devolverRifa}
            id={d.id}
            rifador={d.rifador}
            texto={`Recibe lo que debe corregir y puede enviarla de nuevo. Mientras tanto no sale a la venta.${
              d.derechosPagados ? ` Los derechos pagados (${pesos(d.derechosPagados, d.rifa.moneda)}) siguen guardados para esta rifa.` : ""
            }`}
            motivos={motivosDevolverRifa(nivel, pisoDe(parametros))}
            delChequeo={d.motivosDelChequeo}
            {...(d.redaccionSugerida ? { redaccion: d.redaccionSugerida } : {})}
          />
          <DialogoAccion
            titulo="¿Rechazar esta rifa?"
            detalle={
              nivel === "verificada"
                ? "Queda Rechazada y no puede volver a enviarse. Reabrirla después pide doble aprobación."
                : "Queda Rechazada y no puede volver a enviarse. Si pagó derechos, se abre una devolución en Finanzas, que pide doble aprobación. Reabrirla después también pide doble aprobación."
            }
            abierto={accion === "rechazar" && !!rechazar && !rechazar.bloqueo}
            hrefCerrar={volver}
            accion={rechazarRifa}
            ocultos={{ id: d.id }}
            textoBoton="Rechazar"
            tono="rechazar"
            motivo={{ opciones: MOTIVOS_RECHAZO_RIFA, etiquetaLista: "Motivo (obligatorio)", etiquetaDetalle: "Explícalo (obligatorio; el rifador lo ve)" }}
          />
          {s && conPruebas && (
            <DialogoAprobarConPruebas
              titulo="¿Aprobar esta rifa?"
              detalle={
                nivel === "verificada"
                  ? `${d.id} ${d.nombre} queda lista: ${d.rifador} la publica cuando quiera. La ficha dice que todavía no tiene autorización ni derechos pagados.`
                  : `${d.id} ${d.nombre} pasa a Aprobada y entra a Autorizaciones para radicarla.`
              }
              abierto={accion === "aprobar" && !!aprobar && !aprobar.bloqueo}
              hrefCerrar={volver}
              accion={aprobarRifaCon}
              ocultos={{ id: d.id }}
              comprobaciones={s.comprobaciones}
              frenada={frenada(s.revision)}
            >
              <FotosDelPremio premios={s.premios} conNombre={s.combo} />
              <p className="pn-pequeno pn-tenue">Desde ahora no podrás capturar ni confirmar su sorteo.</p>
            </DialogoAprobarConPruebas>
          )}
          {s && elPremio && (
            <>
              <DialogoAprobarConPruebas
                titulo={`¿Aprobar ${elPremio.nombre}?`}
                detalle="Los demás premios siguen como están."
                abierto={accion === "premio-aprobar"}
                hrefCerrar={volver}
                accion={aprobarPremio}
                ocultos={{ id: d.id, premio: elPremio.id }}
                comprobaciones={s.comprobaciones.filter((c) => c.premioId === elPremio.id)}
                frenada={frenada(elPremio.revision)}
              >
                <FotosDelPremio premios={[elPremio]} />
              </DialogoAprobarConPruebas>
              <DialogoServidor
                titulo={`¿Devolver ${elPremio.nombre}?`}
                detalle={`${d.rifador} corrige solo este premio. Los demás siguen como están.`}
                abierto={accion === "premio-devolver"}
                hrefCerrar={volver}
                accion={devolverPremio}
                ocultos={{ id: d.id, premio: elPremio.id }}
                textoBoton="Devolver"
                motivo={{ opciones: motivosDevolverRifa(nivel, pisoDe(parametros)), etiquetaDetalle: "Mensaje para el rifador (obligatorio)", ayuda: "Lo recibe por correo y en la app." }}
              />
              {laRegla && (
                <DialogoServidor
                  titulo="¿Aceptar este papel?"
                  detalle={`${laRegla.texto}: ${laRegla.detalle}. Tu pedido es el 1 de 2: lo aprueba otra persona.`}
                  abierto={accion === "papel"}
                  hrefCerrar={volver}
                  accion={pedirAceptarPapel}
                  ocultos={{ id: d.id, premio: elPremio.id, regla: laRegla.clave }}
                  textoBoton="Pedir que se acepte"
                  motivo={{ opciones: motivosPapel }}
                />
              )}
            </>
          )}
          {elPedido && (
            <>
              <DialogoServidor
                titulo="¿Aceptar el papel?"
                detalle={elPedido.titulo}
                abierto={accion === "pedido-si"}
                hrefCerrar={volver}
                accion={aprobarPedido}
                ocultos={{ id: elPedido.codigo }}
                textoBoton="Aceptar"
                tono="aprobar"
              />
              <DialogoServidor
                titulo="¿No aceptar el papel?"
                detalle={elPedido.titulo}
                abierto={accion === "pedido-no"}
                hrefCerrar={volver}
                accion={rechazarPedido}
                ocultos={{ id: elPedido.codigo }}
                textoBoton="No aceptar"
                tono="rechazar"
                motivo={{ opciones: motivosNoPapel }}
              />
            </>
          )}
          <DialogoAccion
            titulo="¿Aprobar esta rifa?"
            detalle={
              nivel === "verificada"
                ? `${d.id} ${d.nombre} queda lista: ${d.rifador} la publica cuando quiera.`
                : `${d.id} ${d.nombre} pasa a Aprobada y entra a Autorizaciones para radicarla.`
            }
            abierto={accion === "aprobar" && !!aprobar && !aprobar.bloqueo && !conPruebas}
            hrefCerrar={volver}
            accion={aprobarRifa}
            ocultos={{ id: d.id, revisiones: nivel === "verificada" ? "2" : "1" }}
            textoBoton="Aprobar"
            tono="aprobar"
          >
            {s && <FotosDelPremio premios={s.premios} conNombre={s.combo} />}
            {nivel === "verificada" ? (
              <>
                <p className="pn-nota">
                  <Icono nombre="info" />
                  <span>
                    Se publica como <b>Verificada por Clover</b>. La ficha dice que todavía no tiene autorización ni derechos pagados, y que Clover respalda la entrega.
                  </span>
                </p>
                <div className="pn-lista-casillas">
                  {["Comprobé quién es el rifador: su perfil está verificado.", "Comprobé el premio: factura, serial y fotos coinciden."].map((x, i) => (
                    <label className="cl-casilla" key={x}>
                      <input type="checkbox" name="revision" value={i} required />
                      <span className="cl-casilla__texto">{x}</span>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <>
                <Datos
                  columnas={2}
                  filas={[
                    { etiqueta: "Juega con", valor: NOMBRE_LOTERIA[d.loteria] },
                    { etiqueta: "Se radica en modo", valor: modo ? NOMBRE_MODO[modo] : "—" },
                  ]}
                />
                {d.chequeo.some((c) => c.tipo === "riesgo" && !c.cumple) && (
                  <p className="pn-nota">
                    <Icono nombre="alerta" />
                    <span>El tamaño de esta rifa está por validar con la autoridad: puede volver con observaciones.</span>
                  </p>
                )}
                <label className="cl-casilla">
                  <input type="checkbox" name="revision" required />
                  <span className="cl-casilla__texto">Revisé las fotos, {s?.video ? "el video, " : ""}la factura y la póliza.</span>
                </label>
              </>
            )}
            {/* La API no recibe todavía una nota al aprobar. */}
            {!conApi && (
              <div className="cl-campo">
                <label className="cl-campo__etiqueta" htmlFor="a4-nota-interna">
                  Nota interna <span className="pn-rotulo-nota">(opcional)</span>
                </label>
                <span className="cl-entrada">
                  <textarea id="a4-nota-interna" name="nota" rows={2} maxLength={500} />
                </span>
              </div>
            )}
            <p className="pn-pequeno pn-tenue">Desde ahora no podrás capturar ni confirmar su sorteo.</p>
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Pedir que se reabra esta rifa?"
            detalle="Tu pedido es la aprobación 1 de 2. La segunda la da otra persona que no haya rechazado la rifa."
            abierto={accion === "reabrir" && !!pedirRe && !pedirRe.bloqueo}
            hrefCerrar={volver}
            accion={pedirReapertura}
            ocultos={{ id: d.id }}
            textoBoton="Pedir la reapertura"
            motivo={{ opciones: MOTIVOS_REABRIR_RIFA }}
          />
          <DialogoAccion
            titulo="¿Dar la segunda aprobación?"
            detalle={`${d.id} vuelve a En revisión con un plazo nuevo de 72 horas y la revisa alguien que no la rechazó.`}
            abierto={accion === "segunda" && !!segunda && !segunda.bloqueo}
            hrefCerrar={volver}
            accion={aprobarReapertura}
            ocultos={{ id: d.id }}
            textoBoton="Aprobar y reabrir"
            tono="aprobar"
          >
            {d.reapertura && <Datos columnas={1} filas={[{ etiqueta: "Motivo de la reapertura", valor: textoMotivo(MOTIVOS_REABRIR_RIFA, d.reapertura.motivo.codigo) }]} />}
            <div className="cl-campo">
              <label className="cl-campo__etiqueta" htmlFor="a4-nota">
                Explícalo <span className="pn-rotulo-nota">(obligatorio)</span>
              </label>
              <span className="cl-entrada">
                <textarea id="a4-nota" name="motivo_detalle" rows={3} required minLength={10} maxLength={500} aria-describedby="a4-nota-ayuda" />
              </span>
              <p className="cl-campo__ayuda" id="a4-nota-ayuda">
                Queda en la bitácora.
              </p>
            </div>
          </DialogoAccion>
          <DialogoAccion
            titulo="¿Rechazar la reapertura?"
            detalle={`La rifa sigue Rechazada. ${d.reapertura ? NOMBRE_PERSONA[d.reapertura.primera.quien] : "Quien la pidió"} recibe tu motivo.`}
            abierto={accion === "rechazar-reapertura" && !!rechazarRe && !rechazarRe.bloqueo}
            hrefCerrar={volver}
            accion={rechazarReapertura}
            ocultos={{ id: d.id }}
            textoBoton="Rechazar la reapertura"
            tono="rechazar"
            motivo={{ opciones: MOTIVOS_RECHAZO_REAPERTURA }}
          />
          <DialogoPasar
            abierto={accion === "pasar"}
            hrefCerrar={volver}
            pantalla="A4"
            id={d.id}
            que="esta rifa"
            personas={pasar?.personas ?? decisores}
            {...(pasar ? { motivos: pasar.motivos } : {})}
            {...(d.responsable ? { actual: d.responsable } : {})}
          />
        </>
      )}
    </Pagina>
  );
}
