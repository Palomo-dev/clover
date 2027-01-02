/**
 * C11 · Resultado del sorteo. Si alguno de los números ganó, el número ganador con el premio mayor
 * y la serie, cómo sale de ahí (`reglaSorteo` y `numeroGanador`) y la evidencia del resultado oficial.
 * La ruta es de la rifa (`/rifa/[id]/resultado`).
 */
import { type Boleto, type Rifa, type ResultadoSorteo, ErrorDatos, avancePremio, esCombo, fecha, fechaHora, hora, miles, nombreLoteria, numeroBoleto, reglaSorteo } from "@clover/datos-compradores";
import { Bloque, CifraMonumental, Logo, useReducirMovimiento } from "@clover/ui-movil";
import { movimiento } from "@clover/tokens";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Linking, ScrollView, Share, View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useCarga } from "@/datos/repositorio";
import { useAlVolver } from "../cuenta/gustos-comun";
import { useApp } from "@/estado/app";
import {
  Boton,
  BotonIcono,
  Cabecera,
  Datos,
  Desplazable,
  Dock,
  Enlace,
  Esqueleto,
  Estado,
  Etiqueta,
  Hoja,
  LineaResponsable,
  Pantalla,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  useHuecoInferior,
} from "@/locales";
import { claro, color, espacio, margen } from "@/tema";
import { CifrasPremio, FilaDeRifa } from "../comun/rifa";
import { GanasteElCombo } from "../compra2026/ganador-combo";
import { BotonRecordar } from "../compra2026/recordar";
import { FichaNumero, ListaDatos, TextoPartes } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { comoSeEligio, ganadorDe } from "./comun/texto";

