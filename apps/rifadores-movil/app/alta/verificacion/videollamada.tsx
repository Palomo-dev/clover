/**
 * Verificarse por videollamada: para quien no autoriza la biometría, negó la cámara o no logró la selfie.
 * «Pedir la videollamada» lleva a R4 con la videollamada por agendar.
 */
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { mensajeServidor } from "@/datos/errores";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { ErrorLinea } from "@/flujos/f4/componentes";
import { Boton, Fila, Grupo, Pantalla, Vacio } from "@/locales";
import { pedirVideollamada } from "@/flujos/f4/acciones";
import { atrasO } from "@/flujos/f4/navegar";
import { usePerfilAlta } from "@/flujos/f4/perfil";
import { View } from "react-native";
import { espacio } from "@/tema";

export default function Videollamada() {
  const { desde } = useLocalSearchParams<{ desde?: string }>();
  const { perfil } = usePerfilAlta();
  const repo = useRepositorio();
  const dias = useCarga((r) => r.obtenerReglas()).datos?.verificacionVideollamadaDiasHabiles ?? 3;
  const [pidiendo, setPidiendo] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const pedir = async () => {
    setPidiendo(true);
    setFallo(null);
    try {
      await pedirVideollamada(repo);
    } catch (e) {
      setFallo(mensajeServidor(e) ?? "No pudimos pedir la videollamada. Revisa tu conexión e intenta de nuevo.");
      setPidiendo(false);
    }
  };
  const volver = () => atrasO(desde === "selfie" ? "/alta/verificacion/selfie" : desde === "biometria" ? "/alta/verificacion/biometria" : "/alta/verificacion");
  return (
    <Pantalla cabecera={{ atras: volver }}>
      <Vacio
        icono="video"
        titulo={"Te verificamos\npor videollamada"}
        texto="Dura unos 10 minutos y la hace una persona de Clover. Ten a mano tu cédula original."
        accion={
          <>
            <View style={{ marginBottom: espacio[3] }}>
              <Grupo>
                <Fila icono="reloj" titulo={`Hasta ${dias} días hábiles`} detalle="Para agendarla" />
                <Fila icono="mensajes" titulo={perfil.medio === "correo" ? "Te escribimos a tu correo" : "Te escribimos a tu celular"} detalle={perfil.contacto} />
              </Grupo>
            </View>
            {fallo ? <ErrorLinea>{fallo}</ErrorLinea> : null}
            <Boton texto="Pedir la videollamada" variante="compra" cargando={pidiendo} bloque onPress={() => void pedir()} />
            <Boton texto={desde === "selfie" || desde === "biometria" ? "Volver a la selfie" : "Volver"} variante="secundario" bloque onPress={volver} />
          </>
        }
      />
    </Pantalla>
  );
}
