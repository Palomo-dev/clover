/**
 * C11 · Resultado del sorteo. Si alguno de los números ganó, el número ganador con el premio mayor
 * y la serie, cómo sale de ahí (`reglaSorteo` y `numeroGanador`) y la evidencia del resultado oficial.
 * La ruta es de la rifa (`/rifa/[id]/resultado`).
 */
import { type Boleto, type ResultadoSorteo, ErrorDatos, fecha, fechaHora, hora, nombreLoteria, numeroBoleto } from "@clover/datos-compradores";
import { movimiento } from "@clover/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Cabecera, Desplazable, Esqueleto, Estado, Etiqueta, Hoja, Logo, Pantalla, PieFijo, Seccion, Texto, useTema } from "@/locales";
import { color, esquina, espacio, fuente, margen } from "@/tema";
import { CeldaNumero, ListaDatos, MarcadorPremio, TextoPartes, abrirDocumento } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { comoSeEligio, ganadorDe, premioMarcado } from "./comun/texto";

export default function C11Resultado() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { avisar } = useApp();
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
      const premiado = mios.find((b) => b.estado === "ganador");
      const reclamo = premiado ? await r.reclamo(premiado.id).catch(() => null) : null;
      return { rifa, rifador, mios, resultado, reclamo };
    },
    [id],
  );
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/boletos"));
  const aBoletos = () => router.navigate("/boletos");

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Resultado del sorteo" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar el resultado" texto="Revisa tu conexión e intenta de nuevo." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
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

  const { rifa, rifador, mios, resultado, reclamo } = carga.datos;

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
              yaSeJugo
                ? `La ${nombreLoteria(rifa.loteria)} jugó su sorteo el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Comparamos el premio mayor en dos fuentes oficiales antes de publicarlo. Suele tardar menos de 1 hora y te avisamos apenas esté.`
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
  const gane = ordenados.some((b) => num(b.numero) === ganador);
  const ganadorMio = ordenados.find((b) => num(b.numero) === ganador);

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Resultado del sorteo" onAtras={volver} />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
        <FilaRifa nombre={rifa.nombre} rifador={rifador.nombre} gane={gane} />

        <Revelado gane={gane} ganador={ganador} mios={ordenados.map((b) => num(b.numero))} />

        <NumeroGanador ganador={ganador} partes={premioMarcado(rifa, resultado)} gane={gane} />

        <Seccion titulo="Cómo se eligió">
          {comoSeEligio(rifa, resultado).map((p, i) => (
            <TextoPartes key={i} partes={p} />
          ))}
        </Seccion>

        <Seccion titulo="Resultado oficial">
          <Evidencia rifa={rifa} resultado={resultado} />
          {gane ? (
            <Boton bloque variante="secundario" onPress={() => setEvidencia(true)}>
              Ver la evidencia
            </Boton>
          ) : null}
        </Seccion>

        {ordenados.length > 0 ? (
          <Seccion titulo="Tus números en esta rifa">
            <View style={{ gap: espacio[2] }}>
              {ordenados.map((b) => {
                const esGanador = num(b.numero) === ganador;
                return (
                  <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
                    <CeldaNumero numero={num(b.numero)} estado={esGanador ? "ganador" : "no_ganador"} />
                    <Etiqueta tono={esGanador ? "ganador" : "neutra"} icono={esGanador ? "ganador" : undefined}>
                      {esGanador ? "Ganador" : "No ganador"}
                    </Etiqueta>
                  </View>
                );
              })}
            </View>
          </Seccion>
        ) : null}

        {!gane ? (
          <Texto tono="2">{`Gracias por participar. ${rifador.nombre} coordina la entrega con la persona ganadora; cuando la registre, la verás en tu boleto.`}</Texto>
        ) : null}
      </Desplazable>

      <PieFijo enPestanas style={{ paddingBottom: espacio[3] }}>
        {gane && ganadorMio ? (
          <>
            <Boton bloque onPress={() => router.push(`/premio/${ganadorMio.id}`)}>
              Reclamar mi premio
            </Boton>
            <Texto nivel="pie" tono="2" alineacion="center">
              {reclamo ? `Tienes hasta el ${fecha(reclamo.plazo)} para empezar. Reclamar no tiene costo.` : "Reclamar no tiene costo."}
            </Texto>
          </>
        ) : (
          <>
            <Boton bloque onPress={() => setEvidencia(true)}>
              Ver la evidencia
            </Boton>
            <Boton bloque variante="texto" onPress={aBoletos}>
              Volver a mis boletos
            </Boton>
          </>
        )}
      </PieFijo>

      <Hoja visible={evidencia} onCerrar={() => setEvidencia(false)} titulo="Evidencia del resultado">
        <MarcadorPremio alto={220} icono="sorteo" nota="PUBLICACIÓN OFICIAL" etiqueta={`Publicación oficial de la ${nombreLoteria(rifa.loteria)}`} />
        <ListaDatos filas={resultado.fuentes.map((f) => ({ rotulo: f.rotulo, valor: f.valor }))} />
        <Boton
          bloque
          variante="secundario"
          icono="documento"
          onPress={() => {
            void abrirDocumento(resultado.acta).then((ok) => !ok && avisar("El visor de documentos todavía no está disponible."));
          }}
        >
          Ver el acta del sorteo (PDF)
        </Boton>
        <Boton
          variante="texto"
          iconoFinal="enlace"
          onPress={() => avisar("El navegador integrado todavía no está disponible.")}
        >
          Abrir el sitio de la lotería
        </Boton>
      </Hoja>
    </Pantalla>
  );
}