export default function C11Resultado() {
  /* `?boleto=`: se llegó desde un boleto; se mira ese aunque no venga en la lista. */
  const { id, boleto: desde } = useLocalSearchParams<{ id: string; boleto?: string }>();
  const { avisar } = useApp();
  const abrirDocumento = useDocumento();
  const [evidencia, setEvidencia] = useState(false);
  const ahora = useAhora(60000);
  const carga = useCarga(
    async (r) => {
      const [{ rifa, rifador }, boletos, resultado] = await Promise.all([
        r.rifa(id),
        r.boletos().catch(() => []),
        r.resultado(id).catch((e: unknown) => {
          if (e instanceof ErrorDatos && e.codigo === "no_encontrado") return null;
          throw e;
        }),
      ]);
      const mios = boletos.filter((b) => b.rifa.id === id).map((b) => b.boleto);
      if (desde && !mios.some((b) => b.id === desde)) {
        const este = await r.boleto(desde).catch(() => null);
        if (este?.rifa.id === id) mios.push(este.boleto);
      }
      const premiado = mios.find((b) => b.estado === "ganador");
      const reclamo = premiado ? await r.reclamo(premiado.id).catch(() => null) : null;
      const recordatorio = resultado?.sinVender ? (await r.sorteo(id).catch(() => null))?.recordatorio : undefined;
      return { rifa, rifador, mios, resultado, reclamo, recordatorio };
    },
    [id, desde],
  );
  /* Al volver del premio, el reclamo ya pudo avanzar. */
  useAlVolver(() => void carga.refrescar());
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/boletos"));
  const aBoletos = () => router.navigate("/boletos");

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Resultado del sorteo" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado error icono="alerta" titulo="No pudimos cargar el resultado" texto="Revisa tu conexión e intenta de nuevo." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }} accessible accessibilityLabel="Cargando el resultado">
            <Esqueleto alto={72} />
            <Esqueleto alto={136} />
            <Esqueleto alto={200} />
          </View>
        )}
      </Pantalla>
    );
  }

  const { rifa, rifador, mios, resultado, reclamo, recordatorio } = carga.datos;

  /* Con número al azar el resultado, su prueba y la nueva fecha están en la pantalla del sorteo. */
  if (!rifa.loteria) return <Redirect href={`/rifa/${rifa.id}/sorteo`} />;

  if (!resultado) {
    const yaSeJugo = ahora.getTime() >= Date.parse(rifa.fechaSorteo);
    return (
      <Pantalla>
        <Cabecera titulo="Resultado del sorteo" onAtras={volver} />
        <Desplazable>
          <Estado
            icono="sorteo"
            titulo={yaSeJugo ? "Estamos confirmando el resultado" : "El sorteo aún no se juega"}
            texto={
              !rifa.loteria
                ? yaSeJugo
                  ? `El número al azar se pidió el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Suele tardar menos de 1 hora y te avisamos apenas esté.`
                  : `El número al azar se pide en vivo el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Te avisamos apenas tengamos el resultado.`
                : yaSeJugo
                ? `La ${nombreLoteria(rifa.loteria)} jugó su sorteo el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Comparamos el premio mayor en dos fuentes antes de publicarlo. Suele tardar menos de 1 hora y te avisamos apenas esté.`
                : `La ${nombreLoteria(rifa.loteria)} juega su sorteo el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Te avisamos apenas tengamos el resultado.`
            }
            accionSecundaria={{ texto: "Volver a mis boletos", onPress: aBoletos }}
          />
        </Desplazable>
      </Pantalla>
    );
  }

  const ganador = ganadorDe(rifa, resultado);
  const num = (n: string) => numeroBoleto(n, rifa.cifras);
  const ordenados: Boleto[] = [...mios].sort((a, b) => (num(a.numero) === ganador ? -1 : num(b.numero) === ganador ? 1 : a.numero.localeCompare(b.numero)));
  const ganadorMio = ordenados.find((b) => num(b.numero) === ganador);
  const gane = Boolean(ganadorMio);
  // El número que salió no se vendió: nadie ganó y los boletos siguen en juego.
  const sinVender = resultado.sinVender;
  const hayFecha = Boolean(sinVender?.nuevaFecha && Date.parse(sinVender.nuevaFecha) > ahora.getTime());
  const primero = ordenados[0];

  const contenido = (
    <>
      <FilaDeRifa
        rifa={rifa}
        detalle={rifador.nombre}
        onPress={() => router.push(`/rifa/${rifa.id}`)}
        derecha={
          gane ? (
            <Etiqueta tono="ganador" icono="ganador">
              Ganador
            </Etiqueta>
          ) : undefined
        }
      />

      <NumeroGanador rifa={rifa} resultado={resultado} ganador={ganador} onEvidencia={() => setEvidencia(true)} />

      <Seccion titulo="Cómo se eligió">
        {comoSeEligio(rifa, resultado).map((p, i) => (
          <TextoPartes key={i} partes={p} />
        ))}
        <Datos
          pares={[
            { rotulo: "Se jugó el", valor: fecha(resultado.fechaSorteo) },
            { rotulo: "Confirmado", valor: fechaHora(resultado.confirmadoEn) },
            ...(sinVender ? [{ rotulo: "Nueva fecha", valor: hayFecha && sinVender.nuevaFecha ? fechaHora(sinVender.nuevaFecha) : "Por definir" }] : []),
          ]}
        />
      </Seccion>

      {ordenados.length > 1 ? (
        <Seccion titulo="Tus números en esta rifa">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {ordenados.map((b) => (
              <FichaNumero key={b.id} numero={num(b.numero)} tono={num(b.numero) === ganador ? "ganador" : sinVender ? undefined : "apagado"} onPress={() => router.push(`/boleto/${b.id}`)} />
            ))}
          </View>
        </Seccion>
      ) : null}

      {!gane && !sinVender ? (
        <Texto tono="2">{`Gracias por participar. ${rifador.nombre} coordina la entrega con quien ganó; cuando la registre, la verás en tu boleto.`}</Texto>
      ) : null}
      <LineaResponsable />
    </>
  );

  const hojaEvidencia = (
    <Hoja visible={evidencia} onCerrar={() => setEvidencia(false)} titulo="Resultado oficial">
      <View style={{ gap: 2 }}>
        <Texto nivel="h3">{nombreLoteria(resultado.loteria)}</Texto>
        <Texto nivel="pie" tono="2">{`Sorteo del ${fechaHora(resultado.fechaSorteo)}`}</Texto>
      </View>
      <ListaDatos
        filas={[
          { rotulo: resultado.loteria ? "Premio mayor" : "Número al azar", valor: resultado.serie ? `${resultado.premioMayor} · Serie ${resultado.serie}` : resultado.premioMayor },
          ...resultado.fuentes.map((f) => ({ rotulo: f.rotulo, valor: f.valor })),
          { rotulo: "Confirmado por Clover", valor: fechaHora(resultado.confirmadoEn) },
        ]}
      />
      <Boton
        bloque
        icono="documento"
        onPress={() => void abrirDocumento(`/rifas/${encodeURIComponent(rifa.id)}/acta-resultado.pdf`)}
      >
        Ver el acta del sorteo
      </Boton>
      {resultado.resultadosUrl ? (
        <Enlace centrado onPress={() => void Linking.openURL(resultado.resultadosUrl ?? "").catch(() => avisar("No pudimos abrir el enlace.", "falla"))}>
          Ver en la lotería
        </Enlace>
      ) : null}
    </Hoja>
  );

  if (ganadorMio && esCombo(rifa)) return <GanasteElCombo rifa={rifa} boletoId={ganadorMio.id} numero={ganador} reclamo={reclamo} resultado={resultado} onAtras={volver} />;

  if (ganadorMio) {
    const avance = avancePremio(reclamo);
    return (
      <Pantalla sinZonaInferior style={{ backgroundColor: color.protagonista }}>
        <Cabecera
          titulo="Resultado del sorteo"
          onAtras={volver}
          acciones={
            <BotonIcono
              variante="relleno"
              icono="compartir"
              etiqueta="Compartir que ganaste"
              onPress={() => void Share.share({ message: `¡Gané ${rifa.nombre} en Clover con el ${ganador}!` }).catch(() => undefined)}
            />
          }
        />
        <PanelGanador ganador={ganador}>{contenido}</PanelGanador>
        <Dock nota={avance === "entregado" ? "Ya te lo entregaron. Guardamos el acta de la entrega." : reclamo ? `Tienes hasta el ${fecha(reclamo.plazo)} para empezar. Reclamar no tiene costo.` : "Reclamar no tiene costo."}>
          <Boton onPress={() => router.push(`/premio/${ganadorMio.id}`)}>{avance === "por_reclamar" ? "Reclamar mi premio" : "Ver mi premio"}</Boton>
        </Dock>
        {hojaEvidencia}
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Resultado del sorteo" onAtras={volver} />
      <Desplazable>
        <TituloGrande
          detalle={
            sinVender
              ? `El ${ganador} no se vendió. ${ordenados.length > 1 ? "Tus boletos siguen participando." : primero ? "Tu boleto sigue participando." : "Los boletos vendidos siguen participando."} ${hayFecha && sinVender.nuevaFecha ? `Se sortea de nuevo el ${fecha(sinVender.nuevaFecha)}.` : "Se fija una nueva fecha y te avisamos."}`
            : ordenados.length > 1
              ? `Ninguno de tus ${ordenados.length} boletos coincide. Ganó el ${ganador}.`
              : primero
                ? `Tu boleto fue el ${num(primero.numero)}. Ganó el ${ganador}.`
                : `Ganó el ${ganador}.`
          }
        >
          {sinVender ? "No hubo ganador en este intento" : primero ? "Esta vez no ganaste" : "Ya hay número ganador"}
        </TituloGrande>
        {contenido}
      </Desplazable>
      <Dock>
        {sinVender ? (
          <BotonRecordar rifaId={rifa.id} nuevaFecha={!hayFecha} inicial={recordatorio} />
        ) : (
        <Boton onPress={() => (primero ? router.push(`/boleto/${primero.id}`) : aBoletos())}>{primero ? "Ver mi boleto" : "Ir a mis boletos"}</Boton>
        )}
      </Dock>
      {hojaEvidencia}
    </Pantalla>
  );
}

