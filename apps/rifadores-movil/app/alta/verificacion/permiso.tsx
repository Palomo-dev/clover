/**
 * R3.P · Permiso de cámara: pantalla previa propia → diálogo del sistema → captura, o estado
 * de permiso negado con «Abrir Ajustes». En web el diálogo del sistema es simulado.
 * `?destino=` frente · reverso · selfie · certificado (R2) · certificacion (R5)
 * `?variante=` previa (por defecto) · dialogo · negado
 */
import { Camera } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { Boton, Pantalla, Vacio } from "@/locales";
import { usePermiso } from "@/permisos";
import { elegirDeFotos } from "@/flujos/f4/acciones";
import { Chulos } from "@/flujos/f4/componentes";
import { cambiarAlta } from "@/flujos/f4/estado";
import { atrasO } from "@/flujos/f4/navegar";

const DESTINOS = ["frente", "reverso", "selfie", "certificado", "certificacion"] as const;
type Destino = (typeof DESTINOS)[number];

export default function PermisoCamara() {
  const { destino: d, variante } = useLocalSearchParams<{ destino?: string; variante?: string }>();
  const destino: Destino = DESTINOS.includes(d as Destino) ? (d as Destino) : "frente";
  const esCedula = destino === "frente" || destino === "reverso";
  const esDocumento = destino === "certificado" || destino === "certificacion";
  const camara = usePermiso("camara", esDocumento ? { texto: "Para tomar fotos de los documentos que te pedimos." } : undefined);
  const [negadoAqui, setNegado] = useState(variante === "negado");
  // Si el permiso ya estaba negado (p. ej. se quitó desde Ajustes), se muestra el estado negado.
  const negado = negadoAqui || (camara.estado === "negado" && variante !== "dialogo");
  const salir = () => atrasO(destino === "certificado" ? "/alta/registro" : destino === "certificacion" ? "/cuenta/datos-bancarios" : "/alta/verificacion");

  const abrirCaptura = useCallback(() => {
    if (destino === "frente" || destino === "reverso") router.replace(`/alta/verificacion/cedula?cara=${destino}&variante=capturando`);
    else if (destino === "selfie") router.replace("/alta/verificacion/selfie?variante=capturando");
    else atrasO(destino === "certificado" ? "/alta/registro" : "/cuenta/datos-bancarios");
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

  if (negado) {
    return (
      <Pantalla cabecera={{ cerrar: salir }}>
        <Vacio
          icono="camara-no"
          titulo={"La cámara\nestá desactivada"}
          texto="Actívala en Ajustes, Clover, Cámara. Al volver sigues donde ibas."
          accion={
            <>
              {esDocumento ? null : <Chulos textos={[...(esCedula ? ["También puedes subir la cédula desde tus fotos"] : []), "O verificarte por videollamada"]} />}
              <Boton texto="Abrir Ajustes" bloque onPress={() => void Linking.openSettings().catch(() => undefined)} />
              {esCedula ? <Boton texto="Subir desde Fotos" variante="secundario" bloque onPress={() => void subirDesdeFotos()} /> : null}
              {esDocumento ? null : <Boton texto="Verificarme por videollamada" variante="secundario" bloque onPress={() => router.push("/alta/verificacion/videollamada")} />}
            </>
          }
        />
      </Pantalla>
    );
  }

  return (
    <Pantalla cabecera={{ cerrar: salir }}>
      <Vacio
        icono="camara"
        titulo={"Clover necesita\ntu cámara"}
        texto={
          esDocumento
            ? "Para tomar las fotos de los documentos que te pedimos. Tu celular te pedirá el permiso."
            : "Para tomar las fotos de tu cédula y la selfie. Tu celular te pedirá el permiso."
        }
        accion={
          <>
            <Chulos textos={["Solo se usa cuando tú tomas una foto", "Puedes quitarlo cuando quieras"]} />
            <Boton texto="Continuar" bloque onPress={() => void continuar()} />
            <Boton texto="Ahora no" variante="secundario" bloque onPress={salir} />
          </>
        }
      />
      {camara.dialogo}
    </Pantalla>
  );
}
