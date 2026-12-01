/**
 * C16 · Permiso de notificaciones (pantalla previa, `/notificaciones/permiso`). Explica para qué
 * son y luego muestra el diálogo del sistema. Si se niega, vuelve a C16, que muestra el aviso de
 * permiso negado. «Ahora no» no cuenta como negar.
 */
import { router } from "expo-router";
import { View } from "react-native";
import { useApp } from "@/estado/app";
import { Cabecera, Desplazable, Pantalla } from "@/locales";
import { PermisoPrevio, usePermiso } from "@/permisos/permisos";

export default function C16Permiso() {
  const { marcarNotificacionesPreguntadas } = useApp();
  const { solicitar } = usePermiso("notificaciones");
  const cerrar = () => (router.canGoBack() ? router.back() : router.replace("/perfil/cuenta"));

  async function activar() {
    await solicitar();
    marcarNotificacionesPreguntadas();
    cerrar();
  }

  return (
    <Pantalla>
      <Cabecera onAtras={cerrar} iconoAtras="cerrar" etiquetaAtras="Cerrar" />
      <Desplazable>
        <View style={{ marginHorizontal: -16 }}>
          <PermisoPrevio
            forma="notificaciones"
            titulo="Te avisamos lo importante"
            texto="Activa las notificaciones para saber el resultado de tus sorteos, los pasos para reclamar un premio y los mensajes de los rifadores. Tú eliges cuáles recibir."
            boton="Activar notificaciones"
            onPermitir={() => void activar()}
            onAhoraNo={cerrar}
          />
        </View>
      </Desplazable>
    </Pantalla>
  );
}
