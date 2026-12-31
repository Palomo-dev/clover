/** «¿Desde cuántos boletos?»: la fila de Números y precio y las hojas para elegir la compra mínima. */
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Pressable, VistaConEtiqueta, TextInput } from "@clover/ui-movil";
import {
  MINIMO_SUGERIDO,
  cuantosBoletos,
  errorMinimo,
  formatearCantidad,
  formatearPesos,
  maximoMinimo,
  opcionesMinimo,
  porCompra,
  precioTopeMinima,
  tablaMinimos,
} from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, CajaIcono, Etiqueta, Hoja, Icono, Separador, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, esquina, estilosTexto } from "@/tema";
import { ErrorCampo, Radio, sinCortar } from "./componentes";

export interface TopesMinima {
  topeBoletos: number;
  topePesos: number;
}

/** La fila de «Compra mínima»: se toca para cambiarla. */
export function FilaMinima({ cantidad, precio, detalle, mal, onPress }: { cantidad: number; precio: number; detalle?: string; mal?: string | null; onPress?: () => void }) {
  const puesta = cantidad > 1;
  const titulo = puesta ? `Desde ${cuantosBoletos(cantidad)}` : "Sin mínimo";
  const bajo = detalle ?? (puesta ? porCompra(cantidad, precio) : "Se puede comprar 1 boleto");
  return (
    <Tarjeta onPress={onPress} etiqueta={`Compra mínima: ${titulo}. ${bajo}`} style={[{ flexDirection: "row", alignItems: "center", gap: 14 }, mal ? { borderWidth: 2, borderColor: color.alerta } : null]}>
      <CajaIcono icono="boleto" style={puesta ? { backgroundColor: color.protagonista } : undefined} />
      <View style={{ flex: 1 }}>
        <Texto nivel="rotulo" tono="secundario">
          Compra mínima
        </Texto>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        <Texto nivel="pie" tono="secundario">
          {sinCortar(bajo)}
        </Texto>
        {mal ? <ErrorCampo texto={mal} /> : null}
      </View>
      {onPress ? <Icono nombre="adelante" tamano={20} color={claro.textoTerciario} /> : null}
    </Tarjeta>
  );
}

/** Opción gris con radio; la elegida, blanca con borde negro. */
export function OpcionTarjeta({ titulo, detalle, sello, elegida, onPress }: { titulo: string; detalle: string; sello?: string; elegida: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida }}
      accessibilityLabel={`${titulo}${sello ? `, ${sello}` : ""}, ${detalle}`}
      style={[estilos.opcion, elegida ? { backgroundColor: color.lienzo, borderColor: claro.accion } : null]}
    >
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
          <Texto nivel="cuerpoFuerte">{titulo}</Texto>
          {sello ? <Etiqueta tipo="exito" texto={sello} /> : null}
        </View>
        <Texto nivel="pie" tono="secundario">
          {sinCortar(detalle)}
        </Texto>
      </View>
      <Radio marcado={elegida} />
    </Pressable>
  );
}

