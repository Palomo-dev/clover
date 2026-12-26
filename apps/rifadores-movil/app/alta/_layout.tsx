/**
 * Pila del alta (Flujo 4). R3.0 y R4 no se cierran deslizando (puntos sin retorno); las
 * capturas y el permiso de cámara se abren como modales de pantalla completa que se cierran
 * con «cerrar», para no perder una captura a medias por un gesto.
 */
import { Stack } from "expo-router";
import { claro } from "@/tema";

const modal = { presentation: "fullScreenModal", gestureEnabled: false } as const;

export default function LayoutAlta() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: claro.pagina } }}>
      <Stack.Screen name="bienvenida" />
      <Stack.Screen name="ingresar" />
      <Stack.Screen name="registro" />
      <Stack.Screen name="codigo" />
      <Stack.Screen name="verificacion/index" options={{ gestureEnabled: false }} />
      <Stack.Screen name="verificacion/permiso" options={modal} />
      <Stack.Screen name="verificacion/cedula" options={modal} />
      <Stack.Screen name="verificacion/biometria" options={modal} />
      <Stack.Screen name="verificacion/selfie" options={modal} />
      <Stack.Screen name="verificacion/videollamada" options={modal} />
      <Stack.Screen name="estado" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
