/** «¡Ganaste los 3!» (tablero GanadorCombo): el número, los premios con su fecha máxima y quién responde si falta uno. */
import { avancePremio, cuantosPremios, fecha, pesos, type Reclamo, type ResultadoSorteo, type Rifa } from "@clover/datos-compradores";
import { Bloque, CifraMonumental } from "@clover/ui-movil";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { ScrollView, Share, View } from "react-native";
import { useApp } from "@/estado/app";
import { Boton, BotonIcono, Cabecera, Dock, Enlace, Etiqueta, Pantalla, Seccion, Texto, useHuecoInferior, useTema } from "@/locales";
import { claro, color, espacio, esquina, margen, mono, sombra } from "@/tema";
import { NotaIcono } from "../cuenta/piezas";
import { CajaPremio } from "./dibujos";

export function GanasteElCombo({ rifa, boletoId, numero, reclamo, resultado, onAtras }: { rifa: Rifa; boletoId: string; numero: string; reclamo: Reclamo | null; resultado: ResultadoSorteo; onAtras: () => void }) {
  const n = cuantosPremios(rifa);
  const avance = avancePremio(reclamo);
  return (
    <Pantalla sinZonaInferior style={{ backgroundColor: color.protagonista }} testID="ganador-combo">
      <Cabecera
        titulo="Resultado del sorteo"
        onAtras={onAtras}
        acciones={
          <BotonIcono
            variante="relleno"
            icono="compartir"
            etiqueta="Compartir que ganaste"
            onPress={() => void Share.share({ message: `¡Gané ${rifa.nombre} en Clover con el ${numero}!` }).catch(() => undefined)}
          />
        }
      />
      <Cuerpo>
        <Bloque tono="trebol" aSangre style={{ alignItems: "center", paddingTop: espacio[2], paddingBottom: espacio[8] }}>
          <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`¡Ganaste los ${n}! Tu boleto ${numero} es igual al premio mayor`} style={{ alignSelf: "stretch", alignItems: "center", gap: espacio[1] }}>
            <Texto nivel="h1" alineacion="center" style={{ fontSize: 44, lineHeight: 48 }}>{`¡Ganaste los ${n}!`}</Texto>
            <CifraMonumental tamano="numero" valor={numero} style={{ alignItems: "center" }} />
            <Texto nivel="cuerpoFuerte" alineacion="center">
              Tu boleto es igual al premio mayor
            </Texto>
          </View>
        </Bloque>
        <Premios rifa={rifa} reclamo={reclamo} resultado={resultado} />
      </Cuerpo>
      <Dock nota={avance === "entregado" ? "Ya te los entregaron todos" : avance === "en_camino" ? `Vas en ${reclamo?.combo?.entregados ?? 0} de ${n}` : "Reclamar no tiene costo"}>
        <Boton iconoFinal="adelante" onPress={() => router.push(`/premio/${boletoId}`)}>
          {avance === "por_reclamar" ? "Reclamar mis premios" : "Ver mis premios"}
        </Boton>
      </Dock>
    </Pantalla>
  );
}

function Cuerpo({ children }: { children: React.ReactNode }) {
  const hueco = useHuecoInferior();
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, backgroundColor: claro.pagina, paddingBottom: hueco + espacio[4] }}>
      {children}
    </ScrollView>
  );
}

function Premios({ rifa, reclamo, resultado }: { rifa: Rifa; reclamo: Reclamo | null; resultado: ResultadoSorteo }) {
  const tema = useTema();
  const { avisar } = useApp();
  const cuando = (id: string, nombre: string, dias?: number) => {
    const p = reclamo?.combo?.premios.find((x) => x.id === id || x.nombre === nombre);
    if (p?.venceEntrega) return `Máximo ${fecha(p.venceEntrega)}`;
    return dias ? `En ${dias} días` : undefined;
  };
  const oficial = resultado.resultadosUrl;
  return (
    <View style={{ padding: margen, gap: espacio[4], backgroundColor: claro.pagina }}>
      <Seccion titulo="Tus premios">
        <View style={[{ paddingHorizontal: espacio[4], paddingVertical: espacio[2], backgroundColor: tema.superficieElevada }, esquina.tarjeta, sombra.tarjeta]}>
          {(rifa.premios ?? []).map((p) => {
            const hasta = cuando(p.id, p.nombre, p.entregaDias);
            return (
              <View key={p.id} accessible style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10 }}>
                <CajaPremio premio={p} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Texto nivel="h3" style={{ fontSize: 16 }}>
                    {p.nombre}
                  </Texto>
                  <Texto nivel="pie" tono="2" style={{ ...mono }}>
                    {pesos(p.valor, p.moneda)}
                  </Texto>
                  {hasta ? (
                    <Etiqueta tono="pendiente" icono="reloj" style={{ alignSelf: "flex-start", marginTop: 2 }}>
                      {hasta}
                    </Etiqueta>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      </Seccion>
      <NotaIcono icono="poliza" menta>{`Si falta alguno, ${rifa.garantias.respaldo ? "Clover" : "la aseguradora"} responde por él.`}</NotaIcono>
      {oficial ? (
        <View style={{ alignItems: "flex-start" }}>
          <Enlace onPress={() => (/^https?:\/\//.test(oficial) ? void Linking.openURL(oficial).catch(() => avisar("No pudimos abrir el enlace.", "falla")) : avisar("Ese enlace todavía no está disponible."))}>Ver el resultado oficial</Enlace>
        </View>
      ) : null}
    </View>
  );
}
