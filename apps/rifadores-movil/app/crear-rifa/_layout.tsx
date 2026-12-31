import { Stack } from "expo-router";
import { HOY_CREACION } from "@clover/datos-rifadores";
import { ProveedorBorrador } from "@/estado/borrador";
import { Traducida } from "@/idiomas";
import { claro } from "@/tema";

/**
 * Asistente de crear rifa (R7 a R12): pila sin pestañas con el borrador compartido.
 * Con datos de ejemplo, «hoy» es el del recorrido del diseño (10/11/2026); con la API lo dice el servidor.
 */
export default function LayoutCrearRifa() {
  return (
    <ProveedorBorrador hoy={HOY_CREACION}>
      <Traducida>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: claro.pagina } }} />
      </Traducida>
    </ProveedorBorrador>
  );
}
