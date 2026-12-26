import { createContext, useContext, type ReactNode } from "react";
import { View, type ViewProps } from "react-native";
import { esTemaOscuro, temas, type NombreTema, type Tema } from "@clover/tokens";

const ContextoTema = createContext<{ nombre: NombreTema; tema: Tema }>({ nombre: "claro", tema: temas.claro });

/** Papeles vigentes: cambian solos dentro de un <Bloque>, de <Negativo> o de <Vidrio>. */
export const useTema = (): Tema => useContext(ContextoTema).tema;
export const useNombreTema = (): NombreTema => useContext(ContextoTema).nombre;
/** `true` sobre negro, Pino o vidrio oscuro. */
export const useTemaOscuro = (): boolean => esTemaOscuro(useNombreTema());

export interface ProveedorTemaProps {
  nombre: NombreTema;
  /** Papeles que cambian respecto al tema (lo usa <Vidrio>). */
  ajuste?: Partial<Tema>;
  children: ReactNode;
}

export function ProveedorTema({ nombre, ajuste, children }: ProveedorTemaProps) {
  const tema = ajuste ? { ...temas[nombre], ...ajuste } : temas[nombre];
  return <ContextoTema.Provider value={{ nombre, tema }}>{children}</ContextoTema.Provider>;
}

export interface NegativoProps extends ViewProps {
  children?: ReactNode;
}

/** Equivale a `.cl-negativo`: todo lo de adentro se invierte sobre negro. */
export function Negativo({ style, children, ...resto }: NegativoProps) {
  return (
    <ProveedorTema nombre="negativo">
      <View style={[{ backgroundColor: temas.negativo.fondo }, style]} {...resto}>
        {children}
      </View>
    </ProveedorTema>
  );
}
