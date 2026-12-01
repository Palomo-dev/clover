import { createContext, useContext, type ReactNode } from "react";
import { View, type ViewProps } from "react-native";
import { temas, type NombreTema, type Tema } from "@clover/tokens";

const ContextoTema = createContext<{ nombre: NombreTema; tema: Tema }>({ nombre: "claro", tema: temas.claro });

/** Tema vigente: `claro` (papel) o `negativo` (dentro de <Negativo>). */
export const useTema = (): Tema => useContext(ContextoTema).tema;
export const useNombreTema = (): NombreTema => useContext(ContextoTema).nombre;

export function ProveedorTema({ nombre, children }: { nombre: NombreTema; children: ReactNode }) {
  return <ContextoTema.Provider value={{ nombre, tema: temas[nombre] }}>{children}</ContextoTema.Provider>;
}

export interface NegativoProps extends ViewProps {
  children?: ReactNode;
}

/** Equivale a `.cl-negativo`: «negro para entrar». Todo lo de adentro se invierte. */
export function Negativo({ style, children, ...resto }: NegativoProps) {
  return (
    <ProveedorTema nombre="negativo">
      <View style={[{ backgroundColor: temas.negativo.fondo }, style]} {...resto}>
        {children}
      </View>
    </ProveedorTema>
  );
}
