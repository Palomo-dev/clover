import { aBogota } from "./mapeo";

/** La misma hora, unas horas después. */
export const fechaHoraMas = (cuando: string, horas: number): string => aBogota(new Date(Date.parse(cuando) + horas * 3_600_000).toISOString()) ?? cuando;
