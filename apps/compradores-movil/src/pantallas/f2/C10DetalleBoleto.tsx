/**
 * C10 · Detalle de boleto: los boletos que tienes en la rifa (se deslizan o se eligen por su número), con su QR y su código, cómo va el sorteo, sus datos, cómo sale el ganador y la
 * historia de la rifa. «Verificar» abre C15 con el código puesto. Guardar en fotos, compartir y copiar van en «···».
 */
import { type BoletoConRifa, type EventoLinea, type Reclamo, avancePremio, esCombo, fecha, fechaHora, hora, miles, nivelDe, nombreLoteria, numeroBoleto, pesos, premioRecibido, textoPorcentaje } from "@clover/datos-compradores";
import { Boleto, type EstadoBoleto, ModalCapa, useReducirMovimiento } from "@clover/ui-movil";
import * as MediaLibrary from "expo-media-library";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useRef, useState, type ComponentRef } from "react";
import { FlatList, Share, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { captureRef } from "react-native-view-shot";
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  BotonIcono,
  Cabecera,
  Datos,
  Desplazable,
  Dock,
  Enlace,
  Esqueleto,
  Estado,
  Fila,
  Grupo,
  Hoja,
  LineaResponsable,
  Pantalla,
  Pasos,
  Progreso,
  Seccion,
  SelloGarantias,
  Tarjeta,
  Texto,
  useAtrasAndroid,
  type PasoVisual,
} from "@/locales";
import { PermisoPrevio, abrirAjustesTelefono, usePermiso } from "@/permisos/permisos";
import { claro, color, espacio, margen } from "@/tema";
import { CambioDeFecha } from "../comun/cambio-fecha";
import { AsiSaleElGanador, autorizacionDe, Enlaces } from "../comun/rifa";
import { enlaceBoleto, QrEnlace } from "../compra2026/caso-piezas";
import { RecordarEnBoleto } from "../compra2026/recordar";
import { useAlVolver } from "../cuenta/gustos-comun";
import { RegalosDeLaRifa } from "../cuenta/regalo-entradas";
import { copiarTexto, FichaNumero } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { cuentaRegresiva, ganadorDe } from "./comun/texto";

const ESTADO_BOLETO: Record<"en_venta" | "sorteo_pendiente" | "ganador" | "no_ganador", EstadoBoleto> = {
  en_venta: "vigente",
  sorteo_pendiente: "por-confirmar",
  ganador: "ganador",
  no_ganador: "no-ganador",
};

/** Con más boletos que estos, el resto de los números se abre con «Ver los N». */
const NUMEROS_A_LA_VISTA = 12;

