/** El `fetch` de Expo arma el envío así: con `{uri}` solo, falla antes de salir del teléfono. */
import { crearRepositorioApi } from "@clover/datos-compradores/api";
import { convertFormDataAsync } from "expo/src/winter/fetch/convertFormData";

type Parte = [string, string | { name: string; type: string; bytes?: () => Promise<Uint8Array> }];

/** Como el de React Native con el arreglo de Expo: guarda lo que le den, sin volverlo texto. */
class FormDataDelTelefono {
  _parts: Parte[] = [];
  append(nombre: string, valor: Parte[1]) {
    this._parts.push([nombre, valor]);
  }
}
const entorno = globalThis as { FormData?: unknown };
const original = entorno.FormData;
beforeAll(() => void (entorno.FormData = FormDataDelTelefono));
afterAll(() => void (entorno.FormData = original));

async function cuerpoDe(leerArchivo?: (uri: string) => Promise<Uint8Array>): Promise<string> {
  let partes: Parte[] = [];
  const repo = crearRepositorioApi({
    baseUrl: "http://servidor",
    token: () => "t",
    ...(leerArchivo ? { leerArchivo } : {}),
    fetch: (async (_url: string, init: { body: FormData }) => {
      partes = (init.body as unknown as { _parts: Parte[] })._parts;
      return { ok: false, status: 500, headers: new Headers(), text: async () => "{}", json: async () => ({}) };
    }) as unknown as typeof fetch,
  });
  await repo.leerDocumento({ frente: { uri: "file:///fotos/cedula.jpg", tipo: "image/jpeg" } }).catch(() => undefined);
  const { body } = await convertFormDataAsync({ entries: () => partes } as unknown as FormData, "limite");
  return Buffer.from(body).toString("latin1");
}

it("la foto de la cédula sale con su contenido", async () => {
  const cuerpo = await cuerpoDe(async () => new Uint8Array(Buffer.from("FOTO-DE-VERDAD")));
  expect(cuerpo).toContain('name="archivo"; filename="cedula.jpg"');
  expect(cuerpo).toContain("image/jpeg");
  expect(cuerpo).toContain("FOTO-DE-VERDAD");
});

it("sin los bytes, Expo no puede enviarla", async () => {
  await expect(cuerpoDe()).rejects.toThrow("Unsupported FormDataPart");
});
