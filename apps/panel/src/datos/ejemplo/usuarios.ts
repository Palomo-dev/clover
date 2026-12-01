/** Registro único de usuarios (COMUN §11.3). Cada grupo suma los suyos en su archivo. */
import type { Usuario } from "../tipos/comun";

export const USUARIOS_COMUNES: Usuario[] = [
  { id: "US-100214", alias: "laura.r", nombre: "Laura Restrepo", tipo: "comprador", estado: "activo", ciudad: "Cali", desde: "2026-03-14", verificado: true },
  { id: "US-100318", alias: "pao.v", nombre: "Paola Vargas", tipo: "comprador", estado: "activo", ciudad: "Pereira" },
  { id: "US-100552", alias: "juanca88", nombre: "Juan Carlos Pineda", tipo: "comprador", estado: "activo", ciudad: "Medellín" },
  { id: "US-100631", alias: "diana.s", nombre: "Diana Salazar", tipo: "comprador", estado: "activo", ciudad: "Bogotá" },
  { id: "US-100745", alias: "andres.m", nombre: "Andrés Muñoz", tipo: "comprador_y_rifador", estado: "en_verificacion", ciudad: "Cali" },
  { id: "US-100877", alias: "karen.h", nombre: "Karen Hoyos", tipo: "comprador", estado: "activo", ciudad: "Bucaramanga" },
  { id: "US-104512", alias: "k.hoyos22", tipo: "comprador", estado: "activo" },
  { id: "US-104871", alias: "compras.ya", tipo: "comprador", estado: "activo" },
  { id: "US-104590", alias: "rifas.rapidas", tipo: "comprador", estado: "suspendido" },
  { id: "US-100142", alias: "Motos del Valle S.A.S.", nombre: "Motos del Valle S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Cali", desde: "2025-03-01", verificado: true },
  { id: "US-102118", alias: "Tecno Pereira S.A.S.", nombre: "Tecno Pereira S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Pereira", verificado: true },
  { id: "US-101377", alias: "Hogar Bogotá S.A.S.", nombre: "Hogar Bogotá S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Bogotá", verificado: true },

  // Rifadores de las rifas de los grupos (asignados aquí para que no se repitan ids).
  { id: "US-101201", alias: "Ruedas de Boyacá S.A.S.", nombre: "Ruedas de Boyacá S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Tunja", verificado: true },
  { id: "US-101202", alias: "Gamer Store Bogotá S.A.S.", nombre: "Gamer Store Bogotá S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Bogotá", verificado: true },
  { id: "US-101203", alias: "Electro Antioquia S.A.S.", nombre: "Electro Antioquia S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Medellín", verificado: true },
  { id: "US-101204", alias: "Ciclo Andes S.A.S.", nombre: "Ciclo Andes S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Bogotá", verificado: true },
  { id: "US-101205", alias: "Ciclo Boyacá S.A.S.", nombre: "Ciclo Boyacá S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Duitama", verificado: true },
  { id: "US-101206", alias: "Ferretería El Tornillo S.A.S.", nombre: "Ferretería El Tornillo S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Bucaramanga", verificado: true },
  { id: "US-101207", alias: "Cocina Fácil S.A.S.", nombre: "Cocina Fácil S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Cali", verificado: true },
  { id: "US-101208", alias: "Electro Medellín S.A.S.", nombre: "Electro Medellín S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Medellín", verificado: true },
  { id: "US-101209", alias: "Climas del Caribe S.A.S.", nombre: "Climas del Caribe S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Barranquilla", verificado: true },
  { id: "US-101210", alias: "Movilidad Urbana S.A.S.", nombre: "Movilidad Urbana S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Bogotá", verificado: true },
  { id: "US-101211", alias: "Juegos del Eje S.A.S.", nombre: "Juegos del Eje S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Armenia", verificado: true },
  { id: "US-101212", alias: "Café y Casa S.A.S.", nombre: "Café y Casa S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Manizales", verificado: true },
  { id: "US-101213", alias: "Distribuciones SP S.A.S.", nombre: "Distribuciones SP S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Cúcuta", verificado: true },
  { id: "US-101214", alias: "Herramientas Tunja S.A.S.", nombre: "Herramientas Tunja S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Tunja", verificado: true },
  { id: "US-101215", alias: "Almacenes Tecnológicos del Eje S.A.S.", nombre: "Almacenes Tecnológicos del Eje S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Pereira", verificado: true },
  { id: "US-101216", alias: "Música Medellín S.A.S.", nombre: "Música Medellín S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Medellín", verificado: true },
  { id: "US-101217", alias: "Foto Centro Cali S.A.S.", nombre: "Foto Centro Cali S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Cali", verificado: true },
  { id: "US-101218", alias: "Casa Útil Medellín S.A.S.", nombre: "Casa Útil Medellín S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Medellín", verificado: true },
  { id: "US-101219", alias: "Electrodomésticos Andinos S.A.S.", nombre: "Electrodomésticos Andinos S.A.S.", tipo: "rifador", estado: "activo", ciudad: "Pasto", verificado: true },
];