export default function C10DetalleBoleto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { avisar } = useApp();
  const repo = useRepositorio();
  const abrirDocumento = useDocumento();
  const ahora = useAhora(1000);
  const carga = useCarga(
    async (r) => {
      const datos = await r.boleto(id);
      const mios = (await r.boletos().catch((): BoletoConRifa[] => [])).filter((b) => b.rifa.id === datos.rifa.id).map((b) => (b.boleto.id === datos.boleto.id ? datos : b));
      if (!mios.includes(datos)) mios.push(datos);
      mios.sort((a, b) => a.boleto.numero.localeCompare(b.boleto.numero));
      const ganador = mios.find((b) => b.boleto.estado === "ganador");
      const [linea, comprador, reclamo] = await Promise.all([
        r.lineaTiempo(datos.rifa.id).catch((): EventoLinea[] => []),
        r.sesion().catch(() => null),
        ganador ? r.reclamo(ganador.boleto.id).catch((): Reclamo | null => null) : Promise.resolve(null),
      ]);
      return { mios, rifa: datos.rifa, rifador: datos.rifador, linea, comprador, reclamo };
    },
    [id],
  );
  /* Si compró más de esta rifa y volvió, salen también los nuevos. */
  useAlVolver(() => void carga.refrescar());
  const permisoFotos = usePermiso("guardarFotos");
  const capturas = useRef<Record<string, ComponentRef<typeof View> | null>>({});
  const carrusel = useRef<FlatList<BoletoConRifa>>(null);
  const reducir = useReducirMovimiento();
  const ventana = useWindowDimensions();
  const [anchoMedido, setAncho] = useState(0);
  const ancho = anchoMedido || ventana.width;
  const [elegido, setElegido] = useState(id);
  const [todos, setTodos] = useState(false);
  const [hoja, setHoja] = useState<"cerrada" | "opciones" | "previa">("cerrada");
  const [avisoFotos, setAvisoFotos] = useState(false);
  const { top: arriba } = useSafeAreaInsets();
  const [qrGrande, setQrGrande] = useState(false);

  useAtrasAndroid(() => {
    if (qrGrande) {
      setQrGrande(false);
      return true;
    }
    return false;
  }, qrGrande);

  const volver = () => (router.canGoBack() ? router.back() : router.replace("/boletos"));

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Tu boleto" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado error icono="alerta" titulo="No pudimos abrir tu boleto" texto="Revisa tu conexión e intenta de nuevo." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <EsqueletoBoleto />
        )}
      </Pantalla>
    );
  }

  const { mios, rifa, rifador, linea, comprador } = carga.datos;
  const posicion = Math.max(0, mios.findIndex((b) => b.boleto.id === elegido));
  const boleto = (mios[posicion] as BoletoConRifa).boleto;
  const reclamo = boleto.estado === "ganador" ? carga.datos.reclamo : null;
  const varios = mios.length > 1;
  const visibles = todos || mios.length <= NUMEROS_A_LA_VISTA ? mios : mios.slice(0, NUMEROS_A_LA_VISTA);
  const elegir = (i: number) => {
    const b = mios[i];
    if (!b) return;
    setElegido(b.boleto.id);
    carrusel.current?.scrollToIndex({ index: i, animated: !reducir });
  };
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const cuenta = boleto.estado === "en_venta" || boleto.estado === "sorteo_pendiente" ? cuentaRegresiva(rifa, ahora) : null;
  const ganadorNumero = rifa.resultado ? ganadorDe(rifa, rifa.resultado) : null;
  const mensaje = `Mi boleto ${numero} de la rifa ${rifa.nombre}. Verifícalo con el código ${boleto.codigo}.`;

  const capturar = () => captureRef(capturas.current[boleto.id] as Parameters<typeof captureRef>[0], { format: "png", quality: 1, result: "tmpfile" });

  async function guardarEnFotos() {
    try {
      const uri = await capturar();
      await MediaLibrary.Asset.create(uri);
      setHoja("cerrada");
      avisar("Guardamos tu boleto en tus fotos.");
    } catch {
      setHoja("cerrada");
      setAvisoFotos(true);
    }
  }

  async function pedirGuardar() {
    setAvisoFotos(false);
    if (permisoFotos.estado === "concedido") return guardarEnFotos();
    if (permisoFotos.estado === "negado" || permisoFotos.estado === "bloqueado") {
      setHoja("cerrada");
      setAvisoFotos(true);
      return;
    }
    setHoja("previa");
  }

  async function permitirFotos() {
    const nuevo = await permisoFotos.solicitar();
    if (nuevo === "concedido") return guardarEnFotos();
    setHoja("cerrada");
    setAvisoFotos(true);
  }

  async function compartir() {
    setHoja("cerrada");
    try {
      const uri = await capturar();
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { dialogTitle: mensaje, mimeType: "image/png" });
        return;
      }
    } catch {
      /* Sin captura: se comparte el texto con el código. */
    }
    try {
      await Share.share({ message: mensaje });
    } catch {
      /* La persona cerró la hoja. */
    }
  }

  async function copiar() {
    setHoja("cerrada");
    if (await copiarTexto(boleto.codigo)) avisar("Código copiado");
  }

  const talon = ({ boleto: b }: BoletoConRifa) => (
    <View
      ref={(v) => {
        capturas.current[b.id] = v;
      }}
      collapsable={false}
      style={{ backgroundColor: claro.pagina }}
    >
      <Boleto
        rifa={rifa.nombre}
        numero={numeroBoleto(b.numero, rifa.cifras)}
        codigo={b.codigo}
        rifador={rifador.nombre}
        nivel={nivelDe(rifa)}
        sorteo={fecha(rifa.fechaSorteo)}
        sorteoAntes={rifa.cambioFecha ? fecha(rifa.cambioFecha.antes) : undefined}
        alCopiar={() => void copiar()}
        qr={<QrEnlace enlace={enlaceBoleto(b)} lado={96} blanco={0} etiqueta={`Código QR del boleto ${numeroBoleto(b.numero, rifa.cifras)}`} />}
        alAbrirQr={() => setQrGrande(true)}
        loteria={nombreLoteria(rifa.loteria)}
        valor={pesos(b.valor, b.moneda)}
        titular={b.titular}
        estado={ESTADO_BOLETO[b.estado]}
      />
    </View>
  );

  const pasos = pasosLinea({
    numero,
    compradoEn: boleto.compradoEn,
    rifa,
    rifador: rifador.nombre,
    estado: boleto.estado,
    linea,
    plazo: reclamo?.plazo,
    ganadorNumero,
  });

  const combo = esCombo(rifa);
  const enJuego = boleto.estado === "en_venta";
  const [titulo, texto] =
    boleto.estado === "ganador"
      ? [`Ganaste con el ${numero}`, reclamo && !premioRecibido(reclamo) ? (combo && reclamo.combo && reclamo.pasos.identidad === "hecho" ? `Has recibido ${reclamo.combo.entregados} de ${reclamo.combo.total} premios.` : avancePremio(reclamo) === "entregado" ? "Ya te lo entregaron. Falta tu declaración para cerrar." : `Reclama ${combo ? "tus premios" : "tu premio"} antes del ${fecha(reclamo.plazo)}.`) : combo ? "Guardamos tu boleto y las actas de la entrega." : "Guardamos tu boleto y el acta de la entrega."]
      : boleto.estado === "no_ganador"
        ? [ganadorNumero ? `Ganó el ${ganadorNumero}` : "Esta vez no ganaste", "Guardamos tu boleto y la evidencia del sorteo."]
        : enJuego
          ? [cuenta?.texto ?? "En juego", `El sorteo es el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Te avisamos apenas salga.`]
          : ["Confirmando el resultado", "Comparamos el premio mayor en dos fuentes antes de publicarlo."];
  const avance = avancePremio(reclamo);
  const pideReclamo = boleto.estado === "ganador" && reclamo && !premioRecibido(reclamo);
  const verificar = () => router.push(`/verificar/${boleto.codigo}`);

  return (
    <Pantalla sinZonaInferior>
      <Cabecera
        titulo="Tu boleto"
        onAtras={volver}
        acciones={<BotonIcono variante="relleno" icono="mas-opciones" etiqueta="Guardar o compartir" onPress={() => setHoja("opciones")} />}
      />
      <Desplazable>
        {avisoFotos ? (
          <Aviso>
            <Texto>Para guardar tu boleto, permite el acceso a tus fotos en los ajustes del teléfono.</Texto>
            <Enlace onPress={abrirAjustesTelefono}>Abrir ajustes del teléfono</Enlace>
          </Aviso>
        ) : null}

        <CambioDeFecha rifa={rifa} conBoleto />

        {varios ? (
          <View style={{ gap: espacio[3] }}>
            <View style={{ marginHorizontal: -margen }} onLayout={(e) => setAncho(Math.round(e.nativeEvent.layout.width))}>
              <FlatList
                key={`${ancho}-${mios.length}`}
                ref={carrusel}
                testID="mis-boletos"
                data={mios}
                extraData={elegido}
                keyExtractor={(b) => b.boleto.id}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                initialScrollIndex={posicion}
                initialNumToRender={2}
                windowSize={3}
                getItemLayout={(_, i) => ({ length: ancho, offset: ancho * i, index: i })}
                onMomentumScrollEnd={(e) => {
                  const b = mios[Math.round(e.nativeEvent.contentOffset.x / Math.max(1, ancho))];
                  if (b) setElegido(b.boleto.id);
                }}
                renderItem={({ item }) => <View style={{ width: ancho, paddingHorizontal: margen, paddingBottom: espacio[6] }}>{talon(item)}</View>}
              />
            </View>
            <Texto nivel="h3" accessibilityLiveRegion="polite">{`Boleto ${posicion + 1} de ${mios.length}`}</Texto>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2] }}>
              {visibles.map((b, i) => {
                const n = numeroBoleto(b.boleto.numero, rifa.cifras);
                return (
                  <FichaNumero
                    key={b.boleto.id}
                    numero={n}
                    tono={b.boleto.estado === "ganador" ? "ganador" : i === posicion ? "normal" : "claro"}
                    elegido={i === posicion}
                    etiqueta={`Ver el boleto ${n}`}
                    onPress={() => elegir(i)}
                  />
                );
              })}
              {visibles.length < mios.length ? <Enlace onPress={() => setTodos(true)}>{`Ver los ${mios.length}`}</Enlace> : null}
            </View>
          </View>
        ) : (
          mios.map((b) => <View key={b.boleto.id}>{talon(b)}</View>)
        )}

        <View style={{ gap: espacio[1] }} accessibilityLiveRegion="polite" accessible accessibilityLabel={`${cuenta?.hablado ?? titulo}. ${texto}`}>
          <Texto nivel="h2">{titulo}</Texto>
          <Texto>{texto}</Texto>
        </View>

        <Datos
          pares={[
            { rotulo: "Titular", valor: comprador ? `${comprador.nombre} ${comprador.apellido}` : boleto.titular },
            ...(comprador ? [{ rotulo: "Documento", valor: `C.C. *${comprador.documentoTerminaEn}` }] : []),
            { rotulo: "Comprado el", valor: fecha(boleto.compradoEn) },
            { rotulo: "Pagaste", valor: pesos(boleto.valor, boleto.moneda) },
          ]}
        />

        {rifa.resultado ? null : <AsiSaleElGanador rifa={rifa} />}
        {enJuego ? <RecordarEnBoleto rifaId={rifa.id} /> : null}

        <RegalosDeLaRifa rifaId={rifa.id} />

        <Seccion titulo="Cómo va la rifa">
          <Tarjeta>
            <Pasos pasos={pasos} />
          </Tarjeta>
        </Seccion>

        <Seccion titulo="La rifa">
          <Datos
            pares={[
              { rotulo: "Rifador", valor: rifador.nombre },
              { rotulo: "Premio", valor: pesos(rifa.valorPremio, rifa.moneda) },
              { rotulo: "Boletos", valor: miles(rifa.cantidadBoletos) },
              { rotulo: "Precio del boleto", valor: pesos(rifa.precioBoleto, rifa.moneda) },
            ]}
          />
          <SelloGarantias nivel={nivelDe(rifa)} resolucion={autorizacionDe(rifa)} onPress={() => router.push(`/rifa/${rifa.id}/garantias`)} />
        </Seccion>

        <Enlaces>
          <Enlace onPress={() => router.push(`/rifa/${rifa.id}`)}>Ver la rifa</Enlace>
          <Enlace onPress={() => router.push(`/canal/canal-${rifa.id}`)}>Canal de la rifa</Enlace>
          <Enlace onPress={() => router.push({ pathname: "/reclamo/nuevo", params: { boletoId: boleto.id } })}>Tengo un problema</Enlace>
        </Enlaces>
        <LineaResponsable />
      </Desplazable>

      <Dock>
        {pideReclamo ? (
          <Boton onPress={() => router.push(`/premio/${boleto.id}`)}>{combo ? (avance === "por_reclamar" ? "Reclamar mis premios" : "Ver mis premios") : avance === "por_reclamar" ? "Reclamar mi premio" : "Ver mi premio"}</Boton>
        ) : boleto.estado === "no_ganador" || boleto.estado === "sorteo_pendiente" ? (
          <Boton onPress={() => router.push(`/rifa/${rifa.id}/resultado`)}>{boleto.estado === "no_ganador" ? "Ver el resultado" : "Ver cómo va"}</Boton>
        ) : (
          <Boton onPress={() => void compartir()}>Compartir boleto</Boton>
        )}
        <Boton variante="secundario" onPress={verificar}>
          Verificar
        </Boton>
      </Dock>

      <Hoja visible={hoja === "opciones"} onCerrar={() => setHoja("cerrada")} titulo={`Boleto ${numero}`}>
        <Grupo>
          <Fila icono="descargar" titulo="Guardar la imagen" detalle="En tus fotos" onPress={() => void pedirGuardar()} />
          {repo.modo === "api" ? (
            <Fila
              icono="documento"
              titulo="Guardar en PDF"
              detalle="El comprobante de tu boleto"
              onPress={() => {
                setHoja("cerrada");
                void abrirDocumento(`/boletos/${encodeURIComponent(boleto.id)}/comprobante.pdf`);
              }}
            />
          ) : null}
          <Fila icono="compartir" titulo="Compartir" onPress={() => void compartir()} />
          <Fila icono="copiar" titulo="Copiar el código" detalle={boleto.codigo} sinFlecha onPress={() => void copiar()} linea={false} />
        </Grupo>
      </Hoja>

      <Hoja visible={hoja === "previa"} onCerrar={() => setHoja("cerrada")} titulo="Guardar la imagen">
        <View style={{ marginHorizontal: -margen }}>
          <PermisoPrevio
            forma="fotos"
            titulo="Guarda tu boleto en tus fotos"
            texto="Necesitamos permiso para guardar la imagen de tu boleto en tus fotos. Solo guardamos esa imagen."
            boton="Continuar"
            onPermitir={() => void permitirFotos()}
            onAhoraNo={() => setHoja("cerrada")}
          />
        </View>
      </Hoja>

      <ModalCapa visible={qrGrande} animationType="fade" onRequestClose={() => setQrGrande(false)}>
        <View style={{ flex: 1, backgroundColor: color.lienzo, paddingHorizontal: margen, paddingTop: arriba + espacio[2], paddingBottom: margen }}>
          <View style={{ alignItems: "flex-end" }}>
            <BotonIcono variante="relleno" icono="cerrar" etiqueta="Cerrar" onPress={() => setQrGrande(false)} />
          </View>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: espacio[4] }}>
            <Texto nivel="display" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 92, lineHeight: 96, letterSpacing: -4 }}>
              {numero}
            </Texto>
            <View style={{ padding: espacio[2], borderWidth: 1, borderColor: color.borde, borderRadius: 20 }}>
              <QrEnlace enlace={enlaceBoleto(boleto)} lado={272} etiqueta={`Código QR del boleto ${numero}`} />
            </View>
            <View style={{ alignItems: "center", gap: espacio[1] }}>
              <Texto nivel="h2" alineacion="center">
                {boleto.codigo}
              </Texto>
              <Texto nivel="pie" tono="2" alineacion="center">
                Cualquiera puede comprobarlo, sin cuenta.
              </Texto>
            </View>
          </View>
        </View>
      </ModalCapa>
    </Pantalla>
  );
}

