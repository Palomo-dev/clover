import type { StyleProp, TextStyle } from "react-native";
import { espacio } from "@clover/tokens";
import { Texto } from "../base/Texto";

export interface DiaChatProps {
  /** «HOY», «AYER», «28/11/2026». */
  children: string;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/** Separador de día en la conversación (equivale a cl-chat__dia), en mono. */
export function DiaChat({ children, style, testID }: DiaChatProps) {
  return (
    <Texto
      testID={testID}
      nivel="pie"
      mono
      tono="secundario"
      accessibilityRole="header"
      style={[{ alignSelf: "center", paddingVertical: espacio[2] }, style]}
    >
      {children}
    </Texto>
  );
}
