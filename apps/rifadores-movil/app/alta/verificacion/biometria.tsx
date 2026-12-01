/**
 * R3.3 · Autorización de datos biométricos: pantalla propia, separada de los términos de R2.
 * «Prefiero no autorizarlo» abre la hoja de videollamada.
 * `?variante=` sin-marcar (por defecto) · marcada · hoja
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Boton, Casilla, Cifra, Fuerte, Pantalla, Texto } from "@/locales";
import { color, esquina, espacio } from "@/tema";
import { pedirVideollamada } from "@/flujos/f4/acciones";
import { Enlace, HojaDocumento, HojaVideollamada, ListaIconos } from "@/flujos/f4/componentes";
import { marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";

export default function Biometria() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const { pasos } = useAlta();
  const [marcada, setMarcada] = useState(variante === "marcada" || pasos.biometria === "lista");
  const [hoja, setHoja] = useState(variante === "hoja");
  const [documento, setDocumento] = useState(false);

  const autorizar = () => {
    marcarPaso("biometria", "lista");
    router.replace("/alta/verificacion/selfie");
  };

  return (
    <Pantalla
      cabecera={{ cerrar: volverAlResumen, titulo: "Autorización", subtitulo: "3 de 4" }}
      accion={
        <>
          {!marcada ? (
            <Texto nivel="pie" tono="secundario">
              Marca la casilla para autorizar.
            </Texto>
          ) : null}
          <Boton texto="Autorizar y seguir" deshabilitado={!marcada} bloque onPress={autorizar} />
          <Boton texto="Prefiero no autorizarlo" variante="secundario" bloque onPress={() => setHoja(true)} />
        </>
      }
    >
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h2">Tu cara, solo para verificarte</Texto>
        <Texto>
          Vamos a comparar tu selfie con la foto de tu cédula para confirmar que eres tú. Tu imagen facial es un dato sensible, por eso
          te pedimos permiso aparte.
        </Texto>
      </View>
      <ListaIconos
        tamano={20}
        items={[
          {
            icono: "verificado",
            texto: (
              <Texto>
                <Fuerte>Para qué:</Fuerte> verificar tu identidad y evitar que alguien rife con tu nombre.
              </Texto>
            ),
          },
          {
            icono: "usuarios",
            texto: (
              <Texto>
                <Fuerte>Quién:</Fuerte> Clover y su proveedor de verificación, que no puede usarla para nada más.
              </Texto>
            ),
          },
          {
            icono: "reloj",
            texto: (
              <Texto>
                <Fuerte>Cuánto tiempo:</Fuerte> borramos las imágenes a los <Cifra>90</Cifra> días; guardamos solo el resultado.
              </Texto>
            ),
          },
          {
            icono: "candado",
            texto: (
              <Texto>
                <Fuerte>Tus derechos:</Fuerte> consultar, corregir o retirar este permiso en Perfil, Privacidad.
              </Texto>
            ),
          },
        ]}
      />
      <Texto nivel="pie" tono="secundario">
        No es obligatorio autorizarlo. Si no lo haces, te verificamos por videollamada.
      </Texto>
      <View style={estilos.consentimiento}>
        <Casilla marcada={marcada} onCambiar={setMarcada} etiqueta="Autorizo a Clover a tratar mi imagen facial para verificar mi identidad.">
          Autorizo a Clover a tratar mi imagen facial para verificar mi identidad.
        </Casilla>
      </View>
      <Enlace texto="Lee la autorización completa" onPress={() => setDocumento(true)} />

      <HojaVideollamada visible={hoja} onCerrar={() => setHoja(false)} onPedir={pedirVideollamada} />
      <HojaDocumento titulo="Autorización de datos biométricos" visible={documento} onCerrar={() => setDocumento(false)} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  consentimiento: { ...esquina.m, borderWidth: 1, borderColor: color.neutro[300], paddingHorizontal: espacio[4], paddingVertical: espacio[1] },
});
