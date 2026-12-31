/** «¿Qué vas a rifar?»: un solo premio o un combo. */
import { useState } from "react";
import { View } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { topesCombo } from "@clover/datos-rifadores";
import { useBorrador } from "@/estado/borrador";
import { Boton, Texto } from "@/locales";
import { espacio } from "@/tema";
import { archivoLista, cambiarF5 } from "@/flujos/f5/almacen";
import { Encabezado, ErrorCampo, MarcoPaso } from "@/flujos/f5/componentes";
import { useParametrosF5 } from "@/flujos/f5/variante";
import { COMBO_DE_MUESTRA, MosaicoCombo, TarjetaRadio } from "./piezas";

export function ComboTipo({ onElegido }: { onElegido: () => void }) {
  const { variante } = useParametrosF5();
  const { borrador, reglas, enCombo, elegirTipo, guardando } = useBorrador();
  const [combo, setCombo] = useState(Boolean(borrador?.combo) || variante === "tipo");
  const [error, setError] = useState<string | null>(null);
  const topes = topesCombo(reglas, borrador?.combo);

  const seguir = async () => {
    setError(null);
    if (combo !== Boolean(borrador?.combo)) {
      const primero = borrador?.combo?.premios[0];
      const e = await enCombo((r, id) => r.cambiarModoPremio(id, combo));
      if (e) return setError(e);
      // Al volver a un solo premio, las fotos que se ven son las que ya estaban subidas.
      if (!combo && primero) cambiarF5({ fotos: primero.fotosRef.map((referencia, i) => archivoLista(`Foto ${i + 1}`, 0, { referencia })) });
    }
    onElegido();
    elegirTipo(true);
  };

  return (
    <MarcoPaso paso="premio" nombrePaso="Premio" combo={combo} barra={<Boton variante="compra" bloque texto="Continuar" cargando={guardando} onPress={() => void seguir()} />}>
      <Encabezado titulo="¿Qué vas a rifar?" bajada="Elige cómo es tu rifa." />
      <VistaConEtiqueta style={{ gap: espacio[3] }} accessibilityRole="radiogroup" accessibilityLabel="Cómo es tu rifa">
        <TarjetaRadio icono="regalo" titulo="Un solo premio" detalle="Una moto, un viaje, un celular" marcado={!combo} onPress={() => setCombo(false)} />
        <TarjetaRadio icono="ganador" tono={combo ? "trebol" : "menta"} titulo="Un combo" detalle={`De ${topes.minimo} a ${topes.maximo} premios para una sola persona`} marcado={combo} onPress={() => setCombo(true)} />
      </VistaConEtiqueta>
      {combo ? (
        <View style={{ gap: espacio[3] }}>
          <MosaicoCombo premios={COMBO_DE_MUESTRA} />
          <Texto nivel="pie" tono="secundario">
            Por ejemplo, un apartamento, un carro y una moto. Cada premio lleva sus fotos y sus papeles.
          </Texto>
        </View>
      ) : null}
      {error ? <ErrorCampo texto={error} /> : null}
    </MarcoPaso>
  );
}
