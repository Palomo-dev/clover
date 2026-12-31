import { useContext, useState } from "react";
import { Image, PixelRatio, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { VistaConEtiqueta } from "../base/nativo";
import { color, espacio, esquina, radio, temas } from "@clover/tokens";
import { esCategoria, type NombreCategoria } from "@clover/tokens/categorias";
import { esFotoDelServidor, fotoEnAncho } from "@clover/tokens/fotos";
import type { NombreIcono } from "@clover/tokens/iconos";
import { Icono, type TamanoIcono } from "../base/Icono";
import { Ilustracion } from "../base/Ilustracion";
import { PatronGiro } from "../base/PatronGiro";
import { Texto } from "../base/Texto";
import { ProveedorTema, useTema } from "../base/tema";
import { ContextoMarcoFoto } from "./marcoFoto";

export type ProporcionFoto = "4:3" | "1:1" | "16:9" | "16:10";

export interface FotoPremioProps {
  /** `16:10` es la de las tarjetas. */
  proporcion?: ProporcionFoto;
  /** Nota visible del marcador («Foto del premio pendiente»). Con foto no se muestra. */
  etiqueta?: string;
  /** Foto real del premio (URL). Nunca fotos de terceros. Sin ella va el marcador Menta. */
  imagen?: string;
  /** Texto accesible de la foto; sin él, es decorativa. */
  alt?: string;
  /** Categoría del premio («motos»), para dibujarla en el marcador sin foto; o un ícono, si no es un premio. */
  categoria?: NombreCategoria | NombreIcono;
  /** Añadido móvil: tamaño del ícono del marcador; por defecto sale del tamaño de la foto. */
  tamanoIcono?: TamanoIcono;
  /** @deprecated el marcador es Menta sobre cualquier fondo: ya no cambia nada. */
  tono?: "normal" | "fuerte";
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const RAZON: Record<ProporcionFoto, number> = { "4:3": 4 / 3, "1:1": 1, "16:9": 16 / 9, "16:10": 16 / 10 };

/** Caja blanca del ícono: 72 en una foto grande y más chica en miniaturas, para que se vea el Menta alrededor. */
const cajaPara = (lado: number): { caja: number; icono: TamanoIcono } => {
  if (lado > 0 && lado < 72) return { caja: 28, icono: 16 };
  if (lado > 0 && lado < 128) return { caja: 48, icono: 24 };
  return { caja: 72, icono: 32 };
};

/** Sin foto: bloque Menta con el patrón Giro y la categoría en una caja blanca. Nunca gris con un regalo. */
function Marcador({ categoria = "imagen", etiqueta, tamanoIcono }: Pick<FotoPremioProps, "categoria" | "etiqueta" | "tamanoIcono">) {
  const [lado, setLado] = useState(0);
  const { caja, icono } = cajaPara(lado);
  return (
    <ProveedorTema nombre="menta">
      <View
        onLayout={({ nativeEvent: { layout } }) => setLado(Math.round(Math.min(layout.width, layout.height)))}
        style={[StyleSheet.absoluteFill, estilos.marcador]}
      >
        <PatronGiro style={StyleSheet.absoluteFill} />
        <View style={[estilos.caja, caja === 72 ? esquina.chica : esquina.celda, { width: caja, height: caja }]}>
          {esCategoria(categoria) ? <Ilustracion categoria={categoria} tamano={Math.round(caja * 0.66)} /> : <Icono nombre={categoria} tamano={tamanoIcono ?? icono} color={color.sobreEnergia} />}
        </View>
        {etiqueta ? (
          <View style={estilos.nota}>
            <Texto nivel="metadato" tono="verde" numberOfLines={1}>
              {etiqueta}
            </Texto>
          </View>
        ) : null}
      </View>
    </ProveedorTema>
  );
}

/** La foto en el ancho que ocupa. Se mide primero: una miniatura no baja la foto grande. */
function Foto({ imagen, alFallar }: { imagen: string; alFallar: () => void }) {
  const [puntos, setPuntos] = useState(0);
  const lista = puntos > 0 || !esFotoDelServidor(imagen);
  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => setPuntos((antes) => Math.max(antes, PixelRatio.getPixelSizeForLayoutSize(layout.width)))}
    >
      {lista ? <Image source={{ uri: fotoEnAncho(imagen, puntos) }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors onError={alFallar} /> : null}
    </View>
  );
}

/** Foto del premio (equivale a cl-foto). Dentro de una TarjetaRifa va a sangre y llena su hueco. */
export function FotoPremio({
  proporcion = "1:1",
  etiqueta,
  imagen,
  alt,
  categoria,
  tamanoIcono,
  style,
  testID,
}: FotoPremioProps) {
  const tema = useTema();
  const enMarco = useContext(ContextoMarcoFoto);
  /* Una foto que no carga no deja un cuadro gris: vuelve el dibujo de la categoría. */
  const [rota, setRota] = useState<string | null>(null);
  const foto = imagen && imagen !== rota ? imagen : undefined;
  return (
    <VistaConEtiqueta
      testID={testID}
      accessible={Boolean(alt)}
      accessibilityRole={alt ? "image" : undefined}
      accessibilityLabel={alt}
      style={[
        estilos.foto,
        enMarco ? StyleSheet.absoluteFill : [esquina.celda, { aspectRatio: RAZON[proporcion] }],
        { backgroundColor: foto ? tema.superficieHundida : temas.menta.fondo },
        style,
      ]}
    >
      {foto ? (
        <Foto imagen={foto} alFallar={() => setRota(foto)} />
      ) : (
        <Marcador categoria={categoria} etiqueta={etiqueta} tamanoIcono={tamanoIcono} />
      )}
    </VistaConEtiqueta>
  );
}

const estilos = StyleSheet.create({
  foto: { overflow: "hidden" },
  marcador: { alignItems: "center", justifyContent: "center" },
  caja: { alignItems: "center", justifyContent: "center", backgroundColor: color.lienzo },
  nota: {
    position: "absolute",
    bottom: espacio[2],
    maxWidth: "92%",
    minHeight: 24,
    justifyContent: "center",
    paddingHorizontal: 10,
    borderRadius: radio.pildora,
    backgroundColor: color.lienzo,
  },
});