/** Cada compra, de 2 al tope: un número grande y lo que suma. */
function OtraCantidad({ inicial, precio, topes, onCerrar, onUsar }: { inicial: string; precio: number; topes: TopesMinima; onCerrar: () => void; onUsar: (n: number) => void }) {
  const [texto, setTexto] = useState(inicial);
  const [tocado, setTocado] = useState(false);
  const maximo = maximoMinimo(precio, topes);
  const n = Number(texto.replace(/\D/g, "")) || undefined;
  const error = errorMinimo(n, precio, topes);
  const pasa = Boolean(n && n > maximo);
  const mostrar = error && (pasa || tocado) ? error : null;
  const usar = () => {
    if (pasa) onUsar(maximo);
    else if (error) setTocado(true);
    else if (n) onUsar(n);
  };
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo="Otra cantidad"
      accion={<Boton bloque texto={pasa ? `Usar ${formatearCantidad(maximo)}, el máximo` : n && n > 1 ? `Usar ${cuantosBoletos(n)}` : "Usar esta cantidad"} onPress={usar} />}
    >
      <View style={{ gap: espacio[4] }}>
        <Texto tono="secundario">{maximo === 2 ? "Para este boleto, el mínimo solo puede ser de 2 por compra." : `Por cada compra, de 2 a ${cuantosBoletos(maximo)}.`}</Texto>
        <View style={{ alignItems: "center" }}>
          <TextInput
            autoFocus
            accessibilityLabel="Cantidad de boletos por compra"
            accessibilityHint={mostrar ?? undefined}
            aria-invalid={Boolean(mostrar)}
            keyboardType="number-pad"
            inputMode="numeric"
            placeholder="0"
            placeholderTextColor={claro.textoTerciario}
            value={texto}
            onChangeText={(t) => setTexto(t.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4))}
            onSubmitEditing={usar}
            maxFontSizeMultiplier={1.2}
            style={[estilos.cifra, mostrar ? { color: claro.alertaTexto } : null]}
          />
          <Texto nivel="cuerpoFuerte">boletos por compra</Texto>
        </View>
        {mostrar ? (
          <Tarjeta style={{ borderWidth: 2, borderColor: color.alerta }}>
            <ErrorCampo texto={mostrar} />
          </Tarjeta>
        ) : !error && n ? (
          <VistaConEtiqueta style={estilos.cuenta} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${cuantosBoletos(n)} por ${formatearPesos(precio)}: ${porCompra(n, precio)}`}>
            <View style={{ flex: 1 }}>
              <Texto nivel="rotulo" tono="secundario">
                {sinCortar(`${cuantosBoletos(n)} × ${formatearPesos(precio)}`)}
              </Texto>
              <Texto nivel="h3" accessibilityRole="text">
                Por compra
              </Texto>
            </View>
            <Texto nivel="h1" accessibilityRole="text">
              {formatearPesos(n * precio)}
            </Texto>
          </VistaConEtiqueta>
        ) : null}
      </View>
    </Hoja>
  );
}

export function HojaMinima({ precio, topes, cantidad, vista = "elegir", escrito = "", onCerrar, onElegir }: { precio: number; topes: TopesMinima; cantidad: number; vista?: "elegir" | "otra"; escrito?: string; onCerrar: () => void; onElegir: (n: number) => void }) {
  // El servidor todavía no deja cambiarla con la rifa en venta: allá no se promete.
  const cambiaDespues = useRepositorio().origen === "ejemplo";
  const maximo = maximoMinimo(precio, topes);
  const opciones = opcionesMinimo(maximo);
  const propia = cantidad > 1 && !opciones.includes(cantidad) && cantidad <= maximo;
  const [elegida, setElegida] = useState<number | "otra">(propia ? "otra" : cantidad > 1 && cantidad <= maximo ? cantidad : opciones.includes(MINIMO_SUGERIDO) && cantidad > maximo ? MINIMO_SUGERIDO : 1);
  const [otra, setOtra] = useState(vista === "otra");

  if (maximo < 2) {
    return (
      <Hoja visible onCerrar={onCerrar} titulo="Aquí no hace falta" accion={<Boton bloque texto="Entendido" onPress={onCerrar} />}>
        <View style={{ gap: espacio[4] }}>
          <Texto>
            {sinCortar(
              `Tu boleto cuesta ${formatearPesos(precio)}. La compra mínima es para boletos de ${formatearPesos(precioTopeMinima(topes))} o menos, porque nadie puede quedar obligado a pagar más de ${formatearPesos(topes.topePesos)}.`,
            )}
          </Texto>
          <View>
            {tablaMinimos(topes).map((f, i) => (
              <View key={f.precio}>
                {i > 0 ? <Separador /> : null}
                <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: espacio[3] }} accessible>
                  <Texto>{sinCortar(`Boleto de ${formatearPesos(f.precio)}`)}</Texto>
                  <Texto nivel="cuerpoFuerte">Hasta {formatearCantidad(f.hasta)}</Texto>
                </View>
              </View>
            ))}
          </View>
        </View>
      </Hoja>
    );
  }
  if (otra) return <OtraCantidad inicial={escrito || (propia ? String(cantidad) : "")} precio={precio} topes={topes} onCerrar={() => (vista === "otra" ? onCerrar() : setOtra(false))} onUsar={onElegir} />;
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo="¿Desde cuántos boletos?"
      accion={
        <View style={{ gap: espacio[3] }}>
          <Texto nivel="pie" tono="secundario">
            {`Entre más bajo, más personas pueden participar. ${cambiaDespues ? "Después de publicar lo puedes bajar o quitar, no subir." : "Después de publicar no lo puedes subir."}`}
          </Texto>
          <Boton
            bloque
            texto={elegida === "otra" ? "Escribir la cantidad" : elegida === 1 ? "Dejarla sin mínimo" : `Usar ${cuantosBoletos(elegida)}`}
            onPress={() => (elegida === "otra" ? setOtra(true) : onElegir(elegida))}
          />
        </View>
      }
    >
      <View style={{ gap: espacio[2] }}>
        <Texto tono="secundario">Es por cada compra. Si no lo necesitas, déjalo sin mínimo.</Texto>
        <VistaConEtiqueta style={{ gap: espacio[2] }} accessibilityRole="radiogroup" accessibilityLabel="Compra mínima">
          <OpcionTarjeta titulo="Sin mínimo" detalle={`Desde ${formatearPesos(precio)}`} elegida={elegida === 1} onPress={() => setElegida(1)} />
          {opciones.map((n) => (
            <OpcionTarjeta key={n} titulo={cuantosBoletos(n)} detalle={porCompra(n, precio)} sello={n === MINIMO_SUGERIDO ? "Sugerido" : undefined} elegida={elegida === n} onPress={() => setElegida(n)} />
          ))}
          <OpcionTarjeta
            titulo="Otra cantidad"
            detalle={propia ? `${cuantosBoletos(cantidad)} · Hasta ${cuantosBoletos(maximo)}` : `Hasta ${cuantosBoletos(maximo)}`}
            elegida={elegida === "otra"}
            onPress={() => {
              setElegida("otra");
              setOtra(true);
            }}
          />
        </VistaConEtiqueta>
      </View>
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  opcion: { ...esquina.chica, flexDirection: "row", alignItems: "center", gap: espacio[3], minHeight: 64, paddingHorizontal: espacio[4], paddingVertical: espacio[3], backgroundColor: claro.pagina, borderWidth: 2, borderColor: "transparent" },
  cifra: { ...estilosTexto.display, fontSize: 96, lineHeight: 108, minWidth: 180, textAlign: "center", padding: 0, outlineWidth: 0, color: claro.texto },
  cuenta: { ...esquina.tarjeta, flexDirection: "row", alignItems: "center", gap: espacio[3], padding: 18, backgroundColor: claro.pagina },
});
