/** Enlaces que abren la app: `goclover.app/g/<código>`, un regalo, un aviso… o los mismos con `clover://`. */
import { rutaDeEnlace } from "@/pantallas/cuenta/rutas";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return rutaDeEnlace(path);
  } catch {
    return path;
  }
}
