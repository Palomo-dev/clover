/**
 * R2.1 · Código de verificación: seis casillas con un solo campo encima (pegar y autocompletar por SMS), reenvío con
 * cuenta regresiva, tres intentos. Lo usan el registro y quien ingresa a su cuenta (`?modo=ingreso`, que sigue a Inicio).
 * `?variante=` vacio (por defecto) · lleno · error · validando · sin-intentos · vencido · reenviado · celular · exito · error-red
 * `?reenviar=45` segundos para pedir otro código (los devuelve `repo.registrar`).
 */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard, Vibration, View, type TextInputInstance } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { AvisoEmergente, Boton, Enlace, Icono, Pantalla, Texto, TituloGrande } from "@/locales";
import { claro, espacio } from "@/tema";
import { AvisoRed, CampoCodigo, ErrorLinea } from "@/flujos/f4/componentes";
import { useAlta } from "@/flujos/f4/estado";
import { CELULAR_EJEMPLO, CORREO_EJEMPLO } from "@/flujos/f4/historia";
import { atrasO, reiniciarPila } from "@/flujos/f4/navegar";
import { reloj } from "@/flujos/f4/validar";

type Estado = "escribiendo" | "validando" | "error" | "sin-intentos" | "vencido" | "exito" | "error-red";

/** `+57 300 000 0000` → `+57 300 *** 0000`. */
const taparCelular = (c: string) => c.replace(/(\d{3}) \d{3} (\d{4})$/, "$1 *** $2");

const INTENTOS = 3;
/** Vigencia del código y bloqueo tras tres intentos (supuestos de f4.md): 10 minutos. */
const VIGENCIA = 600;

const ESTADOS: Record<string, Estado> = { error: "error", validando: "validando", "sin-intentos": "sin-intentos", vencido: "vencido", exito: "exito", "error-red": "error-red" };
const ESCRITO: Record<string, string> = { lleno: "481027", validando: "481027", exito: "481027", "error-red": "481027", error: "481072" };

