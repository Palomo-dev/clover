/**
 * Pinta cada `loading.tsx` y `error.tsx` del panel a HTML y lo deja en rediseno/.estados.json.
 * `capturar.mts` lo inyecta en el marco real (menú, banda y estilos de verdad).
 *   node ../../node_modules/vitest/vitest.mjs run -c rediseno/estados.config.mts
 */
import { readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

const donde = vi.hoisted(() => ({ ruta: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => donde.ruta,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ pestana: "rifas" }),
  useRouter: () => ({ refresh() {}, push() {} }),
}));

const RAIZ = join(import.meta.dirname, "../src/app/(panel)");

it("pinta los estados de carga y de error", async () => {
  const salida: Record<string, string> = {};
  const archivos = readdirSync(RAIZ, { recursive: true, encoding: "utf8" }).filter((f) => /(loading|error)\.tsx$/.test(f));
  for (const f of archivos) {
    const [, carpeta = "", tipo = ""] = /^(.*)[\\/](loading|error)\.tsx$/.exec(relative(RAIZ, join(RAIZ, f))) ?? [];
    donde.ruta = `/${carpeta.replaceAll("\\", "/").replace("[pestana]", "rifas")}`;
    const mod = (await import(/* @vite-ignore */ join(RAIZ, f))) as { default: ComponentType<Record<string, unknown>> };
    salida[`${donde.ruta}|${tipo}`] = renderToStaticMarkup(createElement(mod.default, { error: new Error("ensayo"), reset() {} }));
  }
  writeFileSync(join(import.meta.dirname, ".estados.json"), JSON.stringify(salida, null, 1));
  expect(Object.keys(salida).length).toBe(archivos.length);
});
