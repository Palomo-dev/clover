/** Un selector que iOS canceló sin avisar no deja a la persona sin poder elegir su archivo. */
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { abrirArchivos } from "@/datos/selector";

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({ File: { pickFileAsync: jest.fn() } }));

const directo = jest.mocked(DocumentPicker.getDocumentAsync);
const otraVia = File.pickFileAsync as unknown as jest.Mock;
const atascado = new Error("Calling the 'getDocumentAsync' function has failed\n→ Caused by: Different document picking in progress. Await other document picking first");
const PDF = { type: ["application/pdf"] };

beforeEach(() => jest.clearAllMocks());

it("si el selector quedó atascado, abre los archivos por la otra vía", async () => {
  directo.mockRejectedValue(atascado);
  otraVia.mockResolvedValue({ canceled: false, result: { uri: "file:///c.pdf", name: "c.pdf", size: 9, type: "application/pdf", lastModified: 1 } });
  expect(await abrirArchivos(PDF)).toEqual({ canceled: false, assets: [{ uri: "file:///c.pdf", name: "c.pdf", size: 9, mimeType: "application/pdf", lastModified: 1 }] });
  expect(otraVia).toHaveBeenCalledWith({ mimeTypes: ["application/pdf"] });
});

it("si la otra vía tampoco abre, lo dice; si la persona la cierra, no es un error", async () => {
  directo.mockRejectedValue(atascado);
  otraVia.mockResolvedValue({ canceled: true, result: null });
  await expect(abrirArchivos(PDF)).rejects.toBe(atascado);
  otraVia.mockImplementation(() => new Promise((listo) => setTimeout(() => listo({ canceled: true, result: null }), 350)));
  expect(await abrirArchivos(PDF)).toEqual({ canceled: true, assets: null });
});

it("cuando el selector abre bien, no se usa la otra vía", async () => {
  directo.mockResolvedValue({ canceled: true, assets: null });
  await abrirArchivos(PDF);
  directo.mockRejectedValue(new Error("Unable to get file size"));
  await expect(abrirArchivos(PDF)).rejects.toThrow("Unable to get file size");
  expect(otraVia).not.toHaveBeenCalled();
});