/** Quien gana ve la pantalla en Trébol: el símbolo gira una sola vez y el número llena el ancho. */
function PanelGanador({ ganador, children }: { ganador: string; children: ReactNode }) {
  const hueco = useHuecoInferior();
  const reducir = useReducirMovimiento();
  const [giro] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reducir) return;
    Animated.timing(giro, { toValue: 1, duration: movimiento.giro.duracionMs, easing: Easing.bezier(...movimiento.giro.curva), useNativeDriver: true }).start();
  }, [giro, reducir]);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
      <Bloque tono="trebol" aSangre style={{ alignItems: "center", paddingBottom: espacio[8], gap: espacio[2] }}>
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`¡Ganaste! Tu boleto ${ganador} coincide con el número ganador`} style={{ alignSelf: "stretch", alignItems: "center", gap: espacio[2] }}>
          <Animated.View style={{ transform: [{ rotate: reducir ? "0deg" : giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${movimiento.giro.anguloGrados}deg`] }) }] }}>
            <Logo variante="appicon_1024_negativo" alto={64} />
          </Animated.View>
          <Texto nivel="h1" alineacion="center" style={{ fontSize: 40, lineHeight: 44 }}>
            ¡Ganaste!
          </Texto>
          <CifraMonumental tamano="numero" valor={ganador} style={{ alignItems: "center" }} />
          <Texto nivel="cuerpoFuerte" alineacion="center">
            Tu boleto coincide con el número ganador
          </Texto>
        </View>
      </Bloque>
      <View
        style={{
          flexGrow: 1,
          marginTop: -espacio[5],
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          backgroundColor: claro.pagina,
          padding: margen,
          paddingBottom: hueco + espacio[6],
          gap: espacio[6],
        }}
      >
        {children}
      </View>
    </ScrollView>
  );
}

/** El número ganador y las cifras del premio mayor que lo definen. */
function NumeroGanador({ rifa, resultado, ganador, onEvidencia }: { rifa: Rifa; resultado: ResultadoSorteo; ganador: string; onEvidencia: () => void }) {
  const regla = reglaSorteo(rifa.cantidadBoletos);
  const cuentan = regla.cifrasQueCuentan;
  // Con serie, las cifras que cuentan salen de la serie y el premio mayor escritos juntos.
  const cifras = [...(regla.usaSerie ? `${resultado.serie ?? ""}${resultado.premioMayor}` : resultado.premioMayor)];
  const muchas = cifras.length > 4;
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[2] }}>
        <Texto nivel="h3">{resultado.sinVender ? "Número sorteado" : "Número ganador"}</Texto>
        <Etiqueta tono="activa">{nombreLoteria(resultado.loteria)}</Etiqueta>
      </View>
      <View style={{ flexDirection: muchas ? "column" : "row", alignItems: muchas ? "flex-start" : "center", justifyContent: "space-between", gap: espacio[3] }}>
        <Texto nivel="display" style={{ fontSize: 40, lineHeight: 44 }}>
          {ganador}
        </Texto>
        <CifrasPremio chicas cifras={cifras} cuentan={cuentan} etiqueta={`${resultado.loteria ? "Premio mayor" : "Número al azar"} ${resultado.premioMayor}. Cuentan las ${cuentan} últimas cifras`} />
      </View>
      <Texto nivel="pie" tono="2">
        {`${resultado.loteria ? "Premio mayor" : "Número al azar"} ${resultado.premioMayor}${resultado.serie ? ` · Serie ${resultado.serie}` : ""}. ${cuentan === 1 ? "Cuenta la última cifra" : `Cuentan las ${miles(cuentan)} últimas cifras`}.`}
      </Texto>
      <Boton bloque variante="secundario" icono="verificado" onPress={onEvidencia}>
        Ver la evidencia
      </Boton>
    </Tarjeta>
  );
}
