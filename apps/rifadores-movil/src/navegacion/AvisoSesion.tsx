/**
 * Aviso de sesión única (A-06): «Abriste Clover en otro dispositivo». Olvida el token de este
 * dispositivo y lleva a ingresar de nuevo (R1 → «Ingresar»).
 */
import { router } from "expo-router";
import { useEffect, useState } from "react";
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

  return (
    <Hoja
      visible={mensaje !== null}
      onCerrar={ingresar}
      titulo="Abriste Clover en otro dispositivo"
      sinCerrar
      accion={<Boton texto="Ingresar de nuevo" bloque onPress={ingresar} />}
    >
      <Texto accessibilityLiveRegion="assertive">{mensaje}</Texto>
      <Texto nivel="pie" tono="secundario">
        Por seguridad, tu cuenta solo puede estar abierta en un dispositivo a la vez.
      </Texto>
    </Hoja>
  );
}
