/** Las tres rifas de las apps (COMUN §6). Los rangos de cada grupo están en COMUN §11.2. */
import type { Rifa } from "../tipos/comun";

export const RIFAS_COMUNES: Rifa[] = [
  {
    id: "RF-00142", nombre: "Moto Yamaha MT-03 2027", rifadorId: "US-100142", rifador: "Motos del Valle S.A.S.",
    boletos: 1000, precio: 80_000, premio: 32_000_000, loteria: "medellin", sorteo: "2027-01-15T23:00:00-05:00",
    estado: "en_venta", vendidos: 640, autorizacion: "Res. 0000 de 2026", creada: "2026-11-10T09:00:00-05:00",
  },
  {
    id: "RF-00151", nombre: "iPhone 17 Pro", rifadorId: "US-102118", rifador: "Tecno Pereira S.A.S.",
    boletos: 100, precio: 150_000, premio: 6_499_000, loteria: "manizales", sorteo: "2026-12-09T23:00:00-05:00",
    estado: "en_venta", vendidos: 88, autorizacion: "Res. 0000 de 2026",
  },
  {
    id: "RF-00139", nombre: "Nevera Samsung 400 L", rifadorId: "US-101377", rifador: "Hogar Bogotá S.A.S.",
    boletos: 100, precio: 60_000, premio: 2_890_000, loteria: "bogota", sorteo: "2026-12-03T22:30:00-05:00",
    estado: "sorteo_por_confirmar", vendidos: 100, autorizacion: "Res. 0000 de 2026",
  },
];
