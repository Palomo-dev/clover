/** Enlaces que abren la app: `clover.co/g/<código>`, un regalo, un aviso… o los mismos con `clover://`. */
import { rutaDeEnlace } from "@/pantallas/cuenta/rutas";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return rutaDeEnlace(path);
  } catch {
    return path;
  }
}
