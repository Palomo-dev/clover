/**
 * R3.3 · Autorización de datos biométricos: pantalla propia, separada de los términos de R2.
 * «Prefiero no autorizarlo» lleva a la videollamada.
 * `?variante=` sin-marcar (por defecto) · falta (tocó sin marcar) · marcada
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View, type ScrollViewInstance } from "react-native";
import { Boton, Casilla, Enlace, Icono, Pantalla, Texto, TituloGrande, type NombreIcono } from "@/locales";
import { claro, espacio } from "@/tema";
import { ErrorLinea, HojaDocumento } from "@/flujos/f4/componentes";
import { marcarPaso, useAlta } from "@/flujos/f4/estado";
import { volverAlResumen } from "@/flujos/f4/navegar";

const PUNTOS: [NombreIcono, string, string][] = [
  ["perfil", "Para qué", "Comparar tu selfie con la foto de tu cédula y con las de otros perfiles, para que nadie abra dos."],
  ["verificado", "Quién la ve", "Clover y su proveedor de verificación."],
  ["reloj", "Cuánto tiempo", "90 días. Después la borramos."],
  ["documento", "Tus derechos", "Puedes consultarla, corregirla o pedir que la borremos."],
];

export default function Biometria() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const { pasos } = useAlta();
  const [marcada, setMarcada] = useState(variante === "marcada" || pasos.biometria === "lista");
  const [falta, setFalta] = useState(variante === "falta");
  const [documento, setDocumento] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  // El aviso queda debajo de la casilla: se sube para que el dock no lo tape.
  useEffect(() => {
    if (!falta) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [falta]);

  const autorizar = () => {
    if (!marcada) return setFalta(true);
    marcarPaso("biometria", "lista");
    router.replace("/alta/verificacion/selfie");
  };

  return (
    <Pantalla
      cabecera={{ atras: volverAlResumen, titulo: "Datos biométricos", acciones: <Cuenta texto="3 de 4" /> }}
      scrollProps={{ ref: scroll }}
      accion={
        <>
          <Boton texto="Autorizar y seguir" variante="compra" bloque onPress={autorizar} />
          <Boton texto="Prefiero no autorizarlo" variante="secundario" bloque onPress={() => router.push("/alta/verificacion/videollamada?desde=biometria")} />
        </>
      }
    >
      <TituloGrande detalle="La foto de tu cara es un dato sensible. Por eso te pedimos permiso aparte.">{"Tu cara, solo\npara verificarte"}</TituloGrande>
      <View>
        {PUNTOS.map(([icono, titulo, texto]) => (
          <View key={titulo} style={{ flexDirection: "row", gap: 14, paddingVertical: espacio[3] }}>
            <Icono nombre={icono} tamano={24} color={claro.textoSecundario} />
            <View style={{ flex: 1 }}>
              <Texto nivel="h3">{titulo}</Texto>
              <Texto nivel="pie" tono="secundario">
                {texto}
              </Texto>
            </View>
          </View>
        ))}
      </View>
      <Texto nivel="cuerpoFuerte">No es obligatorio. Si no lo autorizas, te verificamos por videollamada.</Texto>
      <View style={{ gap: espacio[2] }}>
        <Casilla
          marcada={marcada}
          onCambiar={(v) => {
            setMarcada(v);
            setFalta(false);
          }}
          etiqueta="Autorizo a Clover a tratar mi imagen facial para verificar mi identidad y saber si ya está en otro perfil."
        >
          Autorizo a Clover a tratar mi imagen facial para verificar mi identidad y saber si ya está en otro perfil.
        </Casilla>
        <View style={{ paddingLeft: 36, gap: espacio[3] }}>
          {falta && !marcada ? <ErrorLinea>Marca la casilla para autorizar.</ErrorLinea> : null}
          <Enlace onPress={() => setDocumento(true)}>Lee la autorización completa</Enlace>
        </View>
      </View>
      <HojaDocumento cual={documento ? "biometria" : null} onCerrar={() => setDocumento(false)} />
    </Pantalla>
  );
}

function Cuenta({ texto }: { texto: string }) {
  return (
    <Texto nivel="pieFuerte" tono="secundario">
      {texto}
    </Texto>
  );
}
