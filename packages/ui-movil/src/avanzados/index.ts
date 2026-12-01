// Componentes nuevos de Clover para React Native (lo que el diseño dejó débil y las apps necesitan).
// Firmas comunes con @clover/ui-web en docs-ui/CONTRATO.md, sección «Nuevos».
export { Calendario, type CalendarioProps } from "./Calendario";
export { GraficaBarras, type GraficaBarrasProps, type DatoBarra } from "./GraficaBarras";
export { GraficaLinea, type GraficaLineaProps, type SerieLinea, type PuntoLinea } from "./GraficaLinea";
export type { ModoTabla } from "./graficas";
export { Simulador, calcularSimulador, type SimuladorProps, type CostoSimulador, type CambioSimulador } from "./Simulador";
export { MarcoCamara, type MarcoCamaraProps, type ModoCamara, type EstadoCamara } from "./MarcoCamara";
export { MapaNumeros, contarMapa, resumenMapa, type MapaNumerosProps, type EstadoMapa, type ConteoMapa } from "./MapaNumeros";
export { Pasarela, type PasarelaProps, type MedioPago, type ClaveMedio } from "./Pasarela";
export { aTextoFecha, aTextoLargo } from "./fechas";
export { formatoPesos, formatoNumero } from "./_comun";
