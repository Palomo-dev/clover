/**
 * Utilidades de prueba: envuelve una pantalla con repositorio de ejemplo, estado de la app y zonas seguras.
 * Uso (RNTL 14, render es asíncrono): await render(<ProveedorDePrueba><MiPantalla /></ProveedorDePrueba>)
 */
import { type RepositorioCompradores } from "@clover/datos-compradores";
import { crearRepositorioEjemplo, type OpcionesEjemplo } from "@clover/datos-compradores/ejemplo";
import { type ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";

const ZONAS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

export function crearRepoPrueba(opciones: OpcionesEjemplo = {}): RepositorioCompradores {
  return crearRepositorioEjemplo({ latenciaMs: 0, ...opciones });
}

export function ProveedorDePrueba({ children, repositorio, primerIngreso = false }: { children: ReactNode; repositorio?: RepositorioCompradores; primerIngreso?: boolean }) {
  return (
    <SafeAreaProvider initialMetrics={ZONAS}>
      <ProveedorRepositorio repositorio={repositorio ?? crearRepoPrueba()}>
        <ProveedorApp primerIngresoInicial={primerIngreso}>{children}</ProveedorApp>
      </ProveedorRepositorio>
    </SafeAreaProvider>
  );
}
