import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { esquina, espacio } from "@clover/tokens";
import { Negativo, useTema } from "../base/tema";
import { Texto } from "../base/Texto";
import { estiloFoco, type EstadoPulsable } from "../base/interaccion";
import { porcentaje } from "../base/formato";
import { Etiqueta } from "./Etiqueta";
import { FotoPremio } from "./FotoPremio";
import { Progreso } from "./Progreso";
import { SelloGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface TarjetaRifaProps {
  titulo: string;
  /** Precio por boleto, ya formateado: "$ 80.000". */
  precio: string;
  /** "15/01/2027" (o con hora). */
  fechaSorteo: string;
  /** "1.000 boletos". */
  boletos: string;
  vendidos?: number;
  total?: number;
  rifador?: string;
  verificado?: boolean;
  /** Negativo, foto grande y cifras; una por pantalla. */
  destacada?: boolean;
  /** Etiqueta extra en el pie (p. ej. <Etiqueta tono="neutra">Lotería de Bogotá</Etiqueta>). */
  etiqueta?: ReactNode;
  /** Valor del premio en la destacada ("$ 32.000.000"). */
  premio?: string;
  /** Acción al pie (Boton compra en bloque en la destacada). */
  accion?: ReactNode;
  /** Sello; por defecto «Garantías 5/5». `null` lo quita. */
  sello?: ReactNode;
  /** Foto del premio; por defecto el marcador gris. */
  foto?: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

function Cifra({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <View>
      <Texto nivel="rotulo">{nombre}</Texto>
      <Texto nivel="dato" numberOfLines={1}>
        {valor}
      </Texto>
    </View>
  );
}

/**
 * Tarjeta de rifa (equivale a cl-rifa y cl-rifa--destacada).
 * Siempre muestra precio por boleto, fecha del sorteo, porcentaje vendido y sello. Sin sombra.
 */
export function TarjetaRifa(props: TarjetaRifaProps) {
  const {
    titulo,
    precio,
    fechaSorteo,
    boletos,
    vendidos,
    total,
    rifador,
    verificado = false,
    destacada = false,
    etiqueta,
    premio,
    accion,
    sello,
    foto,
    onPress,
    style,
    testID,
  } = props;
  const tema = useTema();
  const hayProgreso = vendidos !== undefined && total !== undefined;
  const nombre = [
    titulo,
    `boleto ${precio}`,
    `sorteo ${fechaSorteo}`,
    hayProgreso ? `${porcentaje(vendidos, total)} % vendido` : boletos,
    rifador ? `de ${rifador}${verificado ? ", verificado" : ""}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const Lineas = destacada ? (
    <>
      {foto ?? <FotoPremio proporcion="16:10" etiqueta="FOTO DEL PREMIO" tamanoIcono={48} style={estilos.fotoDestacada} />}
      <View style={estilos.cuerpoDestacada}>
        <View style={estilos.fila}>
          <Etiqueta tono="ganador">Destacada</Etiqueta>
          {sello === undefined ? <SelloGarantias /> : sello}
        </View>
        <Texto nivel="h2" numberOfLines={2}>
          {titulo}
        </Texto>
        {rifador ? (
          <View style={estilos.fila}>
            <Texto nivel="cuerpo-fuerte">{rifador}</Texto>
            {verificado ? <Verificado etiqueta="" /> : null}
          </View>
        ) : null}
        <View style={estilos.cifras}>
          <Cifra nombre="Boleto" valor={precio} />
          <Cifra nombre="Sorteo" valor={fechaSorteo} />
          <Cifra nombre={premio ? "Premio" : "Boletos"} valor={premio ?? boletos.replace(/\s*boletos?$/i, "")} />
        </View>
        {hayProgreso ? <Progreso vendidos={vendidos} total={total} /> : null}
        {accion}
      </View>
    </>
  ) : (
    <>
      {foto ?? <FotoPremio tono="fuerte" style={estilos.foto} />}
      <View style={estilos.cuerpo}>
        <Texto nivel="cuerpo-fuerte" numberOfLines={2}>
          {titulo}
        </Texto>
        <View style={estilos.datos}>
          <Texto nivel="dato">{precio}</Texto>
          <Texto nivel="dato" tono="secundario">
            ·
          </Texto>
          <Texto nivel="dato">{fechaSorteo}</Texto>
          {!hayProgreso ? (
            <>
              <Texto nivel="dato" tono="secundario">
                ·
              </Texto>
              <Texto nivel="dato">{boletos}</Texto>
            </>
          ) : null}
        </View>
        {rifador ? (
          <View style={estilos.fila}>
            <Texto nivel="pie" tono="secundario" numberOfLines={1} style={{ flexShrink: 1 }}>
              {rifador}
            </Texto>
            {verificado ? <Verificado etiqueta="" /> : null}
          </View>
        ) : null}
        {hayProgreso ? <Progreso vendidos={vendidos} total={total} fina /> : null}
        <View style={estilos.pie}>
          {sello === undefined ? <SelloGarantias transparente /> : sello}
          {etiqueta}
        </View>
        {accion}
      </View>
    </>
  );

  const contenido = onPress ? (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={nombre}
      style={(e: EstadoPulsable) => [
        destacada ? estilos.destacada : [estilos.lista, { backgroundColor: tema.superficie }],
        esquina.m,
        estiloFoco(e, tema),
        style,
      ]}
    >
      {Lineas}
    </Pressable>
  ) : (
    <View
      testID={testID}
      accessible={!accion}
      accessibilityLabel={!accion ? nombre : undefined}
      style={[
        destacada ? estilos.destacada : [estilos.lista, { backgroundColor: tema.superficie }],
        esquina.m,
        style,
      ]}
    >
      {Lineas}
    </View>
  );
  // La destacada va en negativo («negro para entrar»).
  return destacada ? <Negativo style={[esquina.m, { overflow: "hidden" }]}>{contenido}</Negativo> : contenido;
}

const estilos = StyleSheet.create({
  lista: { flexDirection: "row", gap: espacio[3], padding: espacio[3] },
  foto: { width: 96, height: 96, aspectRatio: undefined },
  cuerpo: { flex: 1, minWidth: 0, gap: 6 },
  datos: { flexDirection: "row", flexWrap: "wrap", columnGap: espacio[2], rowGap: 2 },
  fila: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[2] },
  pie: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: espacio[2], marginTop: 2 },
  destacada: { overflow: "hidden" },
  fotoDestacada: { width: "100%", borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  cuerpoDestacada: { padding: espacio[4], gap: espacio[3] },
  cifras: { flexDirection: "row", flexWrap: "wrap", columnGap: espacio[5], rowGap: espacio[2] },
});
