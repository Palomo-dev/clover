/**
 * R3.0 · Verificación de identidad: resumen de los cuatro pasos. Sin atrás (el código ya se
 * validó): «Más tarde» abre la hoja «¿Terminas después?». La verificación es simulada.
 * `?variante=` pendiente (por defecto: lo que haya en el dispositivo) · listo · error-foto ·
 * enviando · error-envio · salir · natural
 */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Platform, StyleSheet, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Aviso, Boton, Hoja, Icono, Pantalla, Separador, Texto } from "@/locales";
import { claro, espacio } from "@/tema";
import { Avance, EnlaceEnLinea, Esqueleto, FilaPaso, HojaDocumento } from "@/flujos/f4/componentes";
import { cambiarAlta, useAlta, type EstadoPaso, type IdPaso } from "@/flujos/f4/estado";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { conPunto, usePerfilAlta } from "@/flujos/f4/perfil";

const PASOS: { id: IdPaso; titulo: string; icono: "cedula" | "candado" | "prueba-vida"; ruta: string }[] = [
  { id: "frente", titulo: "Cédula: frente", icono: "cedula", ruta: "/alta/verificacion/cedula?cara=frente" },
  { id: "reverso", titulo: "Cédula: reverso", icono: "cedula", ruta: "/alta/verificacion/cedula?cara=reverso" },
  { id: "biometria", titulo: "Autorización de datos biométricos", icono: "candado", ruta: "/alta/verificacion/biometria" },
  { id: "selfie", titulo: "Selfie con prueba de vida", icono: "prueba-vida", ruta: "/alta/verificacion/selfie" },
];

const TODO_LISTO: Record<IdPaso, EstadoPaso> = { frente: "lista", reverso: "lista", biometria: "lista", selfie: "lista" };

