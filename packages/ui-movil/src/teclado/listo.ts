import type { TextInputProps } from "react-native";
import { useTraduccion } from "../base/traduccion";

const SIN_TECLA_DE_CIERRE = new Set<string>(["number-pad", "decimal-pad", "phone-pad", "numeric", "tel", "decimal"]);

/** Los teclados de números de iOS no traen cómo cerrarse: esta barra les pone «Listo» encima. */
export function useTeclaListo({ keyboardType, inputMode }: Pick<TextInputProps, "keyboardType" | "inputMode">): Pick<TextInputProps, "inputAccessoryViewButtonLabel"> {
  const traducir = useTraduccion();
  if (!SIN_TECLA_DE_CIERRE.has(inputMode ?? keyboardType ?? "")) return {};
  return { inputAccessoryViewButtonLabel: traducir ? traducir("Listo") : "Listo" };
}
