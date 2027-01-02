/**
 * Atrás después de verificar la identidad, con el navegador de verdad: la verificación tapa las pestañas y al seguir a
 * la entrega tiene que quedarse en Boletos. Antes abría otra copia de las pestañas en Descubrir.
 */
import { useEffect } from "react";
import { Stack, Tabs, router, usePathname, useSegments } from "expo-router";
import { act, renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import { seguirEnElBoleto, volverAlBoleto } from "@/navegacion/volver";

jest.setTimeout(180000);

let aqui = "";
function Mira() {
  const ruta = usePathname();
  const pestana = useSegments().find((s) => s === "(boletos)" || s === "(descubrir)") ?? "suelta";
  useEffect(() => {
    aqui = `${ruta} ${pestana}`;
  });
  return null;
}
const pantalla = (texto: string) =>
  function Pantalla() {
    return <Text>{texto}</Text>;
  };
/** Las mismas carpetas de `app/`, con lo justo. */
const RUTAS = {
  _layout: () => (
    <>
      <Mira />
      <Stack />
    </>
  ),
  "(pestanas)/_layout": () => (
    <Tabs backBehavior="initialRoute">
      <Tabs.Screen name="(descubrir)" />
      <Tabs.Screen name="(boletos)" />
    </Tabs>
  ),
  "(pestanas)/(descubrir,boletos)/_layout": {
    unstable_settings: { descubrir: { anchor: "descubrir" }, boletos: { anchor: "boletos" } },
    default: () => <Stack />,
  },
  "(pestanas)/(descubrir)/descubrir": pantalla("descubrir"),
  "(pestanas)/(boletos)/boletos": pantalla("boletos"),
  "(pestanas)/(descubrir,boletos)/boleto/[id]": pantalla("boleto"),
  "(pestanas)/(descubrir,boletos)/premio/[id]/index": pantalla("premio"),
  "(pestanas)/(descubrir,boletos)/premio/[id]/entrega": pantalla("entrega"),
  "verificacion/[id]": pantalla("verificacion"),
};
const hacer = async (f: () => void) => {
  await act(async () => f());
};
const abrir = async (ruta: string) => {
  await renderRouter(RUTAS as never, { initialUrl: ruta });
};
const atras = async () => {
  await hacer(() => router.back());
  return aqui;
};

it("del premio a verificarse y de ahí a la entrega: atrás vuelve al premio, al boleto y a Boletos", async () => {
  await abrir("/descubrir");
  await hacer(() => router.navigate("/boletos"));
  await hacer(() => router.push("/boleto/1"));
  await hacer(() => router.push("/premio/1"));
  await hacer(() => router.push("/verificacion/1"));
  await hacer(() => seguirEnElBoleto("/premio/1/entrega"));
  expect(aqui).toBe("/premio/1/entrega (boletos)");
  expect([await atras(), await atras(), await atras()]).toEqual(["/premio/1 (boletos)", "/boleto/1 (boletos)", "/boletos (boletos)"]);
});

it("si la verificación se abrió desde un aviso, sin nada detrás, también queda en Boletos", async () => {
  await abrir("/verificacion/1");
  await hacer(() => seguirEnElBoleto("/premio/1/entrega"));
  expect(aqui).toBe("/premio/1/entrega (boletos)");
  expect(await atras()).toBe("/boletos (boletos)");
});

it("atrás sin nada detrás: al premio, en Boletos", async () => {
  await abrir("/verificacion/1");
  await hacer(() => volverAlBoleto("/premio/1"));
  expect(aqui).toBe("/premio/1 (boletos)");
  expect(await atras()).toBe("/boletos (boletos)");
});
