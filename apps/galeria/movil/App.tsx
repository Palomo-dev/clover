import { useRef, type ComponentRef, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { espacio, medida, temas } from "@clover/tokens";
import { Cargando, Chip, Chips, Logo, ProveedorClover, Texto } from "@clover/ui-movil";
import Avanzados from "./pantallas/Avanzados";
import { Protegida } from "./pantallas/comun";
import { Botones, Formularios, Tipografia } from "./pantallas/Basicos";
import { Avisos, Conversacion, Estados, Perfiles } from "./pantallas/Conversacion";
import { Navegacion } from "./pantallas/Navegacion";
import { Boletos, Compra, GarantiasYEtiquetas, Numeros, Tarjetas, Videos } from "./pantallas/Rifas";
import { Insignia } from "./pantallas/Insignia";

const SECCIONES: { clave: string; nombre: string; vista: () => ReactNode }[] = [
  { clave: "tipografia", nombre: "Tipografía", vista: Tipografia },
  { clave: "botones", nombre: "Botones", vista: Botones },
  { clave: "formularios", nombre: "Formularios", vista: Formularios },
  { clave: "navegacion", nombre: "Navegación", vista: Navegacion },
  { clave: "tarjetas", nombre: "Tarjetas", vista: Tarjetas },
  { clave: "garantias", nombre: "Garantías", vista: GarantiasYEtiquetas },
  { clave: "insignia", nombre: "Insignia", vista: Insignia },
  { clave: "numeros", nombre: "Números", vista: Numeros },
  { clave: "compra", nombre: "Compra", vista: Compra },
  { clave: "boleto", nombre: "Boleto", vista: Boletos },
  { clave: "video", nombre: "Video", vista: Videos },
  { clave: "chat", nombre: "Chat", vista: Conversacion },
  { clave: "perfil", nombre: "Perfil", vista: Perfiles },
  { clave: "estados", nombre: "Estados", vista: Estados },
  { clave: "avisos", nombre: "Avisos y capas", vista: Avisos },
  { clave: "avanzados", nombre: "Avanzados", vista: Avanzados },
];

function Galeria() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const posiciones = useRef<Record<string, number>>({});
  const inicio = useRef(0);
  const indice = useRef(0);
  const ir = (clave: string) =>
    scroll.current?.scrollTo({ y: inicio.current + (posiciones.current[clave] ?? 0) - indice.current, animated: true });
  return (
    <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: temas.claro.superficieHundida }} stickyHeaderIndices={[1]}>
      <View style={{ width: medida.mesaMovil, maxWidth: "100%", alignSelf: "center", backgroundColor: temas.claro.pagina, paddingHorizontal: medida.margenMovil, paddingTop: espacio[5], gap: espacio[3] }}>
        <Logo alto={44} />
        <Texto nivel="h1">Galería móvil</Texto>
        <Texto tono="secundario">
          Componentes de @clover/ui-movil con sus estados, renderizados con Expo para web en una columna de 390 px.
        </Texto>
      </View>
      <View
        onLayout={(e) => (indice.current = e.nativeEvent.layout.height)}
        style={{ width: medida.mesaMovil, maxWidth: "100%", alignSelf: "center", backgroundColor: temas.claro.pagina, borderBottomWidth: 1, borderBottomColor: temas.claro.borde }}>
        <Chips etiqueta="Índice" contentContainerStyle={{ paddingHorizontal: medida.margenMovil, paddingVertical: espacio[2] }}>
          {SECCIONES.map((s) => (
            <Chip key={s.clave} onPress={() => ir(s.clave)}>
              {s.nombre}
            </Chip>
          ))}
        </Chips>
      </View>
      <View
        onLayout={(e) => (inicio.current = e.nativeEvent.layout.y)}
        style={{ width: medida.mesaMovil, maxWidth: "100%", alignSelf: "center", backgroundColor: temas.claro.pagina, paddingHorizontal: medida.margenMovil, paddingBottom: espacio[8] }}
      >
        {SECCIONES.map(({ clave, nombre, vista: Vista }) => (
          <View key={clave} nativeID={clave} onLayout={(e) => (posiciones.current[clave] = e.nativeEvent.layout.y)}>
            <Protegida nombre={nombre}>
              <Vista />
            </Protegida>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export default function App() {
  return (
    <ProveedorClover mientrasCarga={<Cargando texto="Cargando fuentes" />}>
      <StatusBar style="dark" />
      <Galeria />
    </ProveedorClover>
  );
}
