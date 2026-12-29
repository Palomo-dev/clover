/// <reference types="node" />
import { render, screen } from "@testing-library/react-native";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { Text } from "react-native";
import { CajaCamara } from "./CajaCamara";

it("la caja existe siempre, se vea o no la cámara", async () => {
  const caja = (visible: boolean) => (
    <CajaCamara visible={visible}>
      <Text>cámara</Text>
    </CajaCamara>
  );
  const { rerender } = await render(caja(false));
  expect(screen.getByTestId("caja-camara", { includeHiddenElements: true }).props.collapsable).toBe(false);
  await rerender(caja(true));
  expect(screen.getByTestId("caja-camara").props.collapsable).toBe(false);
});

const APPS = resolve(__dirname, "../../../../apps");
const CAMARA = /<CameraView\s+[a-z]/g;
const EN_CAJA = /<CajaCamara[^>]*>\s*<CameraView\s+[a-z]/g;
function archivos(carpeta: string): string[] {
  return readdirSync(carpeta).flatMap((n) => {
    const ruta = join(carpeta, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : ruta.endsWith(".tsx") ? [ruta] : [];
  });
}

it.each(["compradores-movil", "rifadores-movil"])("en %s toda cámara va sola dentro de su caja", (app) => {
  const conCamara = ["app", "src"]
    .flatMap((c) => archivos(join(APPS, app, c)))
    .map((ruta) => ({ ruta, texto: readFileSync(ruta, "utf8") }))
    .filter(({ texto }) => texto.match(CAMARA));
  expect(conCamara.length).toBeGreaterThan(0);
  const sinCaja = conCamara.filter(({ texto }) => texto.match(CAMARA)?.length !== texto.match(EN_CAJA)?.length);
  expect(sinCaja.map(({ ruta }) => ruta)).toEqual([]);
});
