/**
 * Aviso de sesión única (A-06): «Abriste Clover en otro dispositivo». Olvida el token de este
 * dispositivo y lleva a ingresar de nuevo (R1 → «Ingresar»).
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { olvidarSesionApi } from "@/datos/api";
import { alReemplazarSesion } from "@/datos/sesion";
import { useApp } from "@/estado/app";
import { Boton, Hoja, Texto } from "@/locales";

export function AvisoSesion() {
  const { setAltaHecha } = useApp();
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(
    () =>
      alReemplazarSesion((m) => {
        olvidarSesionApi(); // el paquete ya lo borró; se repite por si acaso (no hace daño)
        setMensaje(m || "Abriste Clover en otro dispositivo. Para seguir aquí, vuelve a ingresar.");
      }),
    [],
  );

  const ingresar = () => {
    setMensaje(null);
    setAltaHecha(false);
    router.replace("/alta/bienvenida");
  };

  const escribirASoporte = () => {
    setMensaje(null);
    router.push("/cuenta/historial?segmento=soporte");
  };

  return (
    <Hoja visible={mensaje !== null} onCerrar={ingresar} titulo="Abriste Clover en otro celular">
      <View style={{ gap: 10 }}>
        <Texto accessibilityLiveRegion="assertive" style={{ paddingBottom: 10 }}>
          Por seguridad, tu cuenta solo puede estar abierta en un celular a la vez.
        </Texto>
        <Boton texto="Ingresar de nuevo" variante="compra" bloque onPress={ingresar} />
        <Boton texto="No fui yo" variante="secundario" bloque onPress={escribirASoporte} />
      </View>
    </Hoja>
  );
}
