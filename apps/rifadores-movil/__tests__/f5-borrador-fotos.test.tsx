/** Las fotos y el video del premio quedan en el borrador al subirse: salir a la mitad no los pierde. */
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { HOY_CREACION, crearRepositorioEjemplo, type BorradorRifa, type RepositorioRifadores } from "@clover/datos-rifadores";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorBorrador } from "@/estado/borrador";
import { archivoLista, cambiarF5, leerF5 } from "@/flujos/f5/almacen";
import { PremioUnico } from "@/flujos/f5/PremioUnico";

jest.setTimeout(60_000);
jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ getParent: () => null, addListener: () => () => undefined }),
  useIsFocused: () => true,
  useFocusEffect: () => undefined,
  useSegments: () => [],
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));

const con = (premio: object) =>
  ({ id: "RF-00001", paso: 1, actualizado: "2026-12-30T10:00:00-05:00", premio: { nombre: "Bicicleta", fotos: 0, tieneVideo: false, ...premio }, evidencias: [] }) as unknown as BorradorRifa;

async function montar(borrador: BorradorRifa | null) {
  const guardados: BorradorRifa[] = [];
  const repo: RepositorioRifadores = {
    ...crearRepositorioEjemplo({ latencia: 0 }),
    origen: "api",
    obtenerBorrador: async () => borrador,
    guardarBorrador: async (b) => {
      guardados.push(b);
      return b;
    },
    leerArchivo: async () => new ArrayBuffer(4),
  } as RepositorioRifadores;
  const r = await render(
    <ProveedorRepositorio repositorio={repo}>
      <ProveedorApp altaInicial>
        <ProveedorBorrador hoy={HOY_CREACION}>
          <PremioUnico />
        </ProveedorBorrador>
      </ProveedorApp>
    </ProveedorRepositorio>,
  );
  await screen.findByLabelText("Nombre del premio");
  return { guardados, cerrar: r.unmount };
}
const foto = (n: number) => archivoLista(`${n}.jpg`, 10, { referencia: `ARC-${n}` });
const ultimo = (g: BorradorRifa[]) => g[g.length - 1]?.premio;

it("cada foto que termina de subir se guarda sin tocar «Siguiente», en orden y con lo escrito", async () => {
  const { guardados } = await montar(con({}));
  await act(async () => cambiarF5({ fotos: [foto(1), { ...foto(2), estado: "subiendo", referencia: undefined }] }));
  await waitFor(() => expect(ultimo(guardados)).toMatchObject({ nombre: "Bicicleta", fotos: 1, fotosRef: ["ARC-1"] }), { timeout: 3000 });
  await act(async () => cambiarF5({ fotos: [foto(2), foto(1)], video: archivoLista("v.mp4", 10, { referencia: "ARC-V" }) }));
  await waitFor(() => expect(ultimo(guardados)).toMatchObject({ fotosRef: ["ARC-2", "ARC-1"], videoRef: "ARC-V", tieneVideo: true }), { timeout: 3000 });
});

it("salir enseguida también guarda", async () => {
  const { guardados, cerrar } = await montar(con({}));
  await act(async () => cambiarF5({ fotos: [foto(3)] }));
  expect(guardados).toHaveLength(0);
  await cerrar();
  await waitFor(() => expect(ultimo(guardados)).toMatchObject({ fotosRef: ["ARC-3"] }));
});

it("abrir un borrador con fotos no lo vuelve a guardar, y quitar el video sí", async () => {
  const { guardados } = await montar(con({ fotos: 1, fotosRef: ["ARC-1"], tieneVideo: true, videoRef: "ARC-V" }));
  expect(leerF5().fotos.map((f) => f.referencia)).toEqual(["ARC-1"]);
  await act(() => new Promise((r) => setTimeout(r, 800)));
  expect(guardados).toHaveLength(0);
  // Al reabrir no se sabe cuánto dura ni cuánto pesa: no se inventa.
  expect(screen.getByText("Ya está subido")).toBeTruthy();
  expect(screen.queryByText(/KB|0:00/)).toBeNull();
  await act(async () => cambiarF5({ video: null }));
  await waitFor(() => expect(ultimo(guardados)).toMatchObject({ tieneVideo: false }), { timeout: 3000 });
  expect(ultimo(guardados)?.videoRef).toBeUndefined();
});

it("una rifa nueva empieza sin los archivos de la anterior", async () => {
  cambiarF5({ fotos: [foto(9)] });
  await montar(null);
  expect(leerF5().fotos).toHaveLength(0);
});
