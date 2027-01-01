// @vitest-environment node
import { existsSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { beforeAll, describe, expect, it } from "vitest";

/**
 * Contrato entre @clover/ui-web y @clover/ui-movil (docs-ui/CONTRATO.md): los mismos componentes con las mismas
 * props de contenido. Si agregas una prop en un lado, agrégala en el otro. Solo si de verdad es de una plataforma
 * va en las listas de abajo.
 */

/** Atributos y eventos propios de cada plataforma, en cualquier componente. */
const SOLO_WEB = new Set([
  "alAlternar", "alPresionar", "alt", "className", "children", "como", "comoEnlace", "enLinea", "enlaces", "estadoSistema",
  "fija", "href", "hrefCompra", "idControl", "idPanel", "nivelTitulo",
]);
const SOLO_MOVIL = new Set([
  "contentContainerStyle", "etiqueta", "interactivo", "margenInferior", "marcador", "onChangeText", "onPress", "ref", "style", "testID",
]);

/** Diferencias conocidas, una por una. */
const DIFERENCIAS: Record<string, { web?: string[]; movil?: string[] }> = {
  // En la app la caja abre la pantalla del buscador y llega lista para escribir; en la web el panel sale ahí mismo.
  Buscador: { movil: ["alTocar", "enfocar"] },
  Icono: { movil: ["color"] },
  PatronGiro: { web: ["alto", "ancho"] },
  GrupoOpciones: { web: ["deshabilitado", "error", "nombre"] },
  // En la app la hoja también sale encima del en vivo y lleva la lista a un punto.
  HojaInferior: { movil: ["bloqueada", "lista", "sobreVideo"] },
  Interruptor: { movil: ["etiquetaVisible"] },
  Chip: { movil: ["discontinuo"] },
  // En la web el navegador escoge el tamaño y cuándo bajarla; en el celular lo decide el propio componente.
  FotoPremio: { web: ["medida", "prioritaria", "alFallar", "areaPatron"], movil: ["tono"] },
  SelloGarantias: { movil: ["transparente"] },
  Numero: { movil: ["ancho"] },
  CuadriculaNumeros: { web: ["columnas"] },
  LineaResponsable: { web: ["alineacion"] },
  AvisoBloqueo: { movil: ["icono", "titulo"] },
  // En el celular la destacada no lleva el botón largo: solo «Elegir».
  TarjetaRifa: { web: ["textoElegir"] },
  Calendario: { movil: ["ayudaHora", "horas", "mesInicial"] },
  MarcoCamara: { movil: ["alAbrirAjustes", "alto"] },
  Redactar: { movil: ["alDetener"] },
  // En el celular abre el teclado al llegar.
  CodigoVerificacion: { movil: ["autoFocus"] },
  // En la web el tamaño va por estilos; en el celular el dibujo se exporta como imagen.
  Qr: { movil: ["dibujo", "tamano"] },
};

/** Componentes que solo existen en una plataforma. */
const COMPONENTES_WEB = [
  "AreaPanel", "Acciones", "BarraLote", "BarraSitio", "BotonComoBoton", "BotonComoEnlace", "CabeceraPanel", "Cifra", "ColaPanel", "Datos", "Detalle",
  "Documentos", "FilaCola", "MenuLateral", "MenuSitio", "MesaPanel", "Paginacion", "PestanasPanel", "Pliegue", "SeccionDetalle", "SoloLectura", "SugerenciaAsistente", "Tabla",
];
const COMPONENTES_MOVIL = ["BloqueCombo", "CajaIcono", "CeldaNumero", "DesplazableTeclado", "Giro", "ProveedorClover", "ProveedorTema", "QrMarcador", "SobreTeclado", "VisorMedios"];

type Firmas = Record<string, string[]>;

function firmas(paquete: string): Firmas {
  const raiz = path.resolve(import.meta.dirname, "../..", paquete);
  const { config } = ts.readConfigFile(path.join(raiz, "tsconfig.json"), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, raiz);
  const entrada = ["src/index.ts", "src/index.tsx"].map((f) => path.join(raiz, f)).find((f) => existsSync(f))!;
  const programa = ts.createProgram([entrada], { ...options, noEmit: true });
  const tipos = programa.getTypeChecker();
  const modulo = tipos.getSymbolAtLocation(programa.getSourceFile(entrada)!)!;
  const salida: Firmas = {};
  for (const e of tipos.getExportsOfModule(modulo)) {
    if (!e.name.endsWith("Props")) continue;
    const real = e.flags & ts.SymbolFlags.Alias ? tipos.getAliasedSymbol(e) : e;
    salida[e.name.slice(0, -"Props".length)] = tipos
      .getDeclaredTypeOfSymbol(real)
      .getProperties()
      // Los atributos heredados de HTML o de React Native no son parte del contrato.
      .filter((p) => p.declarations?.some((d) => !d.getSourceFile().fileName.includes("node_modules")))
      .map((p) => p.name);
  }
  return salida;
}

describe("contrato entre web y móvil", () => {
  let web: Firmas;
  let movil: Firmas;
  beforeAll(() => {
    web = firmas("ui-web");
    movil = firmas("ui-movil");
  }, 60_000);

  it("los dos paquetes tienen los mismos componentes", () => {
    expect(Object.keys(web).length).toBeGreaterThan(40);
    expect(Object.keys(web).filter((c) => !movil[c]).sort()).toEqual([...COMPONENTES_WEB].sort());
    expect(Object.keys(movil).filter((c) => !web[c]).sort()).toEqual([...COMPONENTES_MOVIL].sort());
  });

  it("cada componente recibe las mismas props de contenido", () => {
    const distintas: string[] = [];
    for (const c of Object.keys(web).filter((k) => movil[k])) {
      const permitido = DIFERENCIAS[c];
      for (const p of web[c]!) if (!movil[c]!.includes(p) && !SOLO_WEB.has(p) && !permitido?.web?.includes(p)) distintas.push(`${c}.${p} solo está en web`);
      for (const p of movil[c]!) if (!web[c]!.includes(p) && !SOLO_MOVIL.has(p) && !permitido?.movil?.includes(p)) distintas.push(`${c}.${p} solo está en móvil`);
    }
    expect(distintas).toEqual([]);
  });
});
