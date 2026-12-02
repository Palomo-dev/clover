import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { Cargando } from "@/locales";
import { AvisoSesion } from "@/navegacion/AvisoSesion";
import { HojaCrear } from "@/navegacion/HojaCrear";
import { color, nombreFuente } from "@/tema";
import geist from "@clover/tokens/fuentes/Geist-VariableFont_wght.ttf";
import geistMono from "@clover/tokens/fuentes/GeistMono-VariableFont_wght.ttf";

/* Geist y Geist Mono variables (@clover/tokens/fuentes) registradas con los nombres de familiaMovil. */
const fuentes = {
  [nombreFuente.regular]: geist,
  [nombreFuente.medio]: geist,
  [nombreFuente.seminegrita]: geist,
  [nombreFuente.mono]: geistMono,
};

/** En el teléfono se espera a Geist como mucho este tiempo; después se muestra con la fuente del sistema. */
const ESPERA_FUENTES_MS = 3000;

export default function Raiz() {
  const [cargadas, error] = useFonts(fuentes);
  const [sinEsperar, setSinEsperar] = useState(Platform.OS === "web");
  useEffect(() => {
    if (sinEsperar) return;
    const t = setTimeout(() => setSinEsperar(true), ESPERA_FUENTES_MS);
    return () => clearTimeout(t);
  }, [sinEsperar]);
  // En web no se bloquea: la pantalla sale ya y Geist entra al llegar (font-display del navegador).
  const listo = cargadas || Boolean(error) || sinEsperar;
  return (
    <SafeAreaProvider>
      <ProveedorRepositorio>
        <ProveedorApp>
          <StatusBar style="dark" />
          {!listo ? (
            <Cargando />
          ) : (
            <View style={{ flex: 1, backgroundColor: color.papel }}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.papel } }} />
              <HojaCrear />
              <AvisoSesion />
            </View>
          )}
        </ProveedorApp>
      </ProveedorRepositorio>
    </SafeAreaProvider>
  );
}
