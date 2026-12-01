/**
 * R3.P · Permiso de cámara: pantalla previa propia → diálogo del sistema → captura, o estado
 * de permiso negado con «Abrir Ajustes». En web el diálogo del sistema es simulado.
 * `?destino=` frente · reverso · selfie · certificado (R2) · certificacion (R5)
 * `?variante=` previa (por defecto) · dialogo · negado
 */
import { Camera } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { cloneElement, isValidElement, useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform, StyleSheet, View } from "react-native";
import { Boton, Pantalla, Texto } from "@/locales";
import { usePermiso } from "@/permisos";
import { espacio } from "@/tema";
import { elegirDeFotos, pedirVideollamada } from "@/flujos/f4/acciones";
import { CajaIcono, Enlace, HojaVideollamada, ListaIconos, PieConEnlace } from "@/flujos/f4/componentes";
import { cambiarAlta } from "@/flujos/f4/estado";
import { atrasO } from "@/flujos/f4/navegar";

/** Texto propio del diálogo de iOS (`NSCameraUsageDescription` de f4.md). */
const DIALOGO_CAMARA = {
  titulo: "“Clover” quiere acceder a la cámara.",
  texto: "Para fotografiar tus documentos, tu cédula y la selfie de la verificación de identidad.",
};

type Destino = "frente" | "reverso" | "selfie" | "certificado" | "certificacion";

export default function PermisoCamara() {
  const { destino: d, variante } = useLocalSearchParams<{ destino?: string; variante?: string }>();
  const destino: Destino = (["frente", "reverso", "selfie", "certificado", "certificacion"] as const).includes(d as Destino)
    ? (d as Destino)
    : "frente";
  const camara = usePermiso("camara");
  const [negadoAqui, setNegado] = useState(variante === "negado");
  // Si el permiso ya estaba negado (p. ej. se quitó desde Ajustes), se muestra el estado negado.
  const negado = negadoAqui || (camara.estado === "negado" && variante !== "dialogo");
  const [videollamada, setVideollamada] = useState(false);
  const esCedula = destino === "frente" || destino === "reverso";

  const abrirCaptura = useCallback(() => {
    if (destino === "frente" || destino === "reverso") router.replace(`/alta/verificacion/cedula?cara=${destino}&variante=capturando`);
    else if (destino === "selfie") router.replace("/alta/verificacion/selfie?variante=capturando");
    else atrasO("/alta/registro");
  }, [destino]);

  const continuar = async () => {
    const e = await camara.pedir();
    if (e === "concedido") abrirCaptura();
    else setNegado(true);
  };

  // Variante «dialogo»: abre el diálogo del sistema al entrar.
  useEffect(() => {
    if (variante !== "dialogo") return;
    const t = setTimeout(() => void camara.pedir().then((e) => (e === "concedido" ? abrirCaptura() : setNegado(true))), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variante]);


  // Al volver de Ajustes con el permiso activo, la captura se abre sola.
  useEffect(() => {
    if (!negado || Platform.OS === "web") return;
    const s = AppState.addEventListener("change", (a) => {
      if (a !== "active") return;
      void Camera.getCameraPermissionsAsync().then((r) => {
        if (r.granted) abrirCaptura();
      });
    });
    return () => s.remove();
  }, [negado, abrirCaptura]);

  const subirDesdeFotos = async () => {
    if (!esCedula) return;
    const uri = await elegirDeFotos();
    if (!uri) return;
    cambiarAlta((e) => ({ fotos: { ...e.fotos, [destino]: uri } }));
    router.replace(`/alta/verificacion/cedula?cara=${destino}&variante=lista`);
  };

  const dialogo = isValidElement(camara.dialogo) ? cloneElement(camara.dialogo, DIALOGO_CAMARA as never) : camara.dialogo;

  if (negado) {
    return (
      <Pantalla
        cabecera={{ cerrar: () => atrasO("/alta/verificacion") }}
        accion={
          <>
            <Boton texto="Abrir Ajustes" bloque onPress={() => void Linking.openSettings().catch(() => undefined)} />
            {esCedula ? <Boton texto="Subir desde Fotos" variante="secundario" bloque onPress={() => void subirDesdeFotos()} /> : null}
            <View style={{ alignItems: "center" }}>
              <Enlace texto="Verifícate por videollamada" centrado onPress={() => setVideollamada(true)} />
            </View>
          </>
        }
      >
        <View style={estilos.cuerpo}>
          <CajaIcono icono="camara-no" tamano={80} tamanoIcono={48} />
          <Texto nivel="h2">La cámara está desactivada para Clover</Texto>
          <Texto>Sin la cámara no podemos hacer la selfie en vivo. Actívala en Ajustes, en Clover, Cámara, y vuelve aquí.</Texto>
        </View>
        <HojaVideollamada visible={videollamada} onCerrar={() => setVideollamada(false)} onPedir={pedirVideollamada} />
      </Pantalla>
    );
  }

  return (
    <Pantalla
      cabecera={{ cerrar: () => atrasO("/alta/verificacion") }}
      accion={
        <>
          <Boton texto="Continuar" bloque onPress={() => void continuar()} />
          <PieConEnlace enlace="Ahora no" onPress={() => atrasO("/alta/verificacion")} />
        </>
      }
    >
      <View style={estilos.cuerpo}>
        <CajaIcono icono="camara" tamano={80} tamanoIcono={48} />
        <Texto nivel="h2">Clover necesita tu cámara</Texto>
        <Texto>
          La usamos para fotografiar tus documentos, tu cédula y la selfie de la verificación. Solo se enciende cuando tú lo pides.
        </Texto>
        <ListaIconos
          items={[
            { icono: "documento", texto: "Fotos de certificados y documentos que te pidamos." },
            { icono: "cedula", texto: "Fotos de tu cédula, por ambas caras." },
            { icono: "prueba-vida", texto: "Una selfie en vivo para confirmar que eres tú." },
            { icono: "candado", texto: "No grabamos nada fuera de estos pasos." },
          ]}
        />
        <Texto nivel="pie" tono="secundario">
          Ahora tu celular te pedirá el permiso.
        </Texto>
      </View>
      {dialogo}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  cuerpo: { gap: espacio[4], paddingTop: espacio[2] },
});
