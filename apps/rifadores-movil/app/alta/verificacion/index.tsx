/**
 * R3.0 · Verificación de identidad: resumen de los cuatro pasos. No se devuelve al código (ya se validó): volver y
 * «Más tarde» abren la hoja «¿Terminas después?». Al enviar, las fotos se suben al servidor.
 * `?variante=` pendiente (por defecto: lo que haya en el dispositivo) · listo · error-foto ·
 * enviando · error-envio · salir · natural
 */
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Platform, View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { BarraPasos, Bloque, Boton, Enlace, Fila, Grupo, Hoja, Pantalla, Texto, TituloGrande, type NombreIcono } from "@/locales";
import { claro, color, espacio, radio } from "@/tema";
import { enviarIdentidad, retomarIdentidad } from "@/flujos/f4/acciones";
import { AvisoRed, CajaEstado, ErrorLinea, HojaDocumento } from "@/flujos/f4/componentes";
import { cambiarAlta, useAlta, type EstadoPaso, type IdPaso } from "@/flujos/f4/estado";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { usePerfilAlta } from "@/flujos/f4/perfil";

const PASOS: { id: IdPaso; titulo: string; icono: NombreIcono; ruta: Href; boton: string; repetir: string; sigue: string; falta: string }[] = [
  { id: "frente", titulo: "Cédula: frente", icono: "perfil", ruta: "/alta/verificacion/cedula?cara=frente", boton: "Tomar el frente", repetir: "Repetir el frente", sigue: "Empieza por el frente de la cédula.", falta: "Falta el frente de la cédula." },
  { id: "reverso", titulo: "Cédula: reverso", icono: "tarjeta", ruta: "/alta/verificacion/cedula?cara=reverso", boton: "Tomar el reverso", repetir: "Repetir el reverso", sigue: "Sigue el reverso de la cédula.", falta: "Falta el reverso de la cédula." },
  { id: "biometria", titulo: "Autorización biométrica", icono: "huella", ruta: "/alta/verificacion/biometria", boton: "Dar la autorización", repetir: "Dar la autorización", sigue: "Sigue la autorización para la selfie.", falta: "Falta la autorización para la selfie." },
  { id: "selfie", titulo: "Selfie en vivo", icono: "camara", ruta: "/alta/verificacion/selfie", boton: "Tomar la selfie", repetir: "Repetir la selfie", sigue: "Sigue la selfie en vivo.", falta: "Falta la selfie en vivo." },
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
  const [motivo, setMotivo] = useState<string | null>(null);
  const [salir, setSalir] = useState(variante === "salir");
  const [documento, setDocumento] = useState(false);

  const pasos: Record<IdPaso, EstadoPaso> =
    variante === "listo" || variante === "enviando" || variante === "error-envio"
      ? TODO_LISTO
      : variante === "error-foto"
        ? { ...TODO_LISTO, frente: "error" }
        : alta.pasos;
  const natural = variante === "natural" || perfil.tipo === "natural";
  const listos = PASOS.filter((p) => pasos[p.id] === "lista").length;
  // Primero lo que hay que repetir; si no, lo que sigue en orden.
  const siguiente = PASOS.find((p) => pasos[p.id] === "error") ?? PASOS.find((p) => pasos[p.id] !== "lista");

  // Si no responde, se sigue como si no hubiera nada: las fotos se pueden tomar.
  useEffect(() => {
    if (repo.origen === "api" && !variante) retomarIdentidad(repo).catch(() => undefined);
  }, [repo, variante]);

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
    setMotivo(null);
    setEnviando(true);
    try {
      await enviarIdentidad(repo);
      cambiarAlta({ verificacionAMedias: false, videollamada: false });
      reiniciarPila("/alta/estado");
    } catch (e) {
      setEnviando(false);
      setMotivo(mensajeServidor(e));
      setErrorEnvio(true);
    }
  };

  const terminarDespues = () => {
    setSalir(false);
    cambiarAlta({ verificacionAMedias: true });
    setAltaHecha(true);
    reiniciarPila("/inicio");
  };

  const frase = enviando
    ? "No cierres esta pantalla."
    : errorEnvio
      ? "Tus fotos siguen guardadas en este celular."
      : !siguiente
        ? "Revisa y envía."
        : pasos[siguiente.id] === "error"
          ? siguiente.falta
          : siguiente.sigue;

  return (
    <Pantalla
      cabecera={{ titulo: "Tu identidad", atras: enviando ? false : () => setSalir(true), acciones: enviando ? undefined : <Enlace onPress={() => setSalir(true)}>Más tarde</Enlace> }}
      bajoCabecera={<BarraPasos actual={2} total={3} nombre="Tu identidad" />}
      accion={
        enviando ? (
          <Boton texto="Enviando…" variante="secundario" cargando bloque />
        ) : siguiente ? (
          <>
            <Texto nivel="rotulo" tono="verde" centrado>
              Completa los cuatro pasos para enviar
            </Texto>
            <Boton texto={pasos[siguiente.id] === "error" ? siguiente.repetir : siguiente.boton} variante="compra" bloque onPress={() => router.push(siguiente.ruta)} />
          </>
        ) : (
          <Boton texto={errorEnvio ? "Reintentar" : "Enviar"} variante="compra" bloque onPress={() => void enviar()} />
        )
      }
      contenidoStyle={{ gap: 14 }}
    >
      <View style={{ marginBottom: espacio[1] }}>
        <TituloGrande detalle={natural ? "Lo haces una sola vez. Tarda unos 3 minutos." : [perfil.persona, perfil.titular && `por ${perfil.titular}`].filter(Boolean).join(", ")}>
          {natural ? "Verifica tu identidad" : "Verifica al\nrepresentante legal"}
        </TituloGrande>
      </View>

      <Bloque tono="menta" style={{ padding: espacio[5], gap: 0 }}>
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${enviando ? "Enviando tus fotos" : `${listos} de 4 listos`}. ${frase}`}>
          <Texto nivel="display" style={{ fontSize: 44, lineHeight: 48, color: color.sobreEnergia }}>
            {enviando ? "Enviando…" : `${listos} de 4 listos`}
          </Texto>
          <Texto nivel="cuerpoFuerte" style={{ fontSize: 15, lineHeight: 22, marginTop: 6, color: color.sobreEnergia }}>
            {frase}
          </Texto>
        </View>
        <View style={{ flexDirection: "row", gap: 6, marginTop: espacio[4] }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ flex: 1, height: 6, borderRadius: radio.pildora, backgroundColor: color.sobreEnergia, opacity: i < listos ? 1 : 0.16 }} />
          ))}
        </View>
      </Bloque>

      <Grupo>
        {PASOS.map((p) => {
          const e = pasos[p.id];
          const bloqueada = p.id === "selfie" && pasos.biometria !== "lista";
          const sigue = e === "pendiente" && siguiente?.id === p.id;
          const detalle = bloqueada ? "Primero da la autorización" : e === "lista" ? "Lista" : e === "error" ? "Toma la foto otra vez" : sigue ? "Sigue" : "Pendiente";
          // Con la autorización pendiente, tocar la selfie lleva primero a darla.
          const abrir = enviando ? undefined : () => router.push(bloqueada ? "/alta/verificacion/biometria" : p.ruta);
          return (
            <Fila
              key={p.id}
              izquierda={<CajaEstado estado={e === "pendiente" ? (sigue ? "sigue" : "pendiente") : e} icono={p.icono} />}
              titulo={p.titulo}
              detalle={
                e === "error" ? (
                  <Texto nivel="pieFuerte" style={{ color: claro.alertaTexto }}>
                    {detalle}
                  </Texto>
                ) : (
                  detalle
                )
              }
              etiqueta={`${p.titulo}: ${detalle}`}
              onPress={abrir}
              chevron={Boolean(abrir) && e !== "lista"}
              derecha={
                e === "lista" ? (
                  <View style={{ borderBottomWidth: 1.5, borderBottomColor: claro.textoSecundario }}>
                    <Texto nivel="pieFuerte" tono="verde">
                      Ver
                    </Texto>
                  </View>
                ) : undefined
              }
            />
          );
        })}
      </Grupo>

      {errorEnvio ? motivo ? <ErrorLinea>{motivo}</ErrorLinea> : <AvisoRed>No pudimos enviar tus fotos. Revisa tu conexión.</AvisoRed> : null}
      <Texto nivel="pie" tono="secundario">
        Tus fotos viajan cifradas y solo se usan para verificarte.
      </Texto>
      <Enlace onPress={() => setDocumento(true)}>Cómo cuidamos tus datos</Enlace>

      <Hoja
        visible={salir}
        onCerrar={() => setSalir(false)}
        titulo="¿Terminas después?"
        accion={
          <>
            <Boton texto="Seguir verificando" variante="compra" bloque onPress={() => setSalir(false)} />
            <Boton texto="Terminar después" variante="secundario" bloque onPress={terminarDespues} />
          </>
        }
      >
        <Texto>Guardamos lo que llevas. Sin verificar tu identidad no puedes enviar una rifa a revisión.</Texto>
      </Hoja>
      <HojaDocumento cual={documento ? "datos" : null} onCerrar={() => setDocumento(false)} />
    </Pantalla>
  );
}
