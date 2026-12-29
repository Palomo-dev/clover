/**
 * Revisión automática: qué resolvió el sistema y qué pasó a una persona, las reglas y el interruptor de cada
 * área, los casos y la muestra al azar. Estados: ?pestana=resumen|identidad|papeles|videos|rifas|casos|muestra ·
 * ?id=RV-… · ?accion=cambiar|apagar|encender|reintentar|error|pedido-si|pedido-no.
 */
import { Detalle } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { AREAS_REVISION, MOTIVOS_APAGAR_REVISION, MOTIVOS_ENCENDER_REVISION, type AreaRevision, type ColorRevision } from "@/datos/tipos/automatica";
import { apagarRevision, pedirCambioMinimo, pedirEncenderRevision, reintentarRevision, responderMuestra } from "@/acciones/servidor";
import { param, urlCon, type Parametros } from "@/locales/cola";
import { ColaSinFilas, DetalleVacio } from "@/locales/estados";
import { cuando, numero } from "@/locales/formato";
import { BarraDecision, BotonEnlace, Cola, Fila, Herramientas, Pagina, PanelFiltros, Pestanas, type Filtro } from "@/locales/marco";
import { Etiq } from "@/locales/operacion/piezas";
import { AreaCompleta, hrefObjeto, NOMBRE_AREA, Panorama, PasaronAUnaPersona, PedidosPendientes, PorArea, ReglasFijas, SeccionesCaso, valorMinimo } from "@/locales/servidor/automatica";
import { DialogosPedido } from "@/locales/servidor/DialogosPedido";
import { DialogoServidor } from "@/locales/servidor/DialogoServidor";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { ProbarMinimo } from "@/locales/servidor/ProbarMinimo";
import { EtiquetaColor } from "@/locales/servidor/Semaforo";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Revisión automática" };

const RUTA = "/automatica";
const FILTROS: Filtro[] = [
  { nombre: "area", etiqueta: "Área", opciones: [{ valor: "", texto: "Todas" }, ...AREAS_REVISION.map((a) => ({ valor: a, texto: NOMBRE_AREA[a] }))] },
  { nombre: "color", etiqueta: "Semáforo", opciones: [{ valor: "", texto: "Todos" }, { valor: "verde", texto: "Todo claro" }, { valor: "amarillo", texto: "Hay una duda" }, { valor: "rojo", texto: "Se frenó" }] },
];