/** Línea de tiempo de C10: Compra, Cierre de ventas, Sorteo, Resultado y Entrega del premio. */
export function pasosLinea(d: {
  numero: string;
  compradoEn: string;
  rifa: { id: string; estado: string; cierreVentas: string; fechaSorteo: string; loteria: string; vendidos: number; cantidadBoletos: number; resultado?: { premioMayor: string; serie?: string } };
  rifador: string;
  estado: "en_venta" | "sorteo_pendiente" | "ganador" | "no_ganador";
  linea: EventoLinea[];
  plazo?: string;
  ganadorNumero: string | null;
}): PasoVisual[] {
  const { rifa } = d;
  const hecho = (titulo: string) => d.linea.find((e) => e.titulo === titulo)?.hecho ?? false;
  const cierreHecho = rifa.estado !== "en_venta" || hecho("Cierre de ventas");
  const sorteoHecho = rifa.estado === "sorteada" || hecho("Sorteo");
  const resultadoHecho = Boolean(rifa.resultado);
  const entregado = hecho("Entrega del premio");
  const r = rifa.resultado;
  const lista: { titulo: string; hecho: boolean; texto: string; accion?: PasoVisual["accion"] }[] = [
    { titulo: "Compra", hecho: true, texto: `Compraste el ${d.numero} el ${fecha(d.compradoEn)}.` },
    {
      titulo: "Cierre de ventas",
      hecho: cierreHecho,
      texto: !cierreHecho
        ? `Ventas abiertas hasta el ${fechaHora(rifa.cierreVentas)}.`
        : rifa.vendidos >= rifa.cantidadBoletos
          ? `Se vendieron los ${miles(rifa.cantidadBoletos)} boletos.`
          : `Ventas cerradas · ${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos.`,
      accion: !cierreHecho ? (
        <View style={{ marginTop: espacio[2] }}>
          <Progreso valor={(rifa.vendidos * 100) / rifa.cantidadBoletos} fina izquierda={`${textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos)} vendido`} derecha={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`} />
        </View>
      ) : undefined,
    },
    { titulo: "Sorteo", hecho: sorteoHecho, texto: `${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}.` },
    {
      titulo: "Resultado",
      hecho: resultadoHecho,
      texto: r && d.ganadorNumero
        ? `${rifa.loteria ? `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ""}. ` : ""}Ganó el ${d.ganadorNumero}.`
        : "Lo publicamos aquí cuando lo confirmemos en dos fuentes.",
    },
    {
      titulo: "Entrega del premio",
      hecho: entregado,
      texto:
        d.estado === "ganador"
          ? entregado
            ? "Recibiste tu premio."
            : d.plazo
              ? `Reclama tu premio antes del ${fecha(d.plazo)}.`
              : "Reclama tu premio."
          : resultadoHecho
            ? entregado
              ? "Entregado a la persona ganadora"
              : "En coordinación"
            : `La coordina ${d.rifador} con la persona ganadora.`,
    },
  ];
  const actual = lista.findIndex((p) => !p.hecho);
  return lista.map((p, i) => ({
    titulo: p.titulo,
    estado: p.hecho ? "hecho" : i === actual ? "actual" : "pendiente",
    texto: p.texto,
    accion: p.accion,
  }));
}

function EsqueletoBoleto() {
  return (
    <View style={{ paddingHorizontal: margen, gap: espacio[4], paddingTop: espacio[2] }} accessible accessibilityLabel="Cargando tu boleto">
      <Esqueleto alto={440} />
      <Esqueleto alto={24} ancho={160} />
      <Esqueleto alto={16} ancho="80%" />
    </View>
  );
}