function FilaRifa({ nombre, rifador, gane }: { nombre: string; rifador: string; gane: boolean }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], backgroundColor: tema.superficie, ...esquina.m }} accessible accessibilityLabel={`${nombre}, ${rifador}, ${gane ? "ganador" : "no ganador"}`}>
      <MarcadorPremio tamano={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{nombre}</Texto>
        <Texto nivel="pie" tono="2">
          {rifador}
        </Texto>
        <Etiqueta tono={gane ? "ganador" : "neutra"} icono={gane ? "ganador" : undefined}>
          {gane ? "Ganador" : "No ganador"}
        </Etiqueta>
      </View>
    </View>
  );
}

/** Revelado: símbolo que gira 12° una sola vez (sin giro con «reducir movimiento»). */
function Revelado({ gane, ganador, mios }: { gane: boolean; ganador: string; mios: string[] }) {
  const [giro] = useState(() => new Animated.Value(0));
  const [reducido, setReducido] = useState(false);
  useEffect(() => {
    if (!gane) return;
    let vivo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((r) => {
      if (!vivo) return;
      setReducido(r);
      if (!r) {
        Animated.timing(giro, {
          toValue: 1,
          duration: movimiento.giro.duracionMs,
          easing: Easing.bezier(...movimiento.giro.curva),
          useNativeDriver: true,
        }).start();
      }
    });
    return () => {
      vivo = false;
    };
  }, [gane, giro]);

  const otros = mios.filter((n) => n !== ganador);
  if (gane) {
    const titulo = mios.length > 1 ? `Ganaste con el ${ganador}` : "Ganaste";
    return (
      <View style={{ alignItems: "center", gap: espacio[2] }} accessibilityLiveRegion="polite">
        <Animated.View
          style={{ transform: [{ rotate: reducido ? "0deg" : giro.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${movimiento.giro.anguloGrados}deg`] }) }] }}
        >
          <Logo nombre="simbolo_positivo_sinfondo" ancho={40} />
        </Animated.View>
        <Texto nivel="h1" alineacion="center">
          {titulo}
        </Texto>
        <Texto alineacion="center">
          Tu boleto <Texto nivel="dato">{ganador}</Texto> coincide con el número ganador.
        </Texto>
      </View>
    );
  }
  return (
    <View style={{ gap: espacio[2] }} accessibilityLiveRegion="polite">
      <Texto nivel="h2">Esta vez no ganaste</Texto>
      {otros.length > 1 ? (
        <Texto>
          El número ganador es el <Texto nivel="dato">{ganador}</Texto>. {`Ninguno de tus ${otros.length} boletos coincide.`}
        </Texto>
      ) : (
        <Texto>
          El número ganador es el <Texto nivel="dato">{ganador}</Texto>.
          {otros[0] ? (
            <>
              {" "}
              Tu boleto <Texto nivel="dato">{otros[0]}</Texto> no coincide.
            </>
          ) : null}
        </Texto>
      )}
    </View>
  );
}

/** Número ganador destacado (nuevo): gris 50, el número en mono 64 y las cifras que cuentan en píldora. */
function NumeroGanador({ ganador, partes, gane }: { ganador: string; partes: { texto: string; marcado?: boolean }[]; gane: boolean }) {
  const tamano = ganador.length <= 4 ? 64 : ganador.length === 5 ? 56 : 44;
  return (
    <View
      style={{ backgroundColor: color.neutro[50], paddingVertical: espacio[5], paddingHorizontal: espacio[4], alignItems: "center", gap: espacio[1], ...esquina.m }}
      accessible
      accessibilityLabel={`Número ganador ${ganador}. ${partes.map((p) => p.texto).join("")}`}
    >
      <Texto nivel="rotulo" tono="2">
        Número ganador
      </Texto>
      <Texto style={{ fontFamily: fuente.mono, fontWeight: "500", fontSize: tamano, lineHeight: tamano, color: color.tinta }}>{ganador}</Texto>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
        {partes.map((p, i) =>
          p.marcado ? (
            <View key={i} style={{ backgroundColor: gane ? color.verdeTrebol : color.neutro[200], paddingHorizontal: 4, borderRadius: 4 }}>
              <Texto nivel="dato" style={{ color: color.tinta }}>
                {p.texto}
              </Texto>
            </View>
          ) : (
            <Texto key={i} nivel="dato">
              {p.texto}
            </Texto>
          ),
        )}
      </View>
    </View>
  );
}

/** Bloque de evidencia (nuevo): publicación oficial, datos del sorteo y hora de confirmación. */
function Evidencia({ rifa, resultado }: { rifa: { loteria: string }; resultado: ResultadoSorteo }) {
  return (
    <View style={{ gap: espacio[3] }}>
      <MarcadorPremio alto={200} icono="sorteo" nota="PUBLICACIÓN OFICIAL" etiqueta={`Publicación oficial de la ${nombreLoteria(rifa.loteria)}`} />
      <Texto nivel="pie" tono="2">{`Publicación oficial de la ${nombreLoteria(rifa.loteria)} · Sorteo del ${fecha(resultado.fechaSorteo)}`}</Texto>
      <ListaDatos
        filas={[
          { rotulo: "Sorteo jugado", valor: fechaHora(resultado.fechaSorteo), mono: true },
          { rotulo: "Lotería", valor: nombreLoteria(resultado.loteria) },
          { rotulo: "Premio mayor", valor: resultado.serie ? `${resultado.premioMayor} · Serie ${resultado.serie}` : resultado.premioMayor, mono: true },
          { rotulo: "Confirmado por Clover", valor: `${fechaHora(resultado.confirmadoEn)}, en dos fuentes oficiales`, mono: true },
        ]}
      />
    </View>
  );
}

