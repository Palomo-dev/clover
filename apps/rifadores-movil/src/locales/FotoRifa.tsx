/**
 * El premio con su foto de verdad: la portada que subió el rifador. El dibujo de la categoría solo sale cuando el premio
 * no tiene fotos o no se pudieron traer.
 *
 *   <PortadaPremio premio={rifa.premio} style={{ height: 168 }} />   // grande, en una tarjeta
 *   <MiniaturaDePremio premio={rifa.premio} tono="pino" lado={48} /> // chica, en una fila
 */
import { FotoPremio, type FotoPremioProps } from "@clover/ui-movil";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { useFotoPremio } from "@/datos/fotos";
import { claro, esquina } from "../tema";
import { dibujoCategoria, MiniaturaPremio, type TonoMiniatura } from "./MiniaturaPremio";

export interface PremioConFoto {
  categoria?: string;
  fotosRef?: readonly string[];
}

export function PortadaPremio({ premio, lado, style, ...resto }: { premio: PremioConFoto; /** Ancho en pantalla; sin él, el de la pantalla. */ lado?: number } & Omit<FotoPremioProps, "imagen" | "categoria">) {
  const { width } = useWindowDimensions();
  const { uri, cargando } = useFotoPremio(premio, lado ?? Math.min(width, 640));
  if (cargando) return <VistaConEtiqueta style={[esquina.celda, { backgroundColor: claro.superficieHundida }, StyleSheet.flatten(style)]} accessible accessibilityLabel={resto.alt ?? "Cargando la foto del premio"} />;
  return <FotoPremio {...resto} imagen={uri} categoria={dibujoCategoria(premio.categoria)} style={style} />;
}

export function MiniaturaDePremio({ premio, lado = 64, ...resto }: { premio: PremioConFoto; tono?: TonoMiniatura; lado?: number }) {
  const { uri, cargando } = useFotoPremio(premio, lado);
  if (cargando) return <View style={[{ width: lado, height: lado, backgroundColor: claro.superficieHundida }, esquina.celda]} />;
  return <MiniaturaPremio categoria={premio.categoria} imagen={uri} lado={lado} {...resto} />;
}
