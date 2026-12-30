import { ProveedorClover } from "@clover/ui-movil";
import { Stack } from "expo-router";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ProveedorRepositorio } from "@/datos/repositorio";
import { ProveedorApp } from "@/estado/app";
import { ProveedorIdioma } from "@/idiomas";
import { AvisoSesion } from "@/navegacion/AvisoSesion";
import { AvisosDelTelefono } from "@/navegacion/AvisosDelTelefono";
import { HojaCrear } from "@/navegacion/HojaCrear";
import { claro } from "@/tema";

export default function Raiz() {
  return (
    <SafeAreaProvider>
      <ProveedorRepositorio>
        <ProveedorApp>
          <ProveedorIdioma>
            <ProveedorClover>
              <View style={{ flex: 1, backgroundColor: claro.pagina }}>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: claro.pagina } }} />
                <HojaCrear />
                <AvisoSesion />
                <AvisosDelTelefono />
              </View>
            </ProveedorClover>
          </ProveedorIdioma>
        </ProveedorApp>
      </ProveedorRepositorio>
    </SafeAreaProvider>
  );
}
