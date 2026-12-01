// Panel de administración (solo web): mesa de 1440, menú lateral, cola, tabla y detalle.
export {
  MesaPanel,
  AreaPanel,
  ColaPanel,
  Paginacion,
  type MesaPanelProps,
  type AreaPanelProps,
  type ColaPanelProps,
  type PaginacionProps,
} from "./MesaPanel";
export { MenuLateral, type MenuLateralProps, type SeccionMenu, type UsuarioMenu } from "./MenuLateral";
export { Tabla, type TablaProps, type ColumnaTabla, type FilaTabla } from "./Tabla";
export {
  Detalle,
  Datos,
  Documentos,
  Acciones,
  SoloLectura,
  type DetalleProps,
  type DatosProps,
  type FilaDatos,
  type DocumentosProps,
  type DocumentoPanel,
  type AccionesProps,
  type SoloLecturaProps,
} from "./Detalle";
export { Cifra, type CifraProps } from "./Cifra";
