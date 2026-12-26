/**
 * Ingresar: quien ya tiene cuenta pide un código a su correo o a su celular. No hay contraseña.
 * El código se escribe en `/alta/codigo?modo=ingreso`, que al validarlo lleva a Inicio.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useIngresoCelular } from "@/datos/ingresoCelular";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Campo, Enlace, Pantalla, Segmentado, TituloGrande } from "@/locales";
import { espacio } from "@/tema";
import { AvisoRed } from "@/flujos/f4/componentes";
import { cambiarAlta, leerAlta } from "@/flujos/f4/estado";
import { formatearCelular, validarCelularAlta, validarCorreoAlta } from "@/flujos/f4/validar";

export default function Ingresar() {
  const { medio: m } = useLocalSearchParams<{ medio?: string }>();
  const repo = useRepositorio();
  const conCelular = useIngresoCelular();
  const previo = leerAlta().ingreso;
  const [elegido, setMedio] = useState<"correo" | "celular">(m === "celular" ? "celular" : (previo?.medio ?? "correo"));
  const medio = conCelular ? elegido : "correo";
  const [correo, setCorreo] = useState(previo?.medio === "correo" ? previo.contacto : "");
  const [celular, setCelular] = useState(previo?.medio === "celular" ? formatearCelular(previo.contacto.replace("+57", "")) : "");
  const [error, setError] = useState<string | null>(null);
  const [red, setRed] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const enviar = async () => {
    const e = medio === "correo" ? validarCorreoAlta(correo) : validarCelularAlta(celular);
    setError(e);
    setRed(false);
    if (e) return;
    const contacto = medio === "correo" ? correo.trim() : `+57 ${formatearCelular(celular)}`;
    setEnviando(true);
    try {
      // El repositorio no tiene «ingresar»: `registrar` sin datos de la persona solo envía el código.
      const r = await repo.registrar({ tipoPersona: "juridica", contacto, medio });
      cambiarAlta({ ingreso: { medio, contacto } });
      router.push(`/alta/codigo?modo=ingreso&reenviar=${r.segundosParaReenviar}`);
    } catch (err) {
      const mensaje = mensajeServidor(err);
      if (mensaje) setError(mensaje);
      else setRed(true);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Pantalla
      cabecera={{}}
      accion={
        <>
          <Boton texto={enviando ? "Enviando código…" : red ? "Reintentar" : "Enviar código"} variante="compra" cargando={enviando} bloque onPress={() => void enviar()} />
          <View style={{ paddingVertical: espacio[2] }}>
            <Enlace centrado onPress={() => router.replace("/alta/registro")}>
              ¿No tienes cuenta? Crear cuenta
            </Enlace>
          </View>
        </>
      }
    >
      <TituloGrande detalle="Te enviamos un código. No necesitas contraseña.">Ingresa a tu cuenta</TituloGrande>
      {conCelular ? (
        <Segmentado
          etiqueta="A dónde te enviamos el código"
          opciones={[
            { valor: "correo", texto: "Correo" },
            { valor: "celular", texto: "Celular" },
          ]}
          valor={medio}
          onCambiar={(v) => {
            setMedio(v);
            setError(null);
          }}
        />
      ) : null}
      {medio === "correo" ? (
        <Campo
          key="correo"
          etiqueta="Correo"
          placeholder="nombre@empresa.com"
          error={error}
          value={correo}
          onChangeText={(t) => {
            setCorreo(t);
            setError(null);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={() => void enviar()}
          editable={!enviando}
          autoFocus
        />
      ) : (
        <Campo
          key="celular"
          etiqueta="Celular"
          prefijo="+57"
          placeholder="300 000 0000"
          ayuda="Te llega por SMS."
          error={error}
          value={celular}
          onChangeText={(t) => {
            setCelular(formatearCelular(t));
            setError(null);
          }}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          editable={!enviando}
          autoFocus
        />
      )}
      {red ? <AvisoRed>No pudimos enviar el código. Lo que escribiste sigue aquí.</AvisoRed> : null}
    </Pantalla>
  );
}
