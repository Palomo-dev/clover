/** Los seis pesos de Descubrir y «cómo quedaría» con otros. */
import { describe, expect, it } from "vitest";
import { CLAVES_PESO, NOMBRE_PESO, type VideoEjemplo } from "@/datos/tipos/servidor";
import { conPesos, pesosDeHoy, sinCalcular, suma, type Pesos } from "./descubrir";

const HOY: Pesos = { gusto: 35, cierra_pronto: 15, interesa: 15, nueva: 15, siguiendo: 10, variedad: 10 };

describe("los seis pesos", () => {
  it("son seis, suman 100 y cada uno tiene su nombre", () => {
    expect(CLAVES_PESO).toEqual(["gusto", "cierra_pronto", "interesa", "nueva", "siguiendo", "variedad"]);
    expect(CLAVES_PESO.map((k) => NOMBRE_PESO[k])).toEqual(["Le gusta", "Cierra pronto", "Interesa a mucha gente", "Nueva", "De quien sigue", "Variedad"]);
    expect(pesosDeHoy({ pesos: CLAVES_PESO.map((k) => ({ clave: k, nombre: NOMBRE_PESO[k], valor: HOY[k] })) })).toEqual(HOY);
    expect(suma(HOY)).toBe(100);
  });

  it("seguir a quien rifa también mueve el orden de ejemplo", () => {
    const v = (codigo: string, partes: VideoEjemplo["partes"]): VideoEjemplo => ({ codigo, rifa: "RF-1" as never, premio: codigo, partes, puntaje: suma({ ...HOY, gusto: 0, cierra_pronto: 0, interesa: 0, nueva: 0, siguiendo: 0, variedad: 0, ...partes }), distinto: false });
    const videos = [v("A", { gusto: 20 }), v("B", { gusto: 10, siguiendo: 8 })];
    const nuevos = { ...HOY, gusto: 25, siguiendo: 20 };
    expect(conPesos(videos, HOY, HOY).map((x) => x.codigo)).toEqual(["A", "B"]);
    const filas = conPesos(videos, HOY, nuevos);
    expect(filas.map((x) => x.codigo)).toEqual(["B", "A"]);
    expect(filas[0]).toMatchObject({ antes: 2, partes: { siguiendo: 16 } });
    expect(sinCalcular({ ...HOY, siguiendo: 0 }, HOY)).toEqual(["siguiendo"]);
  });
});
