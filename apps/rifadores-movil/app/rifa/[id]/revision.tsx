/**
 * R13 · Estado de la revisión («Tu rifa»). Arriba, un bloque dice en qué va; «Cómo va» trae los pasos con ícono, texto
 * y etiqueta para el lector (nada depende solo del color). Con observaciones → «Corregir» (R10 en modo corrección).
 * Aprobada → lo que verán los compradores y la hoja «¿Publicar tu rifa?»; al publicarse, «Tu rifa está al aire».
 *
 * Dos niveles: con número de autorización del operador se muestran las cinco garantías; sin él, «Verificada por Clover»
 * y la frase que dice que todavía no hay autorización. Los pasos del operador (Radicada, Autorizada) salen solo cuando
 * la rifa va por ese camino.
 *
 * Variantes: en-revision, observaciones, corregida, radicada, autorizada, aprobada, hoja-publicar, publicando,
 * error-publicar, publicada, vista-previa, cargando, sin-conexion.
 */
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ModalCapa } from "@clover/ui-movil";
import { ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  aprobados,
  calcularAdelanto,
  conArticulo,
  construirLinea,
  devueltos,
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  lineaCombo,
  loteria as datosLoteria,
  textoCorregir,
  textoLugar,
  textoObservacion,
  unir,
  vistaDe,
  type PasoRevision,
  type PlanPremios,
  type ReglasRifa,
  type Respaldo,
  type Rifa,
  type VistaRevision,
} from "@clover/datos-rifadores";
import { useBajar } from "@/datos/documentos";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import {
  AvisoSinRed,
  Bloque,
  Boton,
  BotonIcono,
  Enlace,
  ErrorCarga,
  Esqueleto,
  Fila,
  FotoPremio,
  Hoja,
  Icono,
  LineaResponsable,
  Lista,
  MiniaturaPremio,
  Pantalla,
  Pasos,
  Seccion,
  SelloGarantias,
  Separador,
  Tarjeta,
  Texto,
  TituloGrande,
  Vidrio,
  dibujoCategoria,
  type NombreIcono,
} from "@/locales";
import { useTextosPendientes } from "@/pantallas/cuenta/legales";
import { claro, color, espacio, esquina, margen, radio } from "@/tema";
import { FilaPago, Nota, sinCortar, useAvisoBreve } from "@/flujos/f5/componentes";
import { MosaicoCombo, PremiosRevisados } from "@/flujos/combo/piezas";
import { soloNumero } from "@/flujos/f5/datos";
import { cierreDeVentas, urlDe } from "@/flujos/f6/logica";
import { detalleRespaldo, pendienteDe } from "@/flujos/respaldo/logica";

const SIN_PUBLICAR = "Tu rifa sigue aprobada y nada cambió. Revisa tu conexión e intenta de nuevo.";
const SIN_AUTORIZACION = "Esta rifa no tiene todavía autorización de operador.";

type Paso = Parameters<typeof Pasos>[0]["pasos"][number];
type HojaAbierta = null | "menu" | "publicar" | "comprobante" | "resolucion" | { premio: string };

/** `?variante=` con el nombre de una vista. «autorizada» sirve para las del botón de publicar. */
const DE_APROBADA = ["hoja-publicar", "publicando", "error-publicar", "vista-previa"];

