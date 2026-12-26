/**
 * Puerta de la cámara para C13 y C15: Permiso previo propio (pantalla blanca) → diálogo del sistema →
 * visor, o el estado «La cámara está desactivada» con «Abrir ajustes del teléfono».
 * Si la app vuelve de Ajustes con el permiso activado, el visor se abre solo.
 * En web, si el navegador no tiene cámara, se muestra el mismo estado negado (no se rompe).
 */
import { CameraView } from "expo-camera";
import { useEffect, useState, type ReactNode } from "react";
import { AppState, Platform, View } from "react-native";
import { Cabecera, Cargando, Desplazable, Pantalla } from "@/locales";
import { PermisoNegado, PermisoPrevio, usePermiso } from "@/permisos/permisos";
import { margen } from "@/tema";

export interface TextosCamara {
  previa: { texto: string; puntos?: string[] };
  negado: { texto: string; alternativa: { texto: string; onPress: () => void } };
}

export function ConCamara({ textos, onCerrar, onAhoraNo, children }: { textos: TextosCamara; onCerrar: () => void; onAhoraNo: () => void; children: ReactNode }) {
  const { estado, solicitar, refrescar } = usePermiso("camara");
  const [disponible, setDisponible] = useState<boolean | null>(Platform.OS === "web" ? null : true);

  useEffect(() => {
    // Esa consulta solo existe en la web: en el teléfono falla siempre y parecía que la cámara estaba apagada.
    if (Platform.OS !== "web") return;
    let vivo = true;
    CameraView.isAvailableAsync()
      .then((v) => vivo && setDisponible(v))
      .catch(() => vivo && setDisponible(false));
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (e) => {
      if (e === "active") void refrescar();
    });
    return () => sub.remove();
  }, [refrescar]);

  if (estado === "concedido" && disponible !== false) return <>{children}</>;

  const negado = estado === "negado" || estado === "bloqueado" || disponible === false;
  return (
    <Pantalla>
      <Cabecera onAtras={onCerrar} iconoAtras="cerrar" etiquetaAtras="Cerrar" />
      {estado === "desconocido" || disponible === null ? (
        <Cargando texto="Abriendo la cámara…" />
      ) : (
        <Desplazable>
          <View style={{ marginHorizontal: -margen }}>
            {negado ? (
              <PermisoNegado forma="camara" titulo="La cámara está desactivada" texto={textos.negado.texto} alternativa={textos.negado.alternativa} />
            ) : (
              <PermisoPrevio
                forma="camara"
                titulo="Necesitamos tu cámara"
                texto={textos.previa.texto}
                puntos={textos.previa.puntos}
                boton="Continuar"
                onPermitir={() => void solicitar()}
                onAhoraNo={onAhoraNo}
              />
            )}
          </View>
        </Desplazable>
      )}
    </Pantalla>
  );
}
