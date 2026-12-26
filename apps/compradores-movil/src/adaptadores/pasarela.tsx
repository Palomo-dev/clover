/**
 * Pasarela de pagos SIMULADA (C6 y C31). En producción este formulario lo sirve la pasarela
 * (vista web o SDK propio): la app de Clover nunca ve, guarda ni envía datos de tarjeta.
 * Aquí los campos son de muestra: no se leen sus valores y el resultado lo decide `repo.pagar()`.
 *
 * El contenedor rotulado «Pasarela de pagos» (sin esquina ganadora) lo pone quien lo usa:
 * la hoja de C6 o la tarjeta de C31. Este componente solo pinta los campos y el botón.
 */
import { type MedioPago } from "@clover/datos-compradores";
import { useState } from "react";
import { View } from "react-native";
import { configuracion } from "../config";
import { Boton, Campo, Chip, FilaChips, Segmentado } from "../locales/controles";
import { Texto, useTema } from "../locales/Texto";
import { esquina, espacio } from "../tema";

export const ROTULO_PASARELA = "Pasarela de pagos";

const CUOTAS = ["1 cuota", "2 cuotas", "3 cuotas", "6 cuotas", "12 cuotas"] as const;

export interface PropsFormularioPasarela {
  medio: MedioPago;
  /** «$ 80.000» */
  total: string;
  pagando: boolean;
  onPagar: () => void;
  /** Texto del botón. C6: «Pagar» con el total en mono; C31: «Confirmar y pagar». */
  textoBoton?: string;
  /** Muestra el total dentro del botón (C6). */
  totalEnBoton?: boolean;
}

/** Campos de muestra de la pasarela: no guardan ni envían lo que se escribe. */
export function FormularioPasarela({ medio, total, pagando, onPagar, textoBoton = "Pagar", totalEnBoton = true }: PropsFormularioPasarela) {
  const tema = useTema();
  const [cuotas, setCuotas] = useState<string>(CUOTAS[0]);
  const [persona, setPersona] = useState<"natural" | "juridica">("natural");
  const comunes = { autoComplete: "off", importantForAutofill: "no", editable: !pagando } as const;
  return (
    <View style={{ gap: espacio[4] }} accessibilityLabel={ROTULO_PASARELA}>
      {medio === "tarjeta" ? (
        <>
          <Campo etiqueta="Número de la tarjeta" placeholder="0000 0000 0000 0000" keyboardType="number-pad" mono {...comunes} />
          <View style={{ flexDirection: "row", gap: espacio[3] }}>
            <Campo style={{ flex: 1 }} etiqueta="Vence" placeholder="MM/AA" keyboardType="number-pad" mono {...comunes} />
            <Campo style={{ flex: 1 }} etiqueta="CVV" placeholder="000" ayuda="Los 3 números del respaldo." keyboardType="number-pad" mono secureTextEntry {...comunes} />
          </View>
          <Campo etiqueta="Nombre como aparece en la tarjeta" autoCapitalize="characters" {...comunes} />
          <View style={{ gap: 6 }}>
            <Texto nivel="pieFuerte">Cuotas</Texto>
            <FilaChips>
              {CUOTAS.map((c) => (
                <Chip key={c} activo={cuotas === c} onPress={() => setCuotas(c)} deshabilitado={pagando}>
                  {c}
                </Chip>
              ))}
            </FilaChips>
            <Texto nivel="pie" tono="2">Solo con tarjeta de crédito.</Texto>
          </View>
        </>
      ) : medio === "pse" ? (
        <>
          <Segmentado
            etiqueta="Tipo de persona"
            valor={persona}
            onCambio={setPersona}
            opciones={[
              { valor: "natural", texto: "Natural" },
              { valor: "juridica", texto: "Jurídica" },
            ]}
          />
          <Campo etiqueta="Banco" placeholder="Busca tu banco" ayuda="Te llevamos a tu banco y vuelves aquí al terminar." {...comunes} />
        </>
      ) : (
        <Campo
          etiqueta={medio === "nequi" ? "Celular Nequi" : "Celular Daviplata"}
          placeholder="300 000 0000"
          keyboardType="phone-pad"
          mono
          ayuda={medio === "nequi" ? "Te llega una notificación para aprobar el pago." : "Te llega un código para aprobar el pago."}
          {...comunes}
        />
      )}
      {configuracion.ensayo ? (
        <View style={{ backgroundColor: tema.superficie, padding: espacio[3], ...esquina.s }}>
          <Texto nivel="datoPie" tono="2">Pasarela de prueba: no cobra. No escribas datos de una tarjeta real.</Texto>
        </View>
      ) : null}
      <Boton variante="compra" bloque cargando={pagando} onPress={onPagar} dato={totalEnBoton ? total : undefined} etiqueta={totalEnBoton ? `${textoBoton} ${total}` : `${textoBoton}, ${total}`}>
        {textoBoton}
      </Boton>
    </View>
  );
}