export default function Revision() {
  const p = useLocalSearchParams<{ id: string; variante?: string; aviso?: string; publicar?: string }>();
  const id = String(p.id ?? "");
  const variante = typeof p.variante === "string" ? p.variante : undefined;
  const repo = useRepositorio();
  const carga = useCarga((r) => r.obtenerRifa(id), [id]);
  const inicio = useCarga((r) => r.obtenerInicio(), []);
  const cuenta = useCarga((r) => r.obtenerRifador(), []);
  const reglas = useCarga((r) => r.obtenerReglas(), []).datos;
  // Las rifas anteriores al respaldo no lo tienen, y sin él la revisión se ve igual.
  const cargaRespaldo = useCarga((r) => r.obtenerRespaldo(id).catch(() => null), [id]);
  const { bajando, fallo: falloDescarga, bajar, olvidarFallo } = useBajar();
  const aviso = useAvisoBreve();
  const textos = useTextosPendientes(variante === "textos");
  const [hoja, setHoja] = useState<HojaAbierta>(variante && ["hoja-publicar", "publicando", "error-publicar"].includes(variante) ? "publicar" : p.publicar === "1" ? "publicar" : null);
  const [previa, setPrevia] = useState(variante === "vista-previa");
  const [publicando, setPublicando] = useState(variante === "publicando");
  const [errorPublicar, setErrorPublicar] = useState<string | null>(variante === "error-publicar" ? SIN_PUBLICAR : null);
  const [publicada, setPublicada] = useState(variante === "publicada");
  const avisado = useRef(false);

  useEffect(() => {
    if (p.aviso === "correccion" && !avisado.current) {
      avisado.current = true;
      aviso.mostrar("Enviamos tu corrección.");
    }
  }, [p.aviso, aviso]);

  // La variante «aprobada» muestra la rifa del ejemplo sin número de autorización (nivel «Verificada por Clover»).
  const rifa = variante === "aprobada" && carga.datos ? { ...carga.datos, autorizacion: undefined } : carga.datos;
  const cargando = variante === "cargando" || carga.estado === "cargando";
  const sinConexion = variante === "sin-conexion";
  const volver = () => router.navigate("/mis-rifas");

  if (carga.estado === "error" && !sinConexion) {
    return (
      <Pantalla cabecera={{ titulo: "Tu rifa", atras: volver }}>
        <ErrorCarga mensaje={carga.error} onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  if (cargando || !rifa) {
    return (
      <Pantalla cabecera={{ titulo: "Tu rifa", atras: volver }}>
        <EsqueletoRevision />
      </Pantalla>
    );
  }

  // Un borrador todavía no se ha enviado: se retoma desde Mis rifas.
  if (rifa.estado === "Borrador" && !variante) return <Redirect href="/mis-rifas" />;

  const vista: VistaRevision = vistaDe(rifa, variante && DE_APROBADA.includes(variante) ? "autorizada" : sinConexion ? "en-revision" : variante);
  const respaldo = vista === "cerrada" ? null : (cargaRespaldo.datos ?? null);
  const falta = pendienteDe(respaldo);
  const plan = rifa.combo;
  const conDevueltos = vista === "observaciones" && plan ? devueltos(plan) : [];
  const cierre = reglas ? cierreDeVentas(rifa, reglas) : null;

  const adelanto = adelantoDe(rifa, reglas);
  const conceptos = rifa.poliza?.modo === "propia" ? "Derechos y comisión" : "Derechos, comisión y póliza";

  const irAlRespaldo = (paso?: "compromiso" | "tope" | "persona") => {
    setHoja(null);
    router.push({ pathname: "/rifa/[id]/respaldo", params: { id, ...(paso ? { paso } : {}) } });
  };
  /** Publicar pide antes la firma del respaldo: sin ella el servidor no la publica. */
  const pedirPublicar = () => {
    if (falta === "firma") return irAlRespaldo("compromiso");
    if (falta === "tope") return irAlRespaldo(respaldo?.topePedido ? "persona" : "tope");
    textos.antesDe(() => setHoja("publicar"));
  };
  const publicar = async () => {
    setPublicando(true);
    setErrorPublicar(null);
    try {
      await repo.publicarRifa(rifa.id);
      setHoja(null);
      setPublicada(true);
    } catch (e) {
      const codigo = codigoServidor(e);
      if (codigo === "RESPALDO_SIN_FIRMAR") return irAlRespaldo("compromiso");
      if (codigo === "RESPALDO_SUPERA_TOPE") return irAlRespaldo("tope");
      setErrorPublicar(mensajeServidor(e) ?? SIN_PUBLICAR);
    } finally {
      setPublicando(false);
    }
  };
  const irAlPanel = () => router.replace({ pathname: "/rifa/[id]/panel", params: { id } });
  const soporte = () => {
    setHoja(null);
    router.push("/cuenta/historial?segmento=soporte");
  };

  if (publicada) {
    return <Publicada rifa={rifa} onCerrar={volver} onPanel={irAlPanel} />;
  }

  const barra =
    vista === "observaciones" ? (
      <Boton texto={conDevueltos[0] ? textoCorregir(conDevueltos[0]) : "Corregir"} variante="compra" bloque onPress={() => router.push({ pathname: "/crear-rifa/evidencias", params: { modo: "correccion", rifa: id } })} />
    ) : vista === "autorizada" && falta === "poliza" ? undefined : vista === "autorizada" ? (
      <Boton texto={falta === "tope" ? "Resolver el respaldo" : "Publicar rifa"} bloque onPress={pedirPublicar} />
    ) : vista === "en-venta" ? (
      <Boton texto="Ver el panel de ventas" bloque onPress={irAlPanel} />
    ) : undefined;

  const elegido = typeof hoja === "object" && hoja ? plan?.premios.find((x) => x.id === hoja.premio) : undefined;
  const cupo = inicio.datos?.cupo ?? null;
  const restantes = cupo ? cupo.maximo - cupo.usadas : null;

  return (
    <Pantalla
      cabecera={{ titulo: "Tu rifa", atras: volver, acciones: <BotonIcono relleno icono="mas-opciones" etiqueta="Más opciones" onPress={() => setHoja("menu")} /> }}
      accion={barra}
      onActualizar={() => {
        carga.recargar();
        cargaRespaldo.recargar();
      }}
      actualizando={carga.actualizando}
      encima={
        <>
          {aviso.nodo}
          {textos.hoja}
        </>
      }
    >
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
        <MiniaturaPremio lado={72} categoria={rifa.premio.categoria} />
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="h3" accessibilityRole="header">
            {rifa.titulo}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            {textoLugar(rifa.lugar)} · Sortea el {formatearFecha(rifa.fechaSorteo)}
          </Texto>
        </View>
      </View>

      {sinConexion ? <AvisoSinRed texto="Sin conexión. Es el último estado que tenemos." onReintentar={carga.recargar} /> : null}

      <Estado rifa={rifa} vista={vista} falta={falta} onPrevia={() => setPrevia(true)} />

      {plan && (conDevueltos.length > 0 || vista === "en-revision" || vista === "corregida") ? (
        <PremiosRevisados
          plan={plan}
          onPremio={(x) => (x.estado === "devuelto" ? router.push({ pathname: "/crear-rifa/evidencias", params: { modo: "correccion", rifa: id, premio: x.id } }) : setHoja({ premio: x.id }))}
        />
      ) : null}

      <Seccion titulo={conDevueltos.length > 0 ? "Lo que falta para publicar" : "Cómo va"}>
        <Tarjeta>
          <Pasos pasos={aPasos(conDevueltos.length > 0 && plan ? lineaCombo(rifa, plan) : construirLinea(rifa, vista), () => setHoja("resolucion"))} />
        </Tarjeta>
      </Seccion>

      {vista === "autorizada" ? (
        <Seccion titulo="Lo que verán los compradores">
          <Garantias rifa={rifa} respaldo={respaldo} rifador={cuenta.datos?.nombre} onResolucion={() => setHoja("resolucion")} onComprobante={() => setHoja("comprobante")} onRespaldo={() => irAlRespaldo()} />
        </Seccion>
      ) : null}

      <View style={{ gap: espacio[3] }}>
        <Lista>
          {respaldo && vista !== "autorizada" ? <Fila icono="poliza" titulo="Respaldo de entrega" detalle={detalleRespaldo(respaldo)} onPress={() => irAlRespaldo()} /> : null}
          {adelanto > 0 ? <Fila
            icono="derechos-pagados"
            titulo={sinCortar(`Pagaste ${formatearPesos(adelanto)}`)}
            detalle={`${formatearFecha(rifa.enviada ?? rifa.creada)} · ${conceptos}`}
            etiqueta={`Pagaste ${formatearPesos(adelanto)}, ver el comprobante`}
            onPress={() => setHoja("comprobante")}
          /> : null}
          <Fila icono="mensajes" titulo="¿Dudas? Escríbenos" onPress={soporte} />
        </Lista>
        {vista === "en-revision" && restantes !== null && cupo ? (
          <Texto nivel="pie" tono="secundario">
            {restantes === 1
              ? `Te queda 1 rifa en ${cupo.mes}.`
              : restantes > 1
                ? `Te quedan ${restantes} rifas en ${cupo.mes}.`
                : `Ya usaste tus ${cupo.maximo} rifas de ${cupo.mes}.`}
          </Texto>
        ) : null}
      </View>

      <Hoja visible={hoja === "menu"} onCerrar={() => setHoja(null)} titulo="Tu rifa">
        <Lista suelta>
          <Fila
            icono="ojo"
            titulo="Ver cómo la verán"
            onPress={() => {
              setHoja(null);
              setPrevia(true);
            }}
          />
          {adelanto > 0 ? <Fila icono="derechos-pagados" titulo="Ver el comprobante" onPress={() => setHoja("comprobante")} /> : null}
          <Fila icono="mensajes" titulo="Escribir a soporte" onPress={soporte} />
        </Lista>
      </Hoja>

      <Hoja
        visible={hoja === "publicar"}
        onCerrar={() => {
          setHoja(null);
          setErrorPublicar(null);
        }}
        titulo={errorPublicar ? "No pudimos publicarla" : "¿Publicar tu rifa?"}
        accion={
          <>
            <Boton texto={publicando ? "Publicando…" : errorPublicar ? "Intentar de nuevo" : "Publicar ahora"} variante="compra" cargando={publicando} bloque onPress={() => void publicar()} />
            <Boton
              texto={errorPublicar ? "Ahora no" : "Todavía no"}
              variante="secundario"
              bloque
              onPress={() => {
                setHoja(null);
                setErrorPublicar(null);
              }}
            />
          </>
        }
      >
        {errorPublicar ? (
          <Texto accessibilityRole="alert">{errorPublicar}</Texto>
        ) : (
          <>
            <View>
              <FilaPago etiqueta="Boletos" valor={`${formatearCantidad(rifa.boletos)} a ${formatearPesos(rifa.precio)}`} />
              <FilaPago etiqueta="Se vende en" valor={textoLugar(rifa.lugar)} />
              {cierre ? <FilaPago etiqueta="Cierran las ventas" valor={`${formatearFecha(cierre.fecha)} · ${cierre.hora}`} /> : null}
              <FilaPago etiqueta="Sorteo" valor={`${formatearFecha(rifa.fechaSorteo)} · ${rifa.horaSorteo}`} />
              <FilaPago etiqueta="Con" valor={rifa.tipoSorteo === "aleatorio" ? "Número al azar en vivo" : datosLoteria(rifa.loteria).nombre} linea={false} />
            </View>
            <Nota texto={rifa.autorizacion ? `Los compradores verán «5 garantías» con el número ${rifa.autorizacion}.` : `${SIN_AUTORIZACION} Los compradores verán «Verificada por Clover».`} />
            <Texto nivel="pie" tono="secundario">
              Después de publicarla no puedes cambiar el premio, el precio, la fecha ni dónde se vende.
            </Texto>
          </>
        )}
      </Hoja>

      <Hoja
        visible={hoja === "comprobante"}
        onCerrar={() => {
          setHoja(null);
          olvidarFallo();
        }}
        titulo="Comprobante"
        accion={
          <Boton
            texto="Descargar PDF"
            icono="descargar"
            cargando={bajando !== null}
            bloque
            onPress={() =>
              repo.origen === "ejemplo"
                ? void Share.share({ message: `Comprobante de tu rifa ${rifa.titulo} · ${formatearPesos(adelanto)} · ${formatearFecha(rifa.enviada ?? rifa.creada)}` }).catch(() => undefined)
                : void bajar("comprobante", () => repo.descargarDocumento({ clave: "comprobante_publicacion", rifaId: rifa.id }))
            }
          />
        }
      >
        <View>
          <FilaPago etiqueta="Pagaste" valor={formatearPesos(adelanto)} grande />
          <FilaPago etiqueta="Concepto" valor={conceptos} />
          <FilaPago etiqueta="Fecha" valor={formatearFecha(rifa.enviada ?? rifa.creada)} linea={Boolean(rifa.comprobanteDerechos)} />
          {rifa.comprobanteDerechos ? <FilaPago etiqueta="Comprobante" valor={soloNumero(rifa.comprobanteDerechos)} linea={false} /> : null}
        </View>
        {falloDescarga ? (
          <Texto accessibilityRole="alert" tono="error">
            {falloDescarga}
          </Texto>
        ) : null}
      </Hoja>

      <Hoja visible={hoja === "resolucion"} onCerrar={() => setHoja(null)} titulo="Autorización del operador" accion={<Boton texto="Entendido" bloque onPress={() => setHoja(null)} />}>
        {rifa.autorizacion ? <Texto nivel="h2">{rifa.autorizacion}</Texto> : null}
        <Texto tono="secundario">El operador autorizó la rifa «{rifa.titulo}». El documento de la resolución lo entrega el operador.</Texto>
      </Hoja>

      <Hoja visible={elegido !== undefined} onCerrar={() => setHoja(null)} titulo={elegido?.nombre ?? ""} accion={<Boton texto="Entendido" bloque onPress={() => setHoja(null)} />}>
        {elegido ? (
          <Lista suelta>
            <Fila icono="etiqueta" titulo={sinCortar(formatearPesos(elegido.valor))} detalle="El valor que escribiste" />
            {elegido.pruebas.map((x) => (
              <Fila key={x.tipo} icono="documento" titulo={x.nombre} detalle={elegido.estado === "aprobado" ? "Aprobado" : "En revisión"} />
            ))}
          </Lista>
        ) : null}
      </Hoja>

      <VistaPrevia visible={previa} onCerrar={() => setPrevia(false)} rifa={rifa} rifador={cuenta.datos ? `${cuenta.datos.nombre} · ${cuenta.datos.ciudad}` : null} />
    </Pantalla>
  );
}

/** El bloque que dice en qué va la rifa. */
function Estado({ rifa, vista, falta, onPrevia }: { rifa: Rifa; vista: VistaRevision; falta: ReturnType<typeof pendienteDe>; onPrevia: () => void }) {
  if (vista === "cerrada") {
    const motivo = [...rifa.linea].reverse().find((h) => h.nota)?.nota;
    return (
      <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
        <Texto nivel="h2" accessibilityRole="header">
          {rifa.estado === "Cancelada" ? "Esta rifa se canceló" : "Clover no aprobó tu rifa"}
        </Texto>
        {motivo ? <Texto>{motivo}</Texto> : null}
      </Tarjeta>
    );
  }
  if (vista === "observaciones") {
    const verificada = rifa.nivelGarantias === "verificada";
    if (rifa.combo && devueltos(rifa.combo).length > 0) return <EstadoCombo plan={rifa.combo} verificada={verificada} />;
    const obs = textoObservacion(rifa);
    return (
      <Tarjeta style={{ padding: 18, gap: espacio[2] }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
          <Texto nivel="h2" accessibilityRole="header">
            Qué corregir
          </Texto>
        </View>
        <Texto>{`${obs.texto} ${verificada ? "Lo demás está bien." : "Lo demás está bien y no tienes que pagar de nuevo."}`.trim()}</Texto>
        <Texto nivel="pie" tono="secundario">
          Equipo de Clover{obs.fecha ? ` · ${obs.fecha}` : ""}
        </Texto>
      </Tarjeta>
    );
  }
  if (vista === "autorizada" || vista === "en-venta") {
    const venta = vista === "en-venta";
    return (
      <Bloque tono="trebol" style={{ padding: 20, gap: espacio[2] }}>
        <Texto nivel="h1" accessibilityRole="header">
          {venta ? "Tu rifa está en venta" : rifa.autorizacion ? "Tu rifa está autorizada" : "Clover aprobó tu\u00A0rifa"}
        </Texto>
        <Texto nivel="cuerpoFuerte">
          {venta
            ? "Está publicada y ya se puede comprar."
            : falta === "firma"
              ? "Falta tu firma en el respaldo de entrega. Después la publicas."
              : falta === "poliza"
                ? "Estamos revisando tu póliza. Te avisamos y la publicas."
                : falta === "tope"
                  ? "Falta resolver el respaldo de entrega. Después la publicas."
                  : rifa.autorizacion
                    ? "Ya puedes publicarla. Los compradores verán las cinco garantías."
                    : "Ya puedes publicarla. Desde ese momento se puede comprar."}
        </Texto>
        <Enlace onPress={onPrevia}>Ver cómo la verán</Enlace>
      </Bloque>
    );
  }
  const textos: Record<"en-revision" | "corregida" | "radicada", { titulo: string; texto: string }> = {
    "en-revision": { titulo: "La estamos revisando", texto: `El equipo de Clover revisa tu identidad, el premio${rifa.nivelGarantias === "verificada" ? " y las evidencias" : ", las evidencias y la póliza"}. Si falta algo, te avisamos aquí y por correo.` },
    corregida: { titulo: "Recibimos tu corrección", texto: "La revisamos y te avisamos aquí y por correo." },
    radicada: { titulo: "Esperamos la autorización", texto: "Clover ya presentó tu rifa ante el operador. Te avisamos aquí y por correo cuando responda." },
  };
  const t = textos[vista];
  return (
    <Bloque tono="menta" style={{ padding: 20, gap: espacio[2] }}>
      <Texto nivel="h1" tono="verde" accessibilityRole="header">
        {t.titulo}
      </Texto>
      <Texto nivel="cuerpoFuerte" tono="verde">
        {t.texto}
      </Texto>
    </Bloque>
  );
}

/** Lo que se pagó por adelantado, con el mismo simulador de R8 (las reglas del ejemplo). */
function adelantoDe(r: Rifa, reglas: ReglasRifa | undefined): number {
  // Una «Verificada por Clover» se envía sin pagar nada: no hay comprobante que mostrar.
  if (!reglas || r.nivelGarantias === "verificada") return 0;
  return calcularAdelanto({ boletos: r.boletos, precio: r.precio, valorPremio: r.premio.valor, polizaPropia: r.poliza?.modo === "propia", porcentajes: reglas.porcentajes }).total;
}

/** «Cómo va» del paquete en la línea de pasos de la app. */
function aPasos(pasos: PasoRevision[], onResolucion: () => void): Paso[] {
  return pasos.map((x) => ({
    titulo: x.titulo,
    estado: x.tipo,
    ...(x.detalles[0] ? { fecha: x.detalles[0] } : {}),
    ...(x.detalles[1] ? { texto: x.detalles.slice(1).join(" · ") } : {}),
    ...(x.resolucion ? { accion: <Enlace onPress={onResolucion}>Ver la autorización</Enlace> } : {}),
  }));
}

/** El bloque de arriba cuando hay premios del combo por corregir. */
function EstadoCombo({ plan, verificada }: { plan: PlanPremios; verificada: boolean }) {
  const mal = unir(devueltos(plan).map(conArticulo));
  const bien = aprobados(plan).length;
  return (
    <TituloGrande detalle={`${bien ? `Solo falta que corrijas ${mal}. Lo demás ya quedó.` : `Corrige ${mal}.`}${verificada ? "" : " No tienes que pagar de nuevo."}`}>
      {bien ? `Ya revisamos ${bien} de ${plan.premios.length}` : "Hay algo que corregir"}
    </TituloGrande>
  );
}

/** Las garantías tal como las ven los compradores: cinco con número, o «Verificada por Clover» con su aclaración. */
function Garantias({ rifa, respaldo, rifador, onResolucion, onComprobante, onRespaldo }: { rifa: Rifa; respaldo: Respaldo | null; rifador?: string; onResolucion: () => void; onComprobante: () => void; onRespaldo: () => void }) {
  const cinco = Boolean(rifa.autorizacion);
  const poliza = rifa.poliza?.vigente ? rifa.poliza : undefined;
  const filas: { titulo: string; detalle?: string; icono: NombreIcono; onPress?: () => void }[] = [
    { titulo: "Rifador verificado", ...(rifador ? { detalle: rifador } : {}), icono: "perfil" },
    { titulo: rifa.combo ? "Premios verificados" : "Premio verificado", detalle: "Clover revisó los papeles", icono: "premio" },
    ...(cinco ? [{ titulo: "Rifa autorizada", detalle: rifa.autorizacion, icono: "autorizacion" as const, onPress: onResolucion }] : []),
    ...(poliza
      ? [{ titulo: "Póliza vigente", detalle: sinCortar([poliza.numero ? soloNumero(poliza.numero) : "", `Por ${formatearPesos(poliza.valorAsegurado)}`].filter(Boolean).join(" · ")), icono: "poliza" as const }]
      : respaldo
        ? [{ titulo: "Entrega respaldada por Clover", detalle: pendienteDe(respaldo) === "firma" ? "Firma tu compromiso" : detalleRespaldo(respaldo), icono: "poliza" as const, onPress: onRespaldo }]
        : []),
    ...(cinco ? [{ titulo: "Derechos pagados", ...(rifa.comprobanteDerechos ? { detalle: soloNumero(rifa.comprobanteDerechos) } : {}), icono: "derechos-pagados" as const, onPress: onComprobante }] : []),
  ];
  return (
    <Tarjeta style={{ gap: espacio[1] }}>
      <SelloGarantias nivel={cinco ? "cinco" : "verificada"} resolucion={rifa.autorizacion} />
      <Lista suelta>
        {filas.map((f) => (
          <Fila key={f.titulo} {...f} />
        ))}
      </Lista>
      {cinco ? null : (
        <>
          <Separador />
          <View style={{ paddingTop: espacio[3] }}>
            <Nota texto={SIN_AUTORIZACION} />
          </View>
        </>
      )}
    </Tarjeta>
  );
}

/** Pantalla de éxito al publicar. */
function Publicada({ rifa, onCerrar, onPanel }: { rifa: Rifa; onCerrar: () => void; onPanel: () => void }) {
  return (
    <Pantalla
      cabecera={{ titulo: "", cerrar: onCerrar }}
      accion={
        <>
          <Boton
            texto="Compartir mi rifa"
            icono="compartir"
            bloque
            onPress={() => void Share.share({ message: rifa.enlace ? `${rifa.titulo} · ${urlDe(rifa.enlace)}` : rifa.titulo }).catch(() => undefined)}
          />
          <Boton texto="Ver el panel de ventas" variante="secundario" bloque onPress={onPanel} />
        </>
      }
    >
      <View style={{ gap: espacio[3] }}>
        <Bloque tono="trebol" style={{ padding: 20, gap: espacio[2] }} accessibilityLiveRegion="polite">
          <Texto nivel="pieFuerte">Ya está en venta</Texto>
          <Texto nivel="h1" accessibilityRole="header" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 40, lineHeight: 44 }}>
            Tu rifa está al aire
          </Texto>
          <Texto nivel="cuerpoFuerte">Compártela para que lleguen los primeros compradores.</Texto>
        </Bloque>
        {rifa.combo ? <MosaicoCombo premios={rifa.combo.premios} alto={210} /> : <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} alt={rifa.titulo} style={[{ aspectRatio: undefined, height: 210 }, esquina.tarjeta]} />}
        <View style={{ gap: 2, marginTop: espacio[1] }}>
          <Texto nivel="h2">{rifa.titulo}</Texto>
          <Texto nivel="pie" tono="secundario">
            {sinCortar(`${formatearCantidad(rifa.boletos)} boletos a ${formatearPesos(rifa.precio)}`)} · {textoLugar(rifa.lugar)}
          </Texto>
          <Texto nivel="pie" tono="secundario">
            Sortea el {formatearFecha(rifa.fechaSorteo)}
          </Texto>
        </View>
      </View>
    </Pantalla>
  );
}

