import geist from "@clover/tokens/fuentes/Geist-VariableFont_wght.ttf";
import geistMono from "@clover/tokens/fuentes/GeistMono-VariableFont_wght.ttf";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { Cargando } from "@/locales";
import { configurarNotificaciones } from "@/permisos/permisos";
import { color, fuente } from "@/tema";

/* Geist y Geist Mono variables (@clover/tokens/fuentes) registradas con los nombres de familiaMovil. */
const fuentes = {
  [fuente.regular]: geist,
  [fuente.medio]: geist,
  [fuente.seminegrita]: geist,
  [fuente.mono]: geistMono,
};

export default function Raiz() {
  const [cargadas, error] = useFonts(fuentes);
  useEffect(() => configurarNotificaciones(), []);
  return (
    <SafeAreaProvider>
      <ProveedorRepositorio>
        <ProveedorApp>
          {!cargadas && !error ? (
            <Cargando />
          ) : (
            <View style={{ flex: 1, backgroundColor: color.papel }}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.papel } }}>
                <Stack.Screen name="(pestanas)" />
                <Stack.Screen name="intereses" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
                <Stack.Screen name="ingreso" options={{ presentation: "modal" }} />
                <Stack.Screen name="grupo/nuevo" options={{ presentation: "modal" }} />
                <Stack.Screen name="reportar" options={{ presentation: "modal" }} />
                <Stack.Screen name="reclamo/nuevo" options={{ presentation: "modal" }} />
                <Stack.Screen name="compra/[reserva]/boleto" options={{ gestureEnabled: false }} />
                <Stack.Screen name="verificacion/[boletoId]/camara" options={{ presentation: "fullScreenModal" }} />
                <Stack.Screen name="verificacion/[boletoId]/selfie" options={{ presentation: "fullScreenModal" }} />
                <Stack.Screen name="verificar/escaner" options={{ presentation: "fullScreenModal" }} />
              </Stack>
            </View>
          )}
        </ProveedorApp>
      </ProveedorRepositorio>
    </SafeAreaProvider>
  );
}
