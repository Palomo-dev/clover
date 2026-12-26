import { ProveedorClover } from "@clover/ui-movil";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { CuentaParaSeguir } from "@/estado/CuentaParaSeguir";
import { SesionReemplazada } from "@/estado/SesionReemplazada";
import { configurarNotificaciones } from "@/permisos/permisos";
import { AlTocarNotificacion } from "@/permisos/notificaciones";
import { claro } from "@/tema";

export default function Raiz() {
  useEffect(() => configurarNotificaciones(), []);
  return (
    <SafeAreaProvider>
      <ProveedorRepositorio>
        <ProveedorApp>
          <ProveedorClover>
            <View style={{ flex: 1, backgroundColor: claro.pagina }}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: claro.pagina } }}>
                <Stack.Screen name="(pestanas)" />
                <Stack.Screen name="bienvenida" options={{ animation: "fade" }} />
                <Stack.Screen name="intereses" options={{ animation: "fade", gestureEnabled: false }} />
                <Stack.Screen name="ingreso" options={{ presentation: "modal" }} />
                <Stack.Screen name="grupo/nuevo" options={{ presentation: "modal" }} />
                <Stack.Screen name="reportar" options={{ presentation: "modal" }} />
                <Stack.Screen name="reclamo/nuevo" options={{ presentation: "modal" }} />
                <Stack.Screen name="compra/[reserva]/boleto" options={{ gestureEnabled: false }} />
                <Stack.Screen name="verificacion/[boletoId]/camara" options={{ presentation: "fullScreenModal" }} />
                <Stack.Screen name="verificacion/[boletoId]/selfie" options={{ presentation: "fullScreenModal" }} />
                <Stack.Screen name="verificar/escaner" options={{ presentation: "fullScreenModal" }} />
              </Stack>
              <AlTocarNotificacion />
              <CuentaParaSeguir />
              <SesionReemplazada />
            </View>
          </ProveedorClover>
        </ProveedorApp>
      </ProveedorRepositorio>
    </SafeAreaProvider>
  );
}
