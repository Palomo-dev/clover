/** «Así lo ven»: cómo le sale la compra mínima a quien compra, con los datos del borrador. */
import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { buscarTamano, formatearCantidad, formatearPesos } from "@clover/datos-rifadores";
import { useCarga } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Boton, Cargando, ErrorCarga, Fila, FotoPremio, Lista, Pantalla, Tarjeta, Texto, Vacio, dibujoCategoria } from "@/locales";
import { claro, color, espacio, esquina, radio, sombra } from "@/tema";
import { sinCortar } from "@/flujos/f5/componentes";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { MosaicoCombo } from "@/flujos/combo/piezas";

export default function VistaMinima() {
  const { variante } = useParametrosF5();
  const { borrador: b, reglas, errorCarga, recargar } = useBorrador();
  const rifador = useCarga((r) => r.obtenerRifador(), []).datos;
  useSembrar(variante, ({ ejemplo }) => ejemplo({ boletos: 10_000, precio: 5_000, compraMinima: { cantidad: 5 } }));
  const minimo = b?.compraMinima?.cantidad ?? 1;
  const precio = b?.precio ?? 0;
  const cifras = (b?.boletos && reglas ? buscarTamano(b.boletos, reglas.tamanos)?.cifras : undefined) ?? 4;
  const elegidos = [424, 427].slice(0, Math.max(1, Math.min(2, minimo - 1))).map((n) => String(n % (b?.boletos ?? 1000)).padStart(cifras, "0"));
  const faltan = Math.min(minimo - elegidos.length, 5 - elegidos.length);
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/crear-rifa/numeros"));
  const hay = Boolean(b && precio && minimo > 1);
  return (
    <Pantalla cabecera={{ titulo: "Así lo ven", atras: true }} accion={hay ? <Boton bloque texto="Entendido" onPress={volver} /> : undefined}>
      {errorCarga ? (
        <ErrorCarga onReintentar={recargar} />
      ) : !b || !reglas ? (
        <Cargando />
      ) : !hay ? (
        <Vacio icono="boleto" titulo="Tu rifa no tiene compra mínima" texto="Quien compre puede llevar 1 boleto." accion={<Boton bloque texto="Volver a la rifa" onPress={volver} />} />
      ) : (
        <>
          <View style={[esquina.tarjeta, sombra.tarjeta, { backgroundColor: color.lienzo, overflow: "hidden" }]}>
            {b.combo ? <MosaicoCombo premios={b.combo.premios} alto={190} style={{ borderRadius: 0 }} /> : <FotoPremio categoria={dibujoCategoria(b.premio.categoria)} style={{ height: 190 }} />}
            <View style={{ padding: 18, gap: 2 }}>
              <Texto nivel="h2">{b.premio.nombre || "Tu rifa"}</Texto>
              <Texto nivel="pie" tono="secundario">
                {rifador?.nombre ?? ""}
              </Texto>
              <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: espacio[2] }}>
                <View accessible>
                  <Texto nivel="h1" accessibilityRole="text">
                    {formatearPesos(precio)}
                  </Texto>
                  <Texto nivel="rotulo" tono="secundario">
                    por boleto
                  </Texto>
                </View>
                <View style={{ alignItems: "flex-end" }} accessible>
                  <Texto nivel="rotulo" tono="secundario">
                    Desde {formatearCantidad(minimo)} boletos
                  </Texto>
                  <Texto nivel="h3" accessibilityRole="text">
                    {formatearPesos(precio * minimo)}
                  </Texto>
                </View>
              </View>
            </View>
          </View>

          <Texto nivel="h2">Al elegir números</Texto>
          <Tarjeta>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Texto nivel="cuerpoFuerte">
                Llevas {elegidos.length} de {formatearCantidad(minimo)}
              </Texto>
              <Texto nivel="dato">{formatearPesos(elegidos.length * precio)}</Texto>
            </View>
            <View style={{ flexDirection: "row", gap: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {elegidos.map((n) => (
                <View key={n} style={[estilos.numero, { backgroundColor: claro.accion }]}>
                  <Texto nivel="dato" tono="sobreTinta" numberOfLines={1} adjustsFontSizeToFit>
                    {n}
                  </Texto>
                </View>
              ))}
              {Array.from({ length: Math.max(0, faltan) }, (_, i) => (
                <View key={i} style={[estilos.numero, estilos.falta]} />
              ))}
            </View>
            <Texto nivel="pie" tono="secundario">
              Los puede escoger uno por uno o completar al azar. Hasta tener {formatearCantidad(minimo)} no puede pagar.
            </Texto>
          </Tarjeta>
          <Lista>
            <Fila icono="boleto" titulo={`Si quedan menos de ${formatearCantidad(minimo)}`} detalle="Se pueden llevar los que queden" />
            <Fila icono="finanzas" titulo="El precio no cambia" detalle={sinCortar(`Cada boleto vale ${formatearPesos(precio)}, lleven ${formatearCantidad(minimo)} o ${formatearCantidad(minimo * 4)}`)} />
          </Lista>
        </>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  numero: { ...esquina.celda, flex: 1, height: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  falta: { borderWidth: 2, borderStyle: "dashed", borderColor: claro.bordeControl, borderRadius: radio.chica },
});
