/**
 * R13 · Estado de la revisión. Línea de tiempo con pasos hechos, desvío pasado, paso actual
 * («Ahora», tarjeta de detalle, etiqueta accesible «Paso actual») y pendientes; nada depende
 * solo del color (ícono, peso del título, chip y conector continuo o punteado).
 * Con observaciones → «Corregir» (R10 en modo corrección). Autorizada → hoja «¿Publicar la rifa?».
 *
 * Variantes: en-revision, observaciones, corregida, radicada, autorizada, hoja-publicar,
 * publicando, cargando, sin-conexion.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import {
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  loteria as datosLoteria,
  simular,
  type HitoRevision,
  type ReglasRifa,
  type Rifa,
} from "@clover/datos-rifadores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, BotonIcono, ErrorCarga, Etiqueta, Hoja, Icono, Pantalla, Separador, Tarjeta, Texto, type NombreIcono, type TipoEtiqueta } from "@/locales";
import { claro, color, esquina, espacio, margen, medida } from "@/tema";
import { Enlace, Esqueleto, FilaDato, useAvisoBreve } from "@/flujos/f5/componentes";
import { COMPROBANTE, POLIZA_NUMERO, RESOLUCION } from "@/flujos/f5/datos";
import { InsigniaVerificado } from "@clover/ui-movil";
import { cierreDeVentas, type CierreVentas } from "@/flujos/f6/logica";

type Vista = "en-revision" | "observaciones" | "corregida" | "radicada" | "autorizada" | "en-venta";
type TipoHito = "hecho" | "actual" | "pendiente" | "desvio";

interface Hito {
  titulo: string;
  tipo: TipoHito;
  fecha?: string;
  nota?: string;
  detalle?: ReactNode;
}

const VISTAS: readonly Vista[] = ["en-revision", "observaciones", "corregida", "radicada", "autorizada", "en-venta"];

/** Vista que corresponde al estado de la rifa y a su línea de hitos. */
function vistaDeRifa(r: Rifa): Vista {
  const corregida = r.linea.some((h) => h.nota === "Corregida");
  switch (r.estado) {
    case "En revisión":
      return corregida ? "corregida" : "en-revision";
    case "Con observaciones":
      return "observaciones";
    case "Radicada":
      return "radicada";
    case "Autorizada":
      return "autorizada";
    case "Borrador":
      return "en-revision";
    default:
      return "en-venta";
  }
}