export default async function Automatica({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("RV", "revision.ver");
  const repo = obtenerRepositorio();
  const tiene = (x: (typeof sesion.permisos)[number]) => sesion.permisos.includes(x);
  const pestana = param(p, "pestana") ?? "resumen";
  const accion = param(p, "accion");
  const SIN = { accion: undefined, clave: undefined, pedido: undefined };
  const volver = urlCon(RUTA, p, SIN);
  const con = (a: string, extra: Record<string, string> = {}) => urlCon(RUTA, p, { ...SIN, accion: a, ...extra });
  const resumen = await repo.resumenRevision(token);
  if (!resumen.ok) return <NoDisponible titulo="Revisión automática" mensaje={resumen.mensaje} />;
  const r = resumen.valor;
  const area = AREAS_REVISION.find((a) => a === pestana);
  const dePedidos = await repo.pedidosAprobacion(token);
  const pedidos = (dePedidos.ok ? dePedidos.valor : []).filter((x) => x.accion.startsWith("revision.") || (x.objeto ?? "").startsWith("rev_"));
  const elPedido = pedidos.find((x) => x.codigo === param(p, "pedido"));

  const apagadas = r.areas.filter((a) => a.modo === "apagada");
  const caidas = r.areas.filter((a) => a.estado === "sin_respuesta");
  const encendidas = r.areas.filter((a) => a.estado === "encendida").length;
  const marca =
    caidas.length > 0 ? <Etiq texto="Sin respuesta" tono="activa" icono="sin-red" />
    : apagadas.length > 0 ? <Etiq texto={`${apagadas.map((a) => a.nombre).join(" y ")}: ${apagadas.length === 1 ? "apagada" : "apagadas"}`} tono="alerta" />
    : <Etiq texto="Funcionando" tono="exito" icono="check" />;
  const marco = {
    titulo: "Revisión automática",
    marcas: marca,
    descripcion: `${encendidas} de ${r.areas.length} áreas aprueban solas · nada se rechaza sin una persona`,
    pestanas: (
      <Pestanas
        etiqueta="Partes de la revisión automática"
        ruta={RUTA}
        parametros={p}
        actual={pestana}
        soltar={["q", "area", "color", "clave", "pedido"]}
        pestanas={[
          { codigo: "resumen", texto: "Resumen" },
          ...AREAS_REVISION.map((a) => ({ codigo: a, texto: NOMBRE_AREA[a] })),
          { codigo: "casos", texto: "Casos" },
          { codigo: "muestra", texto: "Muestra al azar", conteo: r.muestraPendiente },
        ]}
      />
    ),
  };
  const dialogosPedido = <DialogosPedido pedido={elPedido} accion={accion} volver={volver} motivos={accion === "pedido-no" ? await listaDe(repo, token, "sop_rechazo_configuracion") : []} />;

  // ── Casos y muestra: cola a la izquierda, un caso a la derecha ──
  if (pestana === "casos" || pestana === "muestra") {
    const esMuestra = pestana === "muestra";
    const pagina = Number(param(p, "pagina") ?? 1);
    const q = param(p, "q");
    const f = {
      pagina,
      porPagina: 8,
      ...(q ? { busqueda: q } : {}),
      ...(param(p, "area") ? { area: param(p, "area") as AreaRevision } : {}),
      ...(param(p, "color") ? { color: param(p, "color") as ColorRevision } : {}),
    };
    const cola = esMuestra ? await repo.muestraRevision(token, f) : await repo.casosRevision(token, f);
    if (!cola.ok) return <NoDisponible titulo="Revisión automática" mensaje={cola.mensaje} />;
    const { elementos, total } = cola.valor;
    const id = param(p, "id") ?? elementos[0]?.codigo;
    const caso = id ? await repo.casoRevision(token, id) : null;
    const c = caso?.ok ? caso.valor : null;
    const porMirar = esMuestra && c?.muestra?.estado === "pendiente" && tiene("revision.muestrear");
    return (
      <Pagina
        {...marco}
        cola={
          <Cola
            etiqueta={esMuestra ? "Muestra al azar" : "Casos revisados"}
            ruta={RUTA}
            parametros={p}
            rotulos={esMuestra ? ["Lo aprobó el sistema", "Cuándo"] : ["Qué revisó", "Cuándo"]}
            total={total}
            pagina={pagina}
            porPagina={8}
            {...(esMuestra ? {} : { herramientas: <Herramientas ruta={RUTA} parametros={p} buscar="Código RF-, VD- o US-" filtros={FILTROS} /> })}
            vacia={
              <ColaSinFilas
                ruta={RUTA}
                parametros={p}
                filtros={esMuestra ? [] : FILTROS}
                ninguno="Ningún caso"
                titulo={esMuestra ? "Ya miraste toda la muestra" : "Todavía no hay casos"}
                texto={esMuestra ? "Mañana elegimos otra al azar." : "Aparecen apenas llegue algo por revisar."}
              />
            }
          >
            {elementos.map((x) => (
              <Fila
                key={x.codigo}
                href={urlCon(RUTA, p, { id: x.codigo, accion: undefined, filtros: undefined })}
                elegida={x.codigo === id}
                titulo={x.nombre}
                detalle={`${x.objeto} · ${NOMBRE_AREA[x.area]}`}
                dato={cuando("creada" in x ? x.creada : x.elegida, sesion.ahora)}
                {...("creada" in x ? { datoDetalle: x.colorTexto ?? "Sin revisar" } : { datoDetalle: x.origen === "reportes" ? "Por reportes" : "Al azar" })}
              />
            ))}
          </Cola>
        }
      >
        {!esMuestra && param(p, "filtros") === "1" ? (
          <PanelFiltros ruta={RUTA} parametros={p} filtros={FILTROS} resultado={`${numero(total)} ${total === 1 ? "caso" : "casos"} con estos filtros`} />
        ) : !c ? (
          <DetalleVacio
            titulo={caso && !caso.ok ? "No pudimos abrir este caso" : esMuestra ? "Nada por mirar" : "Aquí ves cada caso"}
            texto={caso && !caso.ok ? caso.mensaje : esMuestra ? "Cuando el sistema apruebe algo, una parte llega aquí al azar." : "Condición por condición, y qué decidió una persona."}
          />
        ) : (
          <>
            <Detalle
              estado={
                <>
                  <EtiquetaColor color={c.color} {...(c.colorTexto ? { texto: c.colorTexto } : {})} />
                  <Etiq texto={c.accionTexto} tono="base" />
                  {c.muestra && <Etiq texto="Muestra al azar" tono="neutra" />}
                </>
              }
              titulo={c.nombre}
              referencia={`${c.codigo} · ${c.objeto} · ${c.areaNombre}`}
              vence={{ etiqueta: "Llegó", valor: cuando(c.creada, sesion.ahora) }}
              acciones={
                porMirar ? (
                  <BarraDecision responsable="¿Tú también lo habrías aprobado?">
                    <BotonEnlace href={hrefObjeto(c.objeto)}>Abrir {c.objeto}</BotonEnlace>
                    <BotonEnlace tono="rechazar" href={con("error")}>
                      No, se equivocó
                    </BotonEnlace>
                    <BotonEnlace tono="aprobar" href={con("bien")}>
                      Sí, está bien
                    </BotonEnlace>
                  </BarraDecision>
                ) : (
                  <BarraDecision responsable={c.decisionPersona ? "Ya lo decidió una persona." : "Lo decide una persona en su cola."}>
                    <BotonEnlace tono="negro" href={hrefObjeto(c.objeto)}>
                      Abrir {c.objeto}
                    </BotonEnlace>
                  </BarraDecision>
                )
              }
            >
              <SeccionesCaso c={c} />
            </Detalle>
            {porMirar && (
              <>
                <DialogoServidor
                  titulo="¿Está bien aprobado?"
                  detalle="Cuenta como un acierto del sistema."
                  abierto={accion === "bien"}
                  hrefCerrar={volver}
                  accion={responderMuestra}
                  ocultos={{ id: c.codigo, respuesta: "bien" }}
                  textoBoton="Sí, está bien"
                  tono="aprobar"
                />
                <DialogoServidor
                  titulo="¿En qué se equivocó?"
                  detalle="Cuenta como error del sistema. Con varios errores en un día, el área se apaga sola."
                  abierto={accion === "error"}
                  hrefCerrar={volver}
                  accion={responderMuestra}
                  ocultos={{ id: c.codigo, respuesta: "error" }}
                  textoBoton="Guardar"
                  tono="rechazar"
                  campos={[
                    { nombre: "condicion", tipo: "lista", etiqueta: "Condición", opciones: c.condiciones.map((x) => ({ valor: x.clave, texto: x.titulo })) },
                    { nombre: "explicacion", tipo: "area", etiqueta: "Explícalo", ayuda: "Lo usamos para corregir la regla.", minimo: 20 },
                  ]}
                />
              </>
            )}
          </>
        )}
      </Pagina>
    );
  }

  // ── Un área: sus reglas y su interruptor ──
  if (area) {
    const x = await repo.areaRevision(token, area);
    if (!x.ok) return <NoDisponible titulo="Revisión automática" mensaje={x.mensaje} />;
    const d = x.valor;
    const minimo = d.minimos.find((m) => m.clave === param(p, "clave"));
    const deEsta = pedidos.filter((y) => y.codigo === d.pedidoEncender || y.objeto === area || (y.objeto ?? "").startsWith(`rev_${area}`));
    return (
      <Pagina {...marco}>
        <AreaCompleta d={d} pedidos={deEsta} puede={{ apagar: tiene("revision.apagar"), encender: tiene("revision.encender"), cambiar: tiene("configuracion.proponer") }} con={con} />
        <DialogoServidor
          titulo={`¿Apagar ${d.nombre}?`}
          detalle="Desde ya, todo lo nuevo lo ve una persona. Lo que ya se aprobó sigue igual."
          abierto={accion === "apagar" && d.modo !== "apagada"}
          hrefCerrar={volver}
          accion={apagarRevision}
          ocultos={{ area }}
          textoBoton="Apagar ahora"
          tono="rechazar"
          motivo={{ opciones: MOTIVOS_APAGAR_REVISION, minimo: 20 }}
        />
        <DialogoServidor
          titulo={d.modo === "observacion" ? `¿Dejar que ${d.nombre} apruebe?` : `¿Volver a encender ${d.nombre}?`}
          detalle="Cambia cuando otra persona lo apruebe. Lo que ya está en la cola lo termina una persona."
          abierto={accion === "encender" && d.modo !== "encendida"}
          hrefCerrar={volver}
          accion={pedirEncenderRevision}
          ocultos={{ area }}
          textoBoton="Pedir aprobación"
          campos={[
            {
              nombre: "modo", tipo: "opciones", etiqueta: "Cómo queda", valor: "encendida",
              opciones: [{ valor: "encendida", texto: "Encendida: aprueba lo que cumple todo" }, ...(d.modo === "apagada" ? [{ valor: "observacion", texto: "En observación: solo anota lo que habría hecho" }] : [])],
            },
            { nombre: "revisado", tipo: "casilla", etiqueta: "Revisé lo que falló y las reglas de esta área." },
          ]}
          motivo={{ opciones: MOTIVOS_ENCENDER_REVISION, minimo: 20, etiquetaDetalle: "Qué cambió" }}
        />
        <DialogoServidor
          titulo="¿Intentar ahora?"
          detalle="Volvemos a mandar al análisis lo que está esperando."
          abierto={accion === "reintentar"}
          hrefCerrar={volver}
          accion={reintentarRevision}
          ocultos={{ area }}
          textoBoton="Intentar ahora"
        />
        {minimo && !Array.isArray(minimo.valor) && (
          <DialogoServidor
            key={minimo.clave}
            titulo="Cambiar una condición"
            detalle={`${minimo.descripcion} Hoy: ${valorMinimo(minimo)}. Sigue igual hasta que otra persona lo apruebe.`}
            abierto={accion === "cambiar"}
            hrefCerrar={volver}
            accion={pedirCambioMinimo}
            ocultos={{ area, clave: minimo.clave, unidad: minimo.unidad }}
            textoBoton="Pedir aprobación"
            campos={[
              typeof minimo.valor === "boolean"
                ? { nombre: "valor", tipo: "opciones", etiqueta: "Nuevo valor", valor: minimo.valor ? "no" : "si", opciones: [{ valor: "si", texto: "Sí" }, { valor: "no", texto: "No" }] }
                : { nombre: "valor", tipo: "numero", etiqueta: "Nuevo mínimo", ...(minimo.unidad === "pb" ? { unidad: "%" } : {}) },
            ]}
            motivo={{ opciones: accion === "cambiar" ? await listaDe(repo, token, "configuracion") : [] }}
          >
            {minimo.simulable && <ProbarMinimo area={area} clave={minimo.clave} />}
          </DialogoServidor>
        )}
        {dialogosPedido}
      </Pagina>
    );
  }

  return (
    <Pagina {...marco}>
      <div className="pn-hoja-servidor">
        <Panorama r={r} />
        <PedidosPendientes pedidos={pedidos} con={con} />
        <PorArea areas={r.areas} href={(a) => urlCon(RUTA, {}, { pestana: a })} />
        <PasaronAUnaPersona filas={r.pasaronAUnaPersona} hrefTodas={urlCon(RUTA, {}, { pestana: "casos" })} href={(id) => urlCon(RUTA, {}, { pestana: "casos", id })} />
        <ReglasFijas />
      </div>
      {dialogosPedido}
    </Pagina>
  );
}
