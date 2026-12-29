/** Lo que comparten las pantallas de gustos: el dibujo de cada categoría y volver a pedir al regresar. */
import { Ilustracion } from "@clover/ui-movil";
import type { DetalleGusto } from "@clover/datos-compradores";
import type { NombreCategoria } from "@clover/tokens/categorias";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { CajaIcono, Icono, Texto, type NombreIcono } from "@/locales";
import { CATEGORIA } from "@/pantallas/comun/rifa";
import { color, espacio, esquina, radio } from "@/tema";
import { useTema } from "@/locales";

/** Los nombres con los que el servidor llama a sus categorías, y los de cada premio de un combo. */
const DEL_SERVIDOR: Record<string, NombreCategoria> = {
  celulares: "tecnologia",
  "computadores y tecnología": "tecnologia",
  "hogar y muebles": "hogar",
  "bicicletas y deporte": "deportes",
  vivienda: "hogar",
  "apartamentos y casas": "hogar",
};
const POR_NOMBRE: Record<string, NombreCategoria | undefined> = {
  ...DEL_SERVIDOR,
  ...Object.fromEntries(Object.entries(CATEGORIA).flatMap(([nombre, c]) => [[nombre.toLowerCase(), c.dibujo], [c.texto.toLowerCase(), c.dibujo]])),
};

/** El dibujo de «Motos» o de «Las motos». Lo que no es una categoría conocida no tiene. */
export const dibujoDe = (nombre: string): NombreCategoria | undefined => POR_NOMBRE[nombre.toLowerCase().replace(/^(las?|los|el) /, "")];

export function DibujoGusto({ nombre, tamano = 36 }: { nombre: string; tamano?: number }) {
  const d = dibujoDe(nombre);
  return d ? <Ilustracion categoria={d} tamano={tamano} /> : <Icono nombre="premio" tamano={tamano >= 32 ? 32 : tamano >= 24 ? 24 : 20} />;
}

/** Lo que le gusta, solo para leer: el dibujo y su nombre. */
export function ChipGusto({ nombre }: { nombre: string }) {
  const tema = useTema();
  return (
    <View accessible accessibilityLabel={nombre} style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], minHeight: 40, paddingHorizontal: 14, borderRadius: radio.pildora, backgroundColor: tema.superficieElevada, borderWidth: 1, borderColor: tema.borde }}>
      {dibujoDe(nombre) ? <DibujoGusto nombre={nombre} tamano={24} /> : null}
      <Texto nivel="pieFuerte">{nombre}</Texto>
    </View>
  );
}

/** «Moto deportiva», «Yamaha»: lo aprendido, cada uno con su X para quitarlo. */
export function FichasDetalle({ detalles, deshabilitado, onQuitar }: { detalles: DetalleGusto[]; deshabilitado: boolean; onQuitar: (d: DetalleGusto) => void }) {
  const tema = useTema();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
      {detalles.map((d) => (
        <View key={`${d.tipo}:${d.codigo}`} style={{ flexDirection: "row", alignItems: "center", maxWidth: "100%", minHeight: 44, paddingLeft: 14, borderRadius: radio.pildora, backgroundColor: tema.superficieElevada, borderWidth: 1, borderColor: tema.borde }}>
          <Texto nivel="pieFuerte" style={{ flexShrink: 1 }}>
            {d.nombre}
          </Texto>
          <Pressable
            onPress={() => onQuitar(d)}
            disabled={deshabilitado}
            accessibilityRole="button"
            accessibilityLabel={`Quitar ${d.nombre}`}
            accessibilityState={{ disabled: deshabilitado }}
            style={({ pressed }) => ({ width: 44, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
          >
            <Icono nombre="cerrar" tamano={16} color={tema.textoSecundario} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

/** Fila con caja Menta que lleva el dibujo del premio, si lo tiene. */
export function FilaRazon({ icono, dibujo, titulo, detalle, derecha, linea = true }: { icono: NombreIcono; dibujo?: string; titulo: string; detalle?: string; derecha?: ReactNode; linea?: boolean }) {
  const tema = useTema();
  const d = dibujo ? dibujoDe(dibujo) : undefined;
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingVertical: 10, borderBottomWidth: linea ? 1 : 0, borderBottomColor: tema.borde }}>
      {d ? (
        <View style={[{ width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }, esquina.chica]}>
          <Ilustracion categoria={d} tamano={28} />
        </View>
      ) : (
        <CajaIcono icono={icono} />
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <Texto nivel="cuerpoFuerte">{titulo}</Texto>
        {detalle ? (
          <Texto nivel="pie" tono="2">
            {detalle}
          </Texto>
        ) : null}
      </View>
      {derecha}
    </View>
  );
}

/** Dos botones iguales al pie de una hoja. */
export const DosBotones = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", gap: espacio[3] }}>{children}</View>;

/** Vuelve a pedir los datos cuando la persona regresa a la pantalla; la primera vez ya los pidió la carga. */
export function useAlVolver(hacer: () => void) {
  const ref = useRef(hacer);
  useEffect(() => {
    ref.current = hacer;
  });
  const primera = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (primera.current) primera.current = false;
      else ref.current();
    }, []),
  );
}
