import { cedulaEncuadrada, type MarcoEnImagen, type Pixeles } from "./cedula";

const W = 240;
const H = 169;
const MARCO: MarcoEnImagen = { x: 23, y: 23, ancho: 194 };
type Caja = [x: number, y: number, ancho: number, alto: number];

/** Una tarjeta con renglones sobre una mesa con grano. */
function dibujar(tarjeta: Caja | null, { renglones = true, fondo = 90, papel = 205 } = {}): Pixeles {
  const data = new Uint8Array(W * H * 4).fill(255);
  const pintar = ([x, y, ancho, alto]: Caja, tono: number) => {
    for (let j = Math.max(0, y); j < Math.min(H, y + alto); j++) for (let i = Math.max(0, x); i < Math.min(W, x + ancho); i++) data.fill(tono, (j * W + i) * 4, (j * W + i) * 4 + 3);
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) data.fill(fondo + ((i * 7 + j * 13) % 9), (j * W + i) * 4, (j * W + i) * 4 + 3);
  if (tarjeta) {
    pintar(tarjeta, papel);
    const [x, y, ancho, alto] = tarjeta;
    if (renglones) for (let r = y + 16; r < y + alto - 14; r += 12) for (let i = x + 16; i < x + ancho * 0.6; i += 5) pintar([i, r, 2, 6], 40);
  }
  return { width: W, height: H, data };
}
const puesta: Caja = [32, 28, 176, 111];

describe("la cédula en el marco", () => {
  it("avisa cuando está completa, derecha y con letras", () => {
    expect(cedulaEncuadrada(dibujar(puesta), MARCO)).toBe(true);
    expect(cedulaEncuadrada(dibujar(puesta, { fondo: 235, papel: 150 }), MARCO)).toBe(true);
  });

  it.each<[string, Pixeles]>([
    ["no hay nada", dibujar(null)],
    ["está lejos", dibujar([70, 53, 100, 63])],
    ["está corrida y le falta un lado", dibujar([95, 28, 176, 111])],
    ["está tan cerca que se sale", dibujar([-10, -4, 270, 170])],
    ["es otra forma", dibujar([32, 50, 176, 60])],
    ["es una hoja con renglones que se sale por abajo", dibujar([32, 28, 176, 141])],
    ["es un papel sin nada escrito", dibujar(puesta, { renglones: false })],
  ])("no avisa si %s", (_, foto) => expect(cedulaEncuadrada(foto, MARCO)).toBe(false));
});
