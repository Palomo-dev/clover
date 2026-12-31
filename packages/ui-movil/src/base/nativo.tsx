import type { ComponentProps } from "react";
import { Pressable as PressableNativo, Text as TextNativo, TextInput as TextInputNativo, View as ViewNativa } from "react-native";
import { traducirHijos, useEtiqueta, useTraduccion } from "./traduccion";

/** Los de React Native, con lo que lee el lector de pantalla en el idioma de la pantalla. Para las piezas propias de cada app. */
export function Pressable({ accessibilityLabel, accessibilityHint, ...resto }: ComponentProps<typeof PressableNativo>) {
  const decir = useEtiqueta();
  return <PressableNativo accessibilityLabel={decir(accessibilityLabel)} accessibilityHint={decir(accessibilityHint)} {...resto} />;
}

export function VistaConEtiqueta({ accessibilityLabel, ...resto }: ComponentProps<typeof ViewNativa>) {
  const decir = useEtiqueta();
  return <ViewNativa accessibilityLabel={decir(accessibilityLabel)} {...resto} />;
}

export function TextInput({ accessibilityLabel, placeholder, ...resto }: ComponentProps<typeof TextInputNativo>) {
  const decir = useEtiqueta();
  return <TextInputNativo accessibilityLabel={decir(accessibilityLabel)} placeholder={decir(placeholder)} {...resto} />;
}

/** Texto con estilo propio (no el `Texto` del diseño) que también sale en el idioma de la pantalla. */
export function Text({ children, ...resto }: ComponentProps<typeof TextNativo>) {
  const traducir = useTraduccion();
  return <TextNativo {...resto}>{traducirHijos(children, traducir)}</TextNativo>;
}
