// Componentes nuevos del código: lo que el diseño dejó débil (calendario, gráficas, simulador,
// marco de cámara, mapa de números y pasarela), más los formatos de dato que usan.
export { Calendario, type CalendarioProps } from "./Calendario";
export { GraficaBarras, type GraficaBarrasProps, type DatoBarra } from "./GraficaBarras";
export { GraficaLinea, type GraficaLineaProps, type SerieLinea, type PuntoLinea } from "./GraficaLinea";
export type { ModoTabla } from "./graficas-comun";
export { Simulador, type SimuladorProps, type CostoSimulador, type CambioSimulador } from "./Simulador";
export { MarcoCamara, type MarcoCamaraProps, type ModoCamara, type EstadoCamara } from "./MarcoCamara";
export { MapaNumeros, resumenMapa, type MapaNumerosProps, type EstadoMapa } from "./MapaNumeros";
export { Pasarela, type PasarelaProps, type MedioPago, type ClaveMedio } from "./Pasarela";
export { formatoNumero, formatoPesos, formatoPorcentaje, formatoBoleto } from "./formato";
