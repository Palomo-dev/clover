/**
 * Estado de la app que no vive en el repositorio: si el rifador ya terminó el alta en este
 * recorrido de ejemplo y la hoja «¿Qué quieres crear?» de la pestaña Crear.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

interface EstadoApp {
  altaHecha: boolean;
  setAltaHecha: (v: boolean) => void;
  hojaCrearAbierta: boolean;
  abrirHojaCrear: () => void;
  cerrarHojaCrear: () => void;
}

const Contexto = createContext<EstadoApp | null>(null);

export function ProveedorApp({ children, altaInicial = false }: { children: ReactNode; altaInicial?: boolean }) {
  const [altaHecha, setAltaHecha] = useState(altaInicial);
  const [hojaCrearAbierta, setHoja] = useState(false);
  const valor = useMemo<EstadoApp>(
    () => ({
      altaHecha,
      setAltaHecha,
      hojaCrearAbierta,
      abrirHojaCrear: () => setHoja(true),
      cerrarHojaCrear: () => setHoja(false),
    }),
    [altaHecha, hojaCrearAbierta],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useApp(): EstadoApp {
  const v = useContext(Contexto);
  if (!v) throw new Error("useApp debe usarse dentro de ProveedorApp");
  return v;
}