export default function ResumenVerificacion() {
  const { variante } = useLocalSearchParams<{ variante?: string }>();
  const repo = useRepositorio();
  const { setAltaHecha } = useApp();
  const alta = useAlta();
  const { perfil } = usePerfilAlta();
  const [enviando, setEnviando] = useState(variante === "enviando");
  const [errorEnvio, setErrorEnvio] = useState(variante === "error-envio");
  const [salir, setSalir] = useState(variante === "salir");
  const [documento, setDocumento] = useState(false);

  const pasos: Record<IdPaso, EstadoPaso> =
    variante === "listo" || variante === "enviando" || variante === "error-envio"
      ? TODO_LISTO
      : variante === "error-foto"
        ? { ...alta.pasos, frente: "error" }
        : alta.pasos;
  const natural = variante === "natural" || perfil.tipo === "natural";
  const listos = PASOS.every((p) => pasos[p.id] === "lista");

  // Android: el botón atrás del sistema abre «¿Terminas después?».
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const s = BackHandler.addEventListener("hardwareBackPress", () => {
      setSalir(true);
      return true;
    });
    return () => s.remove();
  }, []);

  const enviar = async () => {
    setErrorEnvio(false);
    setEnviando(true);
    try {
      await repo.enviarIdentidad({
        frente: alta.fotos.frente ?? "frente-local",
        reverso: alta.fotos.reverso ?? "reverso-local",
        selfie: alta.fotos.selfie ?? "selfie-local",
        autorizaBiometricos: true,
      });
      cambiarAlta({ verificacionAMedias: false, videollamada: false });
      reiniciarPila("/alta/estado");
    } catch {
      setEnviando(false);
      setErrorEnvio(true);
    }
  };

  const terminarDespues = () => {
    setSalir(false);
    cambiarAlta({ verificacionAMedias: true });
    setAltaHecha(true);
    reiniciarPila("/inicio");
  };

  if (enviando) {
    return (
      <Pantalla cabecera={{ titulo: "Verificación", atras: false }}>
        <Avance paso={2} />
        <View style={{ gap: espacio[4] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Esqueleto alto={32} ancho="80%" />
          {PASOS.map((p) => (
            <View key={p.id} style={{ flexDirection: "row", gap: espacio[3], alignItems: "center" }}>
              <Esqueleto alto={40} ancho={40} />
              <View style={{ flex: 1, gap: espacio[2] }}>
                <Esqueleto alto={16} ancho="70%" />
                <Esqueleto alto={12} ancho="30%" />
              </View>
            </View>
          ))}
        </View>
        <View style={estilos.enviando} accessibilityLiveRegion="polite">
          <Texto nivel="cuerpoFuerte" centrado>
            Enviando tus fotos…
          </Texto>
          <Texto tono="secundario" centrado>
            No cierres esta pantalla.
          </Texto>
        </View>
      </Pantalla>
    );
  }

  return (
    <Pantalla
      cabecera={{
        titulo: "Verificación",
        atras: false,
        acciones: <Boton texto="Más tarde" variante="texto" onPress={() => setSalir(true)} />,
      }}
      accion={
        <>
          {errorEnvio ? (
            <View accessibilityLiveRegion="polite">
              <Aviso
                tipo="tinta"
                icono="alerta"
                texto="No pudimos enviar. Tus fotos siguen guardadas en este celular. Revisa tu conexión e inténtalo de nuevo."
              />
            </View>
          ) : null}
          {!listos ? (
            <Texto nivel="pie" tono="secundario">
              Completa los cuatro pasos para enviar.
            </Texto>
          ) : null}
          <Boton texto={errorEnvio ? "Reintentar" : "Enviar"} deshabilitado={!listos} bloque onPress={() => void enviar()} />
        </>
      }
    >
      <Avance paso={2} />
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h2">{natural ? "Verifica tu identidad" : "Verifica al representante legal"}</Texto>
        <Texto tono="secundario">
          {natural
            ? "Lo haces una sola vez. Tarda unos 3 minutos."
            : `${perfil.persona}, como representante legal de ${conPunto(perfil.titular)} Lo haces una sola vez.`}
        </Texto>
      </View>

      <View>
        {PASOS.map((p, i) => {
          const e = pasos[p.id];
          const bloqueada = p.id === "selfie" && pasos.biometria !== "lista";
          const detalle = bloqueada ? "Primero da la autorización" : e === "lista" ? "Lista" : e === "error" ? "Toma la foto otra vez" : "Pendiente";
          return (
            <View key={p.id}>
              {i > 0 ? <Separador /> : null}
              <FilaPaso
                caja
                icono={p.icono}
                titulo={p.titulo}
                detalle={detalle}
                detalleTono={e === "error" ? "error" : "secundario"}
                deshabilitado={bloqueada}
                etiqueta={`${p.titulo}: ${detalle}`}
                onPress={() => router.push(p.ruta as never)}
                derecha={
                  e === "lista" ? (
                    <Icono nombre="check-circulo" tamano={24} color={claro.textoVerde} etiqueta="Lista" />
                  ) : e === "error" ? (
                    <Icono nombre="error-circulo" tamano={24} color={claro.error} etiqueta="Con error" />
                  ) : undefined
                }
              />
            </View>
          );
        })}
      </View>

      <Aviso tipo="info" icono="candado">
        <Texto>
          Tus fotos viajan cifradas y solo se usan para verificarte.{" "}
          <EnlaceEnLinea onPress={() => setDocumento(true)}>Cómo cuidamos tus datos</EnlaceEnLinea>
        </Texto>
      </Aviso>

      <Hoja
        visible={salir}
        onCerrar={() => setSalir(false)}
        titulo="¿Terminas después?"
        accion={
          <>
            <Boton texto="Seguir verificando" bloque onPress={() => setSalir(false)} />
            <Boton texto="Terminar después" variante="secundario" bloque onPress={terminarDespues} />
          </>
        }
      >
        <Texto>Guardamos lo que ya hiciste. Puedes terminar desde Inicio cuando quieras.</Texto>
      </Hoja>
      <HojaDocumento titulo="Cómo cuidamos tus datos" visible={documento} onCerrar={() => setDocumento(false)} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  enviando: { alignItems: "center", gap: espacio[1], paddingVertical: espacio[6] },
});
