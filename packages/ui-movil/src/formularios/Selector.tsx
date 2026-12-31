import { useState } from "react";
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import { espacio } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { Texto } from "../base/Texto";
import { useTema } from "../base/tema";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { HojaInferior } from "../capas/HojaInferior";
import { useCampo } from "./contextoCampo";
import { estiloCaja, useColorAlerta } from "./control";
import { Opcion } from "./Opcion";

export interface OpcionSelector {
  valor: string;
  etiqueta: string;
}

export interface SelectorProps {
  opciones: OpcionSelector[];
  valor?: string;
  alCambiar?: (valor: string) => void;
  /** Texto cuando no hay nada elegido. */
  marcador?: string;
  error?: boolean;
  deshabilitado?: boolean;
  /** Nombre accesible si no va dentro de un Campo; también es el título de la hoja. */
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Selector (equivale a cl-entrada con select). En el celular no hay <select> nativo común
 * a iOS, Android y web, así que abre una HojaInferior con las opciones como botones de radio.
 */
export function Selector({
  opciones,
  valor,
  alCambiar,
  marcador = "Elige una opción",
  error,
  deshabilitado = false,
  etiqueta,
  style,
  testID,
}: SelectorProps) {
  const tema = useTema();
  const colorAlerta = useColorAlerta();
  const reducir = useReducirMovimiento();
  const campo = useCampo();
  const [abierto, setAbierto] = useState(false);
  const elegida = opciones.find((o) => o.valor === valor);
  const nombre = etiqueta ?? campo?.etiqueta ?? marcador;
  const conError = error ?? campo?.error ?? false;
  const inactivo = deshabilitado || (campo?.deshabilitado ?? false);
  return (
    <>
      <Pressable
        testID={testID}
        disabled={inactivo}
        onPress={() => setAbierto(true)}
        accessibilityRole="button"
        accessibilityLabel={`${nombre}: ${elegida?.etiqueta ?? "sin elegir"}`}
        accessibilityHint={campo?.pista}
        accessibilityState={{ disabled: inactivo, expanded: abierto }}
        {...(Platform.OS === "web" ? { "aria-haspopup": "dialog", "aria-invalid": conError || undefined } : null)}
        style={(e: EstadoPulsable) => [
          estiloCaja(tema, { foco: Boolean(e.focused) || abierto, error: conError, deshabilitado: inactivo, colorAlerta }),
          estilos.caja,
          inactivo ? null : estiloPulsado(e, reducir),
          style,
        ]}
      >
        <Texto style={estilos.texto} tono={elegida && !inactivo ? "normal" : "secundario"}>
          {elegida?.etiqueta ?? marcador}
        </Texto>
        <Icono nombre="abajo" tamano={20} color={tema.textoTerciario} />
      </Pressable>
      <HojaInferior abierta={abierto} alCerrar={() => setAbierto(false)} titulo={nombre}>
        <VistaConEtiqueta role="radiogroup" accessibilityLabel={nombre} style={{ gap: espacio[1] }}>
          {opciones.map((o) => (
            <Opcion
              key={o.valor}
              seleccionada={o.valor === valor}
              alElegir={() => {
                alCambiar?.(o.valor);
                setAbierto(false);
              }}
            >
              {o.etiqueta}
            </Opcion>
          ))}
        </VistaConEtiqueta>
      </HojaInferior>
    </>
  );
}

const estilos = StyleSheet.create({
  // Con el texto del sistema grande la opción baja a otra línea en vez de cortarse.
  caja: { paddingVertical: espacio[2] },
  texto: { flex: 1 },
});