export default function Codigo() {
  const { variante = "", reenviar, modo } = useLocalSearchParams<{ variante?: string; reenviar?: string; modo?: string }>();
  const repo = useRepositorio();
  const { setAltaHecha } = useApp();
  const { registro, ingreso } = useAlta();
  const ingresando = modo === "ingreso";
  const origen = ingresando ? ingreso : registro;
  const celular = variante === "celular" || origen?.medio === "celular";
  const contacto = origen?.contacto ?? (celular ? `+57 ${CELULAR_EJEMPLO}` : CORREO_EJEMPLO);
  const espera = Number(reenviar) > 0 ? Number(reenviar) : 45;

  const [codigo, setCodigo] = useState(ESCRITO[variante] ?? "");
  const [estadoBase, setEstado] = useState<Estado>(ESTADOS[variante] ?? "escribiendo");
  const [intentos, setIntentos] = useState(variante === "error" ? 2 : variante === "sin-intentos" ? 0 : INTENTOS);
  const [paraReenviar, setParaReenviar] = useState(variante === "error" ? 32 : variante === "vencido" ? 0 : espera);
  const [vigencia, setVigencia] = useState(variante === "vencido" ? 0 : VIGENCIA);
  const [bloqueo, setBloqueo] = useState(variante === "sin-intentos" ? VIGENCIA : 0);
  const [reenviado, setReenviado] = useState(variante === "reenviado");
  const [errorReenvio, setErrorReenvio] = useState(false);
  const [pidiendo, setPidiendo] = useState(false);
  const campo = useRef<TextInputInstance>(null);

  // Cuentas regresivas: reenvío, vigencia del código y bloqueo.
  useEffect(() => {
    const t = setInterval(() => {
      setParaReenviar((s) => Math.max(0, s - 1));
      setVigencia((s) => Math.max(0, s - 1));
      setBloqueo((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Si la vigencia llega a cero mientras escribe, el código se ve vencido.
  const estado: Estado = vigencia === 0 && estadoBase === "escribiendo" ? "vencido" : estadoBase;

  useEffect(() => {
    if (!reenviado) return;
    const t = setTimeout(() => setReenviado(false), 4000);
    return () => clearTimeout(t);
  }, [reenviado]);

  // Al volver del correo, el teclado reaparece en la primera casilla vacía.
  useEffect(() => {
    const s = AppState.addEventListener("change", (a) => {
      if (a === "active") campo.current?.focus();
    });
    return () => s.remove();
  }, []);

  const validar = useCallback(
    async (valor: string) => {
      if (valor.length < 6) return;
      Keyboard.dismiss();
      setEstado("validando");
      let valido: boolean;
      try {
        ({ valido } = await repo.verificarCodigo(valor));
      } catch {
        // Sin red no se gasta un intento: el código sigue escrito.
        setEstado("error-red");
        return;
      }
      if (valido) {
        setEstado("exito");
        Vibration.vibrate(20);
        setTimeout(() => {
          if (ingresando) setAltaHecha(true);
          reiniciarPila(ingresando ? "/inicio" : "/alta/verificacion");
        }, 400);
        return;
      }
      Vibration.vibrate([0, 30, 60, 30]);
      const quedan = intentos - 1;
      setIntentos(quedan);
      if (quedan <= 0) {
        setEstado("sin-intentos");
        setBloqueo(VIGENCIA);
      } else setEstado("error");
    },
    [intentos, repo, ingresando, setAltaHecha],
  );

  const pedirOtro = async () => {
    setErrorReenvio(false);
    setPidiendo(true);
    try {
      const r = await repo.reenviarCodigo();
      setCodigo("");
      setEstado("escribiendo");
      setIntentos(INTENTOS);
      setVigencia(VIGENCIA);
      setBloqueo(0);
      setParaReenviar(r.segundosParaReenviar);
      setReenviado(true);
      campo.current?.focus();
    } catch {
      setErrorReenvio(true);
    } finally {
      setPidiendo(false);
    }
  };

  const agotado = estado === "sin-intentos";
  const soporte = <Enlace centrado onPress={() => router.push("/cuenta/historial")}>Hablar con soporte</Enlace>;
  const pedirNuevo = (variante: "compra" | "secundario") => (
    <Boton texto="Pedir un código nuevo" variante={variante} deshabilitado={agotado && bloqueo > 0} cargando={pidiendo} bloque onPress={() => void pedirOtro()} />
  );
  const accion = agotado ? (
    <>
      {pedirNuevo("secundario")}
      <View style={{ alignItems: "center", paddingVertical: espacio[2] }}>{soporte}</View>
    </>
  ) : estado === "vencido" ? (
    pedirNuevo("compra")
  ) : estado === "validando" ? (
    <Boton texto="Verificando…" variante="secundario" cargando bloque />
  ) : (
    <Boton
      texto={estado === "error-red" ? "Reintentar" : "Continuar"}
      variante="compra"
      deshabilitado={estado !== "exito" && (codigo.length < 6 || estado === "error")}
      bloque
      onPress={() => (estado === "exito" ? undefined : void validar(codigo))}
    />
  );

  return (
    <Pantalla cabecera={{ atras: () => atrasO(ingresando ? "/alta/ingresar" : "/alta/registro") }} accion={accion} encima={<AvisoEmergente visible={reenviado} icono="check" texto="Te enviamos un código nuevo." />}>
      <View style={{ gap: espacio[3] }}>
        <TituloGrande detalle={`Lo enviamos a ${celular ? taparCelular(contacto) : contacto}`}>Escribe el código</TituloGrande>
        <Enlace onPress={() => atrasO(ingresando ? "/alta/ingresar" : "/alta/registro")}>{celular ? "Cambiar celular" : "Cambiar correo"}</Enlace>
      </View>

      <CampoCodigo
        ref={campo}
        valor={codigo}
        error={estado === "error" || estado === "vencido" || agotado}
        exito={estado === "exito"}
        deshabilitado={estado === "validando" || estado === "exito" || agotado || estado === "vencido"}
        onCambiar={(v) => {
          setCodigo(v);
          if (estado === "error" || estado === "error-red") setEstado("escribiendo");
          if (v.length === 6) void validar(v);
        }}
      />

      <View style={{ gap: espacio[2] }}>
        {estado === "exito" ? (
          <View style={{ flexDirection: "row", gap: espacio[2] }} accessibilityLiveRegion="polite">
            <Icono nombre="check" tamano={20} color={claro.textoSecundario} />
            <Texto nivel="pieFuerte" tono="verde" style={{ fontSize: 15, lineHeight: 21 }}>
              Listo, eres tú.
            </Texto>
          </View>
        ) : null}
        {estado === "error" ? <ErrorLinea>{`El código no coincide. Te ${intentos === 1 ? "queda 1 intento" : `quedan ${intentos} intentos`}.`}</ErrorLinea> : null}
        {agotado ? <ErrorLinea>{bloqueo > 0 ? `Superaste los intentos. Pide un código nuevo en ${reloj(bloqueo)}.` : "Superaste los intentos. Ya puedes pedir un código nuevo."}</ErrorLinea> : null}
        {estado === "vencido" ? <ErrorLinea>Este código venció. Pide uno nuevo.</ErrorLinea> : null}
        {estado === "error-red" ? <AvisoRed>No pudimos verificar el código. Revisa tu conexión: sigue escrito.</AvisoRed> : null}
        {errorReenvio ? <AvisoRed>No pudimos enviarte otro código. Revisa tu conexión.</AvisoRed> : null}
        {estado === "escribiendo" || estado === "error" || estado === "validando" ? (
          <>
            {estado === "error" ? null : (
              <Texto nivel="pieFuerte" tono="secundario" style={{ fontSize: 15, lineHeight: 21 }} accessibilityLiveRegion="polite">
                {estado === "validando" ? "Verificando…" : "El código vence en 10 minutos."}
              </Texto>
            )}
            {estado === "validando" ? null : paraReenviar > 0 ? (
              <Texto nivel="pie" tono="secundario">
                Puedes pedir otro en {reloj(paraReenviar)}
              </Texto>
            ) : (
              <Enlace onPress={() => void pedirOtro()}>Reenviar código</Enlace>
            )}
          </>
        ) : null}
      </View>
    </Pantalla>
  );
}