export default function Revision() {
  const p = useLocalSearchParams<{ id: string; variante?: string; aviso?: string }>();
  const id = String(p.id ?? "");
  const variante = typeof p.variante === "string" ? p.variante : undefined;
  const repo = useRepositorio();
  const carga = useCarga((r) => r.obtenerRifa(id), [id]);
  const inicio = useCarga((r) => r.obtenerInicio(), []);
  const reglas = useCarga((r) => r.obtenerReglas(), []).datos;
  const aviso = useAvisoBreve();
  const [hoja, setHoja] = useState<null | "publicar" | "comprobante" | "vista-previa" | "resolucion">(variante === "hoja-publicar" ? "publicar" : null);
  const [publicando, setPublicando] = useState(variante === "publicando");
  const [errorPublicar, setErrorPublicar] = useState(false);
  const avisado = useRef(false);

  useEffect(() => {
    if (p.aviso === "correccion" && !avisado.current) {
      avisado.current = true;
      aviso.mostrar("Enviamos tu corrección.");
    }
  }, [p.aviso, aviso]);

  const rifa = carga.datos;
  const cargando = variante === "cargando" || carga.estado === "cargando";
  const sinConexion = variante === "sin-conexion";

  if (carga.estado === "error" && !sinConexion) {
    return (
      <Pantalla cabecera={{ titulo: "Revisión", atras: () => router.navigate("/mis-rifas") }}>
        <ErrorCarga mensaje={carga.error} onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }

  const forzada = VISTAS.find((v) => v === variante) ?? (variante === "hoja-publicar" || variante === "publicando" ? "autorizada" : undefined);
  const vista: Vista = forzada ?? (rifa ? vistaDeRifa(rifa) : "en-revision");
  const conObservaciones = forzada ? ["corregida", "radicada", "autorizada"].includes(forzada) : Boolean(rifa?.linea.some((h) => h.estado === "Con observaciones"));

  const publicar = async () => {
    if (!rifa) return;
    setPublicando(true);
    setErrorPublicar(false);
    try {
      await repo.publicarRifa(rifa.id);
      setHoja(null);
      aviso.mostrar("Tu rifa está en venta.");
      setTimeout(() => router.replace({ pathname: "/rifa/[id]/panel", params: { id: rifa.id } }), 900);
    } catch {
      setErrorPublicar(true);
    } finally {
      setPublicando(false);
    }
  };

  const barra =
    !cargando && vista === "observaciones" ? (
      <Boton texto="Corregir" bloque onPress={() => router.push({ pathname: "/crear-rifa/evidencias", params: { modo: "correccion", rifa: id } })} />
    ) : !cargando && vista === "autorizada" ? (
      <>
        <Boton texto="Ver cómo la verán los compradores" variante="texto" bloque onPress={() => setHoja("vista-previa")} />
        <Boton texto="Publicar rifa" bloque onPress={() => setHoja("publicar")} />
      </>
    ) : !cargando && vista === "en-venta" ? (
      <Boton texto="Ver el panel de ventas" bloque onPress={() => router.replace({ pathname: "/rifa/[id]/panel", params: { id } })} />
    ) : undefined;

  return (
    <Pantalla cabecera={false} fija accion={barra}>
      <View style={estilos.cabecera}>
        <BotonIcono icono="atras" etiqueta="Volver a Mis rifas" onPress={() => router.navigate("/mis-rifas")} />
        <Texto nivel="cuerpoFuerte" tono="primario" style={{ marginLeft: -espacio[2] }} importantForAccessibility="no">
          Mis rifas
        </Texto>
        <Texto nivel="cuerpoFuerte" accessibilityRole="header" style={estilos.tituloCabecera}>
          Revisión
        </Texto>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={estilos.contenido}
        refreshControl={<RefreshControl refreshing={carga.actualizando} onRefresh={carga.recargar} tintColor={color.tinta} />}
      >
        {sinConexion ? (
          <View style={estilos.avisoGris} accessibilityLiveRegion="polite">
            <Icono nombre="info" tamano={20} />
            <Texto nivel="pie" style={{ flex: 1 }}>
              Sin conexión. Mostramos el último estado que tenemos.
            </Texto>
          </View>
        ) : null}
        {cargando || !rifa ? (
          <EsqueletoRevision />
        ) : (
          <Contenido
            rifa={rifa}
            vista={vista}
            conObservaciones={conObservaciones}
            cupo={inicio.datos?.cupo ?? null}
            reglas={reglas}
            onComprobante={() => setHoja("comprobante")}
            onResolucion={() => setHoja("resolucion")}
          />
        )}
      </ScrollView>
      {aviso.nodo}

      {rifa ? (
        <>
          <Hoja
            visible={hoja === "publicar"}
            onCerrar={() => setHoja(null)}
            titulo="¿Publicar la rifa?"
            accion={
              <>
                <Boton texto={publicando ? "Publicando…" : "Publicar ahora"} cargando={publicando} bloque onPress={() => void publicar()} />
                <Boton texto="Todavía no" variante="secundario" bloque onPress={() => setHoja(null)} />
              </>
            }
          >
            <Texto>Saldrá en Descubrir y en Rifas, y se abren las ventas.</Texto>
            <FilasPublicar rifa={rifa} cierre={reglas ? cierreDeVentas(rifa, reglas) : null} />
            {errorPublicar ? (
              <View style={estilos.avisoNegro} accessibilityRole="alert">
                <Icono nombre="alerta" tamano={20} />
                <Texto nivel="pie" style={{ flex: 1 }}>
                  No pudimos publicar la rifa. Intenta de nuevo.
                </Texto>
              </View>
            ) : null}
          </Hoja>
          <Hoja visible={hoja === "comprobante"} onCerrar={() => setHoja(null)} titulo="Comprobante">
            <TarjetaComprobante rifa={rifa} reglas={reglas} />
          </Hoja>
          <Hoja visible={hoja === "resolucion"} onCerrar={() => setHoja(null)} titulo="Resolución">
            <Texto nivel="h3" mono>
              {rifa.autorizacion ?? RESOLUCION}
            </Texto>
            <Texto>El operador autorizó la rifa «{rifa.titulo}». El documento de la resolución lo entrega el operador (marcador).</Texto>
          </Hoja>
          <Hoja visible={hoja === "vista-previa"} onCerrar={() => setHoja(null)} titulo="Así la verán los compradores" alta>
            <VistaPrevia rifa={rifa} />
          </Hoja>
        </>
      ) : null}
    </Pantalla>
  );
}

function Contenido({
  rifa,
  vista,
  conObservaciones,
  cupo,
  reglas,
  onComprobante,
  onResolucion,
}: {
  reglas: ReglasRifa | undefined;
  rifa: Rifa;
  vista: Vista;
  conObservaciones: boolean;
  cupo: { usadas: number; maximo: number; mes: string } | null;
  onComprobante: () => void;
  onResolucion: () => void;
}) {
  const hitos = armarHitos(rifa, vista, conObservaciones, onResolucion, reglas ? cierreDeVentas(rifa, reglas) : null);
  const chip: Record<Vista, { texto: string; tipo: TipoEtiqueta; icono?: "alerta" | "documento" }> = {
    "en-revision": { texto: "En revisión", tipo: "pendiente" },
    corregida: { texto: "En revisión", tipo: "pendiente" },
    observaciones: { texto: "Con observaciones", tipo: "alerta" },
    radicada: { texto: "Radicada", tipo: "neutra", icono: "documento" },
    autorizada: { texto: "Autorizada", tipo: "exito" },
    "en-venta": { texto: "En venta", tipo: "activa" },
  };
  const c = chip[vista];
  const restantes = cupo ? cupo.maximo - cupo.usadas : null;
  return (
    <>
      <View style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
        <View style={estilos.miniatura}>
          <Icono nombre="premio" tamano={24} color={color.neutro[400]} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Texto nivel="h3">{rifa.titulo}</Texto>
          <Texto nivel="pie" mono tono="secundario">
            {formatearCantidad(rifa.boletos)} boletos · {formatearPesos(rifa.precio)} · Sorteo {formatearFecha(rifa.fechaSorteo)}
          </Texto>
        </View>
      </View>
      <View accessible accessibilityLabel={`Estado: ${c.texto}`}>
        <Etiqueta texto={c.texto} tipo={c.tipo} {...(c.icono ? { icono: c.icono } : {})} />
      </View>

      <LineaTiempo hitos={hitos} />

      {vista === "autorizada" ? <Sello rifa={rifa} /> : null}

      <View style={estilos.pago}>
        <Icono nombre="boleto" tamano={24} />
        <View style={{ flex: 1, gap: 2 }}>
          <Texto>
            Pagaste <Texto mono>{formatearPesos(adelantoDe(rifa, reglas))}</Texto> el <Texto mono>{formatearFecha(rifa.enviada ?? rifa.creada)}</Texto>
          </Texto>
          <Texto nivel="pie" mono tono="secundario">
            {rifa.comprobanteDerechos ?? COMPROBANTE}
          </Texto>
          <Enlace texto="Ver comprobante" onPress={onComprobante} />
        </View>
      </View>

      {vista === "en-revision" && restantes !== null && cupo ? (
        <Texto nivel="pie" tono="secundario">
          {restantes === 1
            ? `Te queda 1 rifa en ${cupo.mes}.`
            : restantes > 1
              ? `Te quedan ${restantes} rifas en ${cupo.mes}.`
              : `Ya usaste tus ${cupo.maximo} rifas de ${cupo.mes}.`}
        </Texto>
      ) : null}
      <Enlace texto="¿Dudas? Escribir a soporte" onPress={() => router.push("/mensajes")} />
    </>
  );
}

/** Lo que se pagó por adelantado, con el mismo simulador de R8 (las reglas del ejemplo). */
function adelantoDe(r: Rifa, reglas: ReglasRifa | undefined): number {
  if (!reglas) return 0;
  return simular({ boletos: r.boletos, precio: r.precio, valorPremio: r.premio.valor, polizaPropia: r.poliza?.modo === "propia", porcentajes: reglas.porcentajes }).adelanto.total;
}

function fechaDe(linea: HitoRevision[], f: (h: HitoRevision) => boolean): string | undefined {
  const h = linea.find(f);
  return h ? formatearFecha(h.fecha) : undefined;
}

function armarHitos(r: Rifa, vista: Vista, conObs: boolean, onResolucion: () => void, cierreVentas: CierreVentas | null): Hito[] {
  const enviada = fechaDe(r.linea, (h) => h.nota === "Enviada") ?? formatearFecha(r.enviada ?? r.creada);
  const observada = fechaDe(r.linea, (h) => h.estado === "Con observaciones") ?? enviada;
  const corregida = fechaDe(r.linea, (h) => h.nota === "Corregida") ?? observada;
  const radicada = fechaDe(r.linea, (h) => h.estado === "Radicada");
  const autorizada = fechaDe(r.linea, (h) => h.estado === "Autorizada");
  const enVenta = fechaDe(r.linea, (h) => h.estado === "En venta");
  // Coljuegos (A-01): el cierre lo da la rifa (día hábil anterior al sorteo); la app no lo calcula.
  const cierre = cierreVentas ? `${formatearFecha(cierreVentas.fecha)} · ${cierreVentas.hora}` : "cierre de ventas";
  const tarjeta = (children: ReactNode) => <View style={estilos.detalle}>{children}</View>;

  const previos = (hasta: "revision" | "radicada" | "autorizada"): Hito[] => {
    const base: Hito[] = [{ titulo: "Enviada", tipo: "hecho", fecha: enviada }];
    if (conObs) {
      base.push({ titulo: "Con observaciones", tipo: "desvio", fecha: observada, nota: "Pedimos la factura legible." });
      base.push({ titulo: "Corregida", tipo: "hecho", fecha: corregida, ...(hasta === "autorizada" ? { nota: "Subiste la factura de nuevo." } : {}) });
    }
    if (hasta !== "revision" && (!conObs || hasta === "radicada")) base.push({ titulo: "En revisión", tipo: "hecho", fecha: conObs ? corregida : enviada });
    if (hasta === "autorizada") base.push({ titulo: "Radicada ante el operador", tipo: "hecho", fecha: radicada ?? "—" });
    return base;
  };

  switch (vista) {
    case "en-revision":
      return [
        { titulo: "Enviada", tipo: "hecho", fecha: enviada },
        {
          titulo: "En revisión",
          tipo: "actual",
          detalle: tarjeta(<Texto>Revisamos el premio, las evidencias, la póliza y tu pago. Si falta algo, te avisamos aquí y por correo.</Texto>),
        },
        { titulo: "Radicada ante el operador", tipo: "pendiente", nota: "Clover presenta tu rifa al operador para que la autorice." },
        { titulo: "Autorizada", tipo: "pendiente", nota: "Recibes el número de resolución." },
        { titulo: "En venta", tipo: "pendiente", nota: `Desde que la publiques hasta el ${cierre}.` },
      ];
    case "observaciones":
      return [
        { titulo: "Enviada", tipo: "hecho", fecha: enviada },
        { titulo: "En revisión", tipo: "hecho", fecha: enviada },
        {
          titulo: "Con observaciones",
          tipo: "actual",
          fecha: observada,
          detalle: tarjeta(
            <>
              <Texto nivel="cuerpoFuerte">Qué corregir</Texto>
              <View style={{ flexDirection: "row", gap: espacio[2], alignItems: "center" }}>
                <Icono nombre="documento" tamano={20} />
                <Texto>Factura de compra</Texto>
              </View>
              <Texto>La foto no se lee: no se distinguen el número ni la fecha. Sube el PDF original o una foto nítida, con las cuatro esquinas a la vista.</Texto>
              <Texto nivel="pie" tono="secundario">
                Lo demás está bien. No tienes que pagar de nuevo.
              </Texto>
            </>,
          ),
        },
        { titulo: "Radicada ante el operador", tipo: "pendiente" },
        { titulo: "Autorizada", tipo: "pendiente" },
        { titulo: "En venta", tipo: "pendiente" },
      ];
    case "corregida":
      return [
        ...previos("revision"),
        { titulo: "En revisión", tipo: "actual", detalle: tarjeta(<Texto>Revisamos tu corrección. Te avisamos aquí y por correo.</Texto>) },
        { titulo: "Radicada ante el operador", tipo: "pendiente" },
        { titulo: "Autorizada", tipo: "pendiente" },
        { titulo: "En venta", tipo: "pendiente" },
      ];
    case "radicada":
      return [
        ...previos("radicada"),
        {
          titulo: "Radicada ante el operador",
          tipo: "actual",
          fecha: radicada ?? "—",
          detalle: tarjeta(<Texto>Clover radicó tu rifa ante el operador. Esperamos su respuesta.</Texto>),
        },
        { titulo: "Autorizada", tipo: "pendiente" },
        { titulo: "En venta", tipo: "pendiente" },
      ];
    case "autorizada":
    case "en-venta": {
      const autorizadaHito: Hito = {
        titulo: "Autorizada",
        tipo: vista === "autorizada" ? "actual" : "hecho",
        fecha: autorizada ?? "—",
        ...(vista === "autorizada"
          ? {
              detalle: tarjeta(
                <>
                  <Texto nivel="h3" mono>
                    {r.autorizacion ?? RESOLUCION}
                  </Texto>
                  <Texto>El operador autorizó tu rifa. Ya puedes publicarla.</Texto>
                  <Enlace texto="Ver la resolución" onPress={onResolucion} />
                </>,
              ),
            }
          : {}),
      };
      return [
        ...previos("autorizada"),
        autorizadaHito,
        vista === "autorizada"
          ? { titulo: "En venta", tipo: "pendiente", nota: "Desde que la publiques." }
          : { titulo: "En venta", tipo: "actual", fecha: enVenta ?? "—", detalle: tarjeta(<Texto>Tu rifa está publicada y vendiendo.</Texto>) },
      ];
    }
  }
}

/** Línea de tiempo vertical. */
function LineaTiempo({ hitos }: { hitos: Hito[] }) {
  return (
    <View accessibilityRole="list">
      {hitos.map((h, i) => {
        const siguiente = hitos[i + 1];
        const conectorLleno = siguiente && h.tipo !== "pendiente" && siguiente.tipo !== "pendiente";
        const estadoTexto = h.tipo === "hecho" ? "hecho" : h.tipo === "actual" ? "Paso actual" : h.tipo === "desvio" ? "resuelto" : "pendiente";
        return (
          <View key={`${h.titulo}-${i}`} style={{ flexDirection: "row", gap: espacio[3] }}>
            <View style={{ width: 28, alignItems: "center" }}>
              <Marca tipo={h.tipo} />
              {siguiente ? (
                <View
                  style={[
                    { flex: 1, minHeight: 16, width: 0, marginVertical: 2 },
                    conectorLleno ? { borderLeftWidth: 2, borderColor: color.verdeTrebol } : { borderLeftWidth: 2, borderColor: color.neutro[300], borderStyle: "dashed" },
                  ]}
                />
              ) : null}
            </View>
            <View
              style={{ flex: 1, gap: espacio[2], paddingBottom: siguiente ? espacio[4] : 0 }}
              accessible={!h.detalle}
              accessibilityLabel={`${h.titulo}, ${estadoTexto}${h.fecha ? `, ${h.fecha}` : ""}${h.nota ? `. ${h.nota}` : ""}`}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: espacio[2], flexWrap: "wrap" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], flexShrink: 1, flexGrow: 1 }}>
                  <Texto nivel={h.tipo === "actual" ? "cuerpoFuerte" : "cuerpo"} tono={h.tipo === "pendiente" ? "secundario" : "primario"} accessibilityLabel={h.tipo === "actual" ? `${h.titulo}, paso actual` : undefined}>
                    {h.titulo}
                  </Texto>
                  {h.tipo === "actual" ? (
                    <View style={estilos.ahora}>
                      <Texto nivel="pie" tono="sobreTinta">
                        Ahora
                      </Texto>
                    </View>
                  ) : null}
                </View>
                {h.fecha ? (
                  <Texto nivel="pie" mono tono={h.tipo === "pendiente" ? "secundario" : "primario"}>
                    {h.fecha}
                  </Texto>
                ) : null}
              </View>
              {h.nota ? (
                <Texto nivel="pie" tono="secundario">
                  {h.nota}
                </Texto>
              ) : null}
              {h.detalle}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Marca({ tipo }: { tipo: TipoHito }) {
  if (tipo === "hecho")
    return (
      <View style={[estilos.circulo, { backgroundColor: color.verdeTrebol }]}>
        <Icono nombre="check" tamano={16} color={color.tinta} />
      </View>
    );
  if (tipo === "actual")
    return (
      <View style={estilos.anillo}>
        <View style={estilos.actual}>
          <View style={estilos.punto} />
        </View>
      </View>
    );
  if (tipo === "desvio")
    return (
      <View style={[estilos.circulo, { backgroundColor: color.neutro[100] }]}>
        <Icono nombre="alerta" tamano={16} color={color.neutro[600]} />
      </View>
    );
  return <View style={[estilos.circulo, { borderWidth: 1, borderColor: color.neutro[400] }]} />;
}

function Sello({ rifa }: { rifa: Rifa }) {
  const filas: { texto: string; dato?: string; icono: NombreIcono | "insignia" }[] = [
    { texto: "Rifador verificado", icono: "insignia" },
    { texto: "Premio verificado", icono: "premio" },
    { texto: `Autorizada · ${rifa.autorizacion ?? RESOLUCION}`, icono: "autorizacion" },
    { texto: "Póliza vigente", dato: rifa.poliza?.numero ?? POLIZA_NUMERO, icono: "poliza" },
    { texto: "Derechos pagados", dato: rifa.comprobanteDerechos ?? COMPROBANTE, icono: "derechos-pagados" },
  ];
  return (
    <Tarjeta variante="gris">
      <Texto nivel="cuerpoFuerte">Así verán tu sello de garantías</Texto>
      {filas.map((f) => (
        <View key={f.texto} style={{ flexDirection: "row", gap: espacio[3] }} accessible accessibilityLabel={f.dato ? `${f.texto}, ${f.dato}` : f.texto}>
          {f.icono === "insignia" ? <InsigniaVerificado tamano={20} decorativo /> : <Icono nombre={f.icono} tamano={20} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Texto>{f.texto}</Texto>
            {f.dato ? (
              <Texto nivel="pie" mono tono="secundario">
                {f.dato}
              </Texto>
            ) : null}
          </View>
        </View>
      ))}
    </Tarjeta>
  );
}

function FilasPublicar({ rifa, cierre }: { rifa: Rifa; cierre: CierreVentas | null }) {
  const lot = datosLoteria(rifa.loteria);
  const fecha = formatearFecha(rifa.fechaSorteo);
  return (
    <View style={{ gap: espacio[3] }}>
      {cierre ? <FilaPar etiqueta="Cierre de ventas" valor={`${formatearFecha(cierre.fecha)} · ${cierre.hora}`} /> : null}
      <FilaPar etiqueta="Sorteo" valor={`${fecha} · ${rifa.horaSorteo}, ${lot.nombre}`} />
      <FilaPar etiqueta="Boletos" valor={`${formatearCantidad(rifa.boletos)} a ${formatearPesos(rifa.precio)}`} />
    </View>
  );
}

function FilaPar({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <View style={{ flexDirection: "row", gap: espacio[3] }} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
      <Texto tono="secundario" style={{ width: 128 }}>
        {etiqueta}
      </Texto>
      <Texto mono style={{ flex: 1, textAlign: "right" }}>
        {valor}
      </Texto>
    </View>
  );
}

function TarjetaComprobante({ rifa, reglas }: { rifa: Rifa; reglas: ReglasRifa | undefined }) {
  return (
    <Tarjeta>
      <Texto nivel="cuerpoFuerte" mono>
        {rifa.comprobanteDerechos ?? COMPROBANTE}
      </Texto>
      <FilaDato etiqueta="Valor" valor={formatearPesos(adelantoDe(rifa, reglas))} mono />
      <FilaDato etiqueta="Fecha" valor={formatearFecha(rifa.enviada ?? rifa.creada)} mono />
      <FilaDato etiqueta="Concepto" valor="Derechos de explotación, comisión Clover y póliza" />
    </Tarjeta>
  );
}

function VistaPrevia({ rifa }: { rifa: Rifa }) {
  return (
    <View style={{ gap: espacio[4] }}>
      <View style={[estilos.miniatura, { width: "100%", height: 180 }]}>
        <Icono nombre="premio" tamano={48} color={color.neutro[400]} />
      </View>
      <Texto nivel="h2">{rifa.titulo}</Texto>
      <Texto mono>
        {formatearCantidad(rifa.boletos)} boletos · {formatearPesos(rifa.precio)} · Sorteo {formatearFecha(rifa.fechaSorteo)}
      </Texto>
      <Sello rifa={rifa} />
      <Separador />
      <Texto nivel="pie" tono="secundario">
        Juega con responsabilidad · +18 · Aplican condiciones
      </Texto>
    </View>
  );
}

function EsqueletoRevision() {
  return (
    <View style={{ gap: espacio[5] }} accessibilityLabel="Cargando el estado de la revisión" accessibilityLiveRegion="polite">
      <View style={{ flexDirection: "row", gap: espacio[3] }}>
        <Esqueleto ancho={56} alto={56} />
        <View style={{ flex: 1, gap: espacio[2] }}>
          <Esqueleto ancho="80%" alto={20} />
          <Esqueleto ancho="60%" alto={12} />
        </View>
      </View>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
          <Esqueleto ancho={20} alto={20} style={{ borderRadius: 10 }} />
          <Esqueleto ancho="50%" alto={16} />
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  cabecera: { height: medida.cabeceraAlto, flexDirection: "row", alignItems: "center", paddingHorizontal: 4, backgroundColor: color.papel },
  tituloCabecera: { position: "absolute", left: 120, right: 120, textAlign: "center" },
  contenido: { paddingHorizontal: margen, paddingTop: espacio[3], paddingBottom: espacio[6], gap: espacio[5] },
  miniatura: { ...esquina.s, width: 56, height: 56, backgroundColor: color.neutro[100], alignItems: "center", justifyContent: "center" },
  circulo: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 2 },
  anillo: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: color.tinta, alignItems: "center", justifyContent: "center" },
  actual: { width: 20, height: 20, borderRadius: 10, backgroundColor: color.tinta, alignItems: "center", justifyContent: "center" },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.papel },
  ahora: { ...esquina.s, backgroundColor: color.tinta, paddingHorizontal: espacio[2], paddingVertical: 2 },
  detalle: { ...esquina.m, borderWidth: 1, borderColor: color.tinta, padding: espacio[4], gap: espacio[2] },
  pago: { flexDirection: "row", gap: espacio[3], alignItems: "flex-start" },
  avisoGris: { ...esquina.s, flexDirection: "row", gap: espacio[2], padding: espacio[3], backgroundColor: claro.superficie },
  avisoNegro: { ...esquina.s, flexDirection: "row", gap: espacio[2], padding: espacio[3], borderWidth: 1, borderColor: color.tinta },
});
