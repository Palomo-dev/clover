/**
 * El premio en chico (64 en listas, 48 en hojas): su foto o el dibujo de la categoría sobre el color del estado.
 * Menta = se arma o viene · Pino = está andando · negro = te toca a ti · Trébol = logrado.
 */
import { Ilustracion } from "@clover/ui-movil";
import { esCategoria, type NombreCategoria } from "@clover/tokens/categorias";
import { Image, View } from "react-native";
import { color, esquina } from "../tema";
import { Icono } from "./Icono";

export type TonoMiniatura = "menta" | "pino" | "tinta" | "trebol";

/** La lista de categorías la manda la API en texto («Motos», «Computadores y tecnología»): se busca el dibujo por palabra. */
const PALABRAS: [RegExp, NombreCategoria][] = [
  [/moto|bici/, "motos"],
  [/carro|vehiculo|camioneta/, "carros"],
  [/electrodom|nevera|cocina/, "electrodomesticos"],
  [/videojuego|consola/, "videojuegos"],
  [/tecno|celular|comput|televis|audio|electron/, "tecnologia"],
  [/viaje|turismo/, "viajes"],
  [/deport/, "deportes"],
  [/music|instrument/, "musica"],
  [/herramient/, "herramientas"],
  [/hogar|mueble|casa|apartamento/, "hogar"],
];

export function dibujoCategoria(categoria?: string): NombreCategoria | undefined {
  if (!categoria) return undefined;
  const c = categoria.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return esCategoria(c) ? c : PALABRAS.find(([p]) => p.test(c))?.[1];
}

const FONDO: Record<TonoMiniatura, string> = { menta: color.energia, pino: color.sobreEnergia, tinta: color.estructura, trebol: color.protagonista };

export function MiniaturaPremio({ categoria, imagen, tono = "menta", lado = 64 }: { categoria?: string; imagen?: string; tono?: TonoMiniatura; lado?: number }) {
  const dibujo = dibujoCategoria(categoria);
  const oscuro = tono === "pino" || tono === "tinta";
  return (
    <View style={[{ width: lado, height: lado, alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: FONDO[tono] }, esquina.celda]}>
      {imagen ? (
        <Image source={{ uri: imagen }} resizeMode="cover" style={{ width: lado, height: lado }} />
      ) : dibujo ? (
        <Ilustracion categoria={dibujo} tamano={Math.round(lado * 0.66)} sobreOscuro={oscuro} sobreTrebol={tono === "trebol"} />
      ) : (
        <Icono nombre="premio" tamano={lado > 56 ? 32 : 24} color={oscuro ? color.energia : color.sobreEnergia} />
      )}
    </View>
  );
}
