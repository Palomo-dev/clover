import { rifas, resultados } from "@clover/datos-compradores/ejemplo";
import { codigoDeTexto, comoSeElige, comoSeEligio, cuentaRegresiva, formatearCodigo, premioMarcado, textoFaltan } from "@/pantallas/f2/comun/texto";

const aTexto = (partes: (string | { mono: string })[]) => partes.map((p) => (typeof p === "string" ? p : p.mono)).join("");
const rifa = (id: string) => {
  const r = rifas.find((x) => x.id === id);
  if (!r) throw new Error(id);
  return r;
};

describe("textos del flujo 2", () => {
  it("cuenta regresiva: días, horas, en curso y confirmando", () => {
    const moto = rifa("moto-yamaha-mt03");
    expect(cuentaRegresiva(moto, new Date("2026-11-30T10:50:00-05:00"))?.texto).toBe("Faltan 46 días");
    expect(cuentaRegresiva(moto, new Date("2027-01-14T20:00:00-05:00"))?.texto).toBe("Falta 1 día");
    expect(cuentaRegresiva(moto, new Date("2027-01-15T18:41:08-05:00"))?.texto).toBe("Faltan 04:18:52");
    expect(cuentaRegresiva(moto, new Date("2027-01-15T23:05:00-05:00"))?.texto).toBe("Sorteo en curso");
    expect(cuentaRegresiva(moto, new Date("2027-01-16T01:00:00-05:00"))?.texto).toBe("Confirmando el resultado");
    expect(cuentaRegresiva(rifa("nevera-samsung-400"), new Date())).toBeNull();
  });

  it("cómo se elige: 1.000 boletos cuentan 3 cifras", () => {
    const [primera, segunda] = comoSeElige(rifa("moto-yamaha-mt03"), "0427").map(aTexto);
    expect(primera).toBe("El ganador sale de las últimas cifras del premio mayor de la Lotería de Medellín del 15/01/2027.");
    expect(segunda).toContain("Esta rifa tiene 1.000 boletos (0000 a 0999).");
    expect(segunda).toContain("Si el premio mayor termina en 427, ganas.");
  });

  it("cómo se elige: 100.000 boletos usan la serie y 5 cifras, sin asumir 4", () => {
    const carro = rifa("carro-electrico-2027");
    const [primera, segunda] = comoSeElige(carro, "427").map(aTexto);
    expect(primera).toContain("El ganador sale de la serie y el premio mayor de la Lotería de Boyacá");
    expect(segunda).toContain("Esta rifa tiene 100.000 boletos (00000 a 99999).");
    expect(segunda).toContain("terminan en 00427, ganas.");
    expect(segunda).not.toMatch(/100, 1\.000 o 10\.000/);
  });

  it("cómo se eligió y el premio mayor marcado", () => {
    const nevera = rifa("nevera-samsung-400");
    const r = resultados[0]!;
    const textos = comoSeEligio(nevera, r).map(aTexto);
    expect(textos[1]).toContain("El premio mayor fue 4058: termina en 58, gana el boleto 0058.");
    expect(textos[2]).toBe("Boletos vendidos al cierre: 100 de 100.");
    expect(premioMarcado(nevera, r)).toEqual([{ texto: "Premio mayor " }, { texto: "40" }, { texto: "58", marcado: true }, { texto: " · Serie 117" }]);
    const carro = rifa("carro-electrico-2027");
    const conSerie = { ...r, rifaId: carro.id, premioMayor: "4058", serie: "117", numeroGanador: "74058" };
    expect(aTexto(comoSeEligio(carro, conSerie)[1]!)).toContain("gana el boleto 74058.");
    expect(premioMarcado(carro, conSerie).filter((p) => p.marcado).map((p) => p.texto)).toEqual(["4058", "7"]);
  });

  it("formato del código y lista de lo que falta", () => {
    expect(formatearCodigo("clv04277kq2")).toBe("CLV-0427-7KQ2");
    expect(formatearCodigo("CLV-0042")).toBe("CLV-0042");
    expect(formatearCodigo("CLV004277KQ2")).toBe("CLV-00427-7KQ2");
    expect(codigoDeTexto("https://goclover.app/v/CLV-0427-7KQ2")).toBe("CLV-0427-7KQ2");
    expect(codigoDeTexto("https://otro.sitio/qr")).toBeNull();
    expect(textoFaltan(["respaldo de la cédula", "selfie", "autorización"])).toBe("Faltan: respaldo de la cédula, selfie y autorización.");
  });
});
