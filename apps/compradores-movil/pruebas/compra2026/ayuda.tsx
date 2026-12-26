/** Ayudas de «comprar y recibir»: permiso de ubicación y router simulados. Los `jest.mock` van en cada archivo. */
import { ErrorDatos, type RepositorioCompradores } from "@clover/datos-compradores";
import { type ReactElement } from "react";
import { pintar } from "../f1/ayuda";
import { crearRepoPrueba } from "../utilidades";

export const COMBO = "combo-apartamento";
export const MINIMO = "carro-minimo-5";
export const NEVERA_MEDELLIN = "nevera-mabe-medellin";

export interface PermisoSimulado {
  estado: string;
  solicitar: jest.Mock;
  ubicacion: { latitud: number; longitud: number; precision?: number } | null;
}

export const fabricaPermisos = () => {
  const permiso: PermisoSimulado = { estado: "sin_preguntar", solicitar: jest.fn(async () => "concedido"), ubicacion: null };
  return {
    __permiso: permiso,
    usePermiso: () => ({ estado: permiso.estado, solicitar: permiso.solicitar, refrescar: jest.fn(), abrirAjustes: jest.fn() }),
    obtenerUbicacion: jest.fn(async () => permiso.ubicacion),
    abrirAjustesTelefono: jest.fn(),
    PermisoPrevio: () => null,
    PermisoNegado: () => null,
  };
};

export const permisos = () => jest.requireMock<{ __permiso: PermisoSimulado; obtenerUbicacion: jest.Mock; abrirAjustesTelefono: jest.Mock }>("@/permisos/permisos");

/** Repositorio de ejemplo con el reloj de la historia y los métodos que la prueba cambia. */
export function repoCon(cambios: Partial<RepositorioCompradores> = {}, opciones: Parameters<typeof crearRepoPrueba>[0] = {}): RepositorioCompradores {
  const base = crearRepoPrueba({ rifasNuevas: true, ...opciones });
  return Object.assign(Object.create(Object.getPrototypeOf(base) as object) as RepositorioCompradores, base, cambios);
}

/** Pinta la pantalla con las rifas nuevas (combo, compra mínima y venta por lugar), como las trae la app. */
export const pintarNuevo = (ui: ReactElement, opciones: Parameters<typeof pintar>[1] = {}) => pintar(ui, { ...opciones, repositorio: opciones.repositorio ?? repoCon() });

export const sinConexion = async (): Promise<never> => {
  throw new ErrorDatos("sin_conexion", "Sin conexión");
};