/** La rifa como la verán los compradores, a pantalla completa. */
function VistaPrevia({ visible, onCerrar, rifa, rifador }: { visible: boolean; onCerrar: () => void; rifa: Rifa; rifador: string | null }) {
  const zona = useSafeAreaInsets();
  const datos = [
    { rotulo: "Boleto", valor: formatearPesos(rifa.precio) },
    { rotulo: "Sorteo", valor: formatearFecha(rifa.fechaSorteo) },
    { rotulo: "Boletos", valor: formatearCantidad(rifa.boletos) },
  ];
  return (
    <ModalCapa visible={visible} animationType="slide" onRequestClose={onCerrar}>
      <View style={{ flex: 1, backgroundColor: claro.pagina }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 140 + zona.bottom }}>
          <FotoPremio categoria={dibujoCategoria(rifa.premio.categoria)} alt={rifa.titulo} tamanoIcono={48} style={{ aspectRatio: undefined, height: 360, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} />
          <View style={{ padding: margen, paddingTop: espacio[4], gap: espacio[4] }}>
            <View style={{ gap: espacio[2] }}>
              <SelloGarantias nivel={rifa.autorizacion ? "cinco" : "verificada"} resolucion={rifa.autorizacion} />
              <Texto nivel="h1" accessibilityRole="header">
                {rifa.titulo}
              </Texto>
              {rifador ? (
                <Texto nivel="pie" tono="secundario">
                  {rifador}
                </Texto>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 28, rowGap: espacio[3] }}>
              {datos.map((d) => (
                <View key={d.rotulo} accessible accessibilityLabel={`${d.rotulo}: ${d.valor}`}>
                  <Texto nivel="rotulo" tono="secundario">
                    {d.rotulo}
                  </Texto>
                  <Texto nivel="h3" accessibilityRole="text">
                    {sinCortar(d.valor)}
                  </Texto>
                </View>
              ))}
            </View>
            {rifa.autorizacion ? null : <Nota texto={SIN_AUTORIZACION} />}
            <LineaResponsable style={{ marginTop: espacio[3] }} />
          </View>
        </ScrollView>
        <View style={{ position: "absolute", top: zona.top + espacio[2], left: margen, right: margen, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <BotonIcono relleno icono="cerrar" etiqueta="Cerrar la vista previa" onPress={onCerrar} />
          <View style={{ backgroundColor: color.estructura, borderRadius: radio.pildora, paddingHorizontal: espacio[3], paddingVertical: 6 }}>
            <Texto nivel="rotulo" tono="sobreTinta">
              Vista previa
            </Texto>
          </View>
        </View>
        {/* No es `BarraAccion`: dentro de este Modal mediría el dock de la pantalla de atrás. */}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
          <Vidrio modo="claro" forma="bandeja" style={{ paddingTop: 14, paddingHorizontal: margen, paddingBottom: 14 + zona.bottom }}>
            <Boton texto="Volver a mi rifa" bloque onPress={onCerrar} />
          </Vidrio>
        </View>
      </View>
    </ModalCapa>
  );
}

function EsqueletoRevision() {
  return (
    <View style={{ gap: espacio[4] }} accessibilityLabel="Cargando el estado de la revisión" accessibilityLiveRegion="polite">
      <Esqueleto alto={190} style={esquina.bloque} />
      <Esqueleto ancho={158} alto={24} style={{ marginTop: espacio[3] }} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
          <Esqueleto ancho={52} alto={52} style={esquina.celda} />
          <View style={{ flex: 1, gap: espacio[2] }}>
            <Esqueleto ancho="88%" alto={16} />
            <Esqueleto ancho="55%" alto={12} />
          </View>
        </View>
      ))}
    </View>
  );
}
