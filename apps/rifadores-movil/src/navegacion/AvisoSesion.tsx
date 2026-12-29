/**
 * Avisos de sesión: «Abriste Clover en otro celular» (A-06) y «Tu sesión venció». Los dos llevan a ingresar de nuevo;
 * el token de este celular ya se borró.
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { olvidarSesionApi } from "@/datos/api";
import { alReemplazarSesion, alVencerSesion } from "@/datos/sesion";
import { useApp } from "@/estado/app";
import { reiniciarAlta } from "@/flujos/f4/estado";
import { Boton, Hoja, Texto } from "@/locales";

export function AvisoSesion() {
  const { setAltaHecha } = useApp();
  const [aviso, setAviso] = useState<"reemplazada" | "vencida" | null>(null);
  const [noFui, setNoFui] = useState(false);

  useEffect(() => {
    const quitar = [
      alReemplazarSesion(() => {
        olvidarSesionApi(); // el paquete ya lo borró; se repite por si acaso (no hace daño)
        setAviso("reemplazada");
      }),
      alVencerSesion(() => setAviso("vencida")),
    ];
    return () => quitar.forEach((q) => q());
  }, []);

  const ingresar = () => {
    const venia = aviso;
    setAviso(null);
    setNoFui(false);
    setAltaHecha(false);
    reiniciarAlta();
    router.replace(venia === "vencida" ? "/alta/ingresar" : "/alta/bienvenida");
  };

  const vencida = aviso === "vencida";
  return (
    <Hoja visible={aviso !== null} onCerrar={ingresar} titulo={vencida ? "Tu sesión venció" : "Abriste Clover en otro celular"}>
      <View style={{ gap: 10 }}>
        <Texto accessibilityLiveRegion="assertive" style={{ paddingBottom: 10 }}>
          {vencida ? "Por seguridad, te pedimos ingresar de nuevo. Lo que guardaste sigue igual." : noFui
              ? "Ingresa de nuevo: al hacerlo se cierra la sesión del otro celular. Después escríbenos por Soporte, en Perfil."
              : "Por seguridad, tu cuenta solo puede estar abierta en un celular a la vez."}
        </Texto>
        <Boton texto="Ingresar de nuevo" variante="compra" bloque onPress={ingresar} />
        {vencida || noFui ? null : <Boton texto="No fui yo" variante="secundario" bloque onPress={() => setNoFui(true)} />}
      </View>
    </Hoja>
  );
}
