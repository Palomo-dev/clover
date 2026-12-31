/** «¿En qué ciudad estás?» (tablero LugarInicio). Se abre al tocar «Elige tu ciudad», nunca al abrir la app. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { ciudadDe, useLugar } from "@/estado/ciudad";
import { Enlace } from "@/locales";
import { obtenerUbicacion, usePermiso } from "@/permisos/permisos";
import { Centrado, Fallo, MarcoCuenta } from "../cuenta/piezas";
import { HojaLugar } from "./lugar";

export default function Ciudad() {
  const repo = useRepositorio();
  const { elegir } = useLugar();
  const permiso = usePermiso("ubicacion");
  const [hoja, setHoja] = useState(false);
  const [mirando, setMirando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  /* Al terminar vuelve a la pestaña desde donde se abrió. */
  const { de } = useLocalSearchParams<{ de?: string }>();
  const seguir = () => router.dismissTo(de === "descubrir" ? "/descubrir" : "/rifas?orden=cerca");

  const salir = () => (router.canGoBack() ? router.back() : router.replace("/rifas"));
  const usar = async () => {
    setMirando(true);
    setFallo(null);
    try {
      if (permiso.estado !== "concedido" && (await permiso.solicitar()) !== "concedido") return setFallo("No tenemos permiso para ver tu ubicación. Elige tu ciudad en la lista.");
      const u = await obtenerUbicacion();
      if (!u) return setFallo("No pudimos ver tu ubicación. Elige tu ciudad en la lista.");
      const m = await repo.municipioPorUbicacion(u);
      if (!m) return setFallo("Parece que estás fuera de Colombia. Elige en la lista de qué ciudad quieres ver rifas.");
      elegir(ciudadDe(m, "dispositivo"));
      seguir();
    } catch {
      setFallo("No pudimos mirar en qué ciudad estás. Revisa tu conexión.");
    } finally {
      setMirando(false);
    }
  };

  return (
    <MarcoCuenta
      centrada
      onAtras={salir}
      testID="ciudad"
      capas={<HojaLugar visible={hoja} buscar onCerrar={() => setHoja(false)} onElegir={seguir} />}
    >
      <Centrado
        icono="ubicacion"
        titulo="¿En qué ciudad estás?"
        texto="Hay rifas que solo se venden en una ciudad o en un departamento. Así ves las que puedes comprar."
        acciones={[
          { texto: "Usar mi ubicación", onPress: () => void usar(), cargando: mirando },
          { texto: "Elegir mi ciudad", onPress: () => setHoja(true) },
        ]}
      >
        {fallo ? <Fallo>{fallo}</Fallo> : null}
      </Centrado>
      <View>
        <Enlace centrado onPress={salir}>
          Ahora no
        </Enlace>
      </View>
    </MarcoCuenta>
  );
}
