/**
 * R2.1 · Código de verificación. Teclado numérico siempre abierto, seis casillas con un solo
 * campo debajo (pegar y autocompletar por SMS), reenvío con cuenta regresiva.
 * `?variante=` vacio (por defecto) · lleno · error · validando · sin-intentos · vencido · reenviado · celular
 * `?reenviar=45` segundos para pedir otro código (los devuelve `repo.registrar`).
 */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Keyboard, Vibration, View, type TextInputInstance } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Cifra, Pantalla, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Avance, CampoCodigo, Enlace, ErrorCampo } from "@/flujos/f4/componentes";
import { useAlta } from "@/flujos/f4/estado";
import { CELULAR_EJEMPLO, CORREO_EJEMPLO } from "@/flujos/f4/historia";
import { reiniciarPila } from "@/flujos/f4/navegar";
import { reloj } from "@/flujos/f4/validar";

type Estado = "escribiendo" | "validando" | "error" | "sin-intentos" | "vencido" | "exito";

const INTENTOS = 3;
/** Vigencia del código y bloqueo tras tres intentos (supuestos de f4.md): 10 minutos. */
const VIGENCIA = 600;

export default function Codigo() {
  const { variante, reenviar } = useLocalSearchParams<{ variante?: string; reenviar?: string }>();
  const repo = useRepositorio();
  const { registro } = useAlta();
  const celular = variante === "celular" || registro?.medio === "celular";
  const contacto = registro?.contacto ?? (celular ? `+57 ${CELULAR_EJEMPLO}` : CORREO_EJEMPLO);
  const espera = Number(reenviar) > 0 ? Number(reenviar) : 45;

  const [codigo, setCodigo] = useState(
    variante === "lleno" || variante === "validando" ? "481027" : variante === "error" ? "481072" : "",
  );
  const [estadoBase, setEstado] = useState<Estado>(
    variante === "error"
      ? "error"
      : variante === "validando"
        ? "validando"
        : variante === "sin-intentos"
          ? "sin-intentos"
          : variante === "vencido"
            ? "vencido"
            : "escribiendo",
  );
  const [intentos, setIntentos] = useState(variante === "error" ? 2 : variante === "sin-intentos" ? 0 : INTENTOS);
  const [paraReenviar, setParaReenviar] = useState(variante === "error" ? 32 : variante === "vencido" ? 0 : espera);
  const [vigencia, setVigencia] = useState(variante === "vencido" ? 0 : VIGENCIA);
  const [bloqueo, setBloqueo] = useState(variante === "sin-intentos" ? VIGENCIA : 0);
  const [reenviado, setReenviado] = useState(variante === "reenviado");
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
      const { valido } = await repo.verificarCodigo(valor);
      if (valido) {
        setEstado("exito");
        Vibration.vibrate(20);
        setTimeout(() => reiniciarPila("/alta/verificacion"), 400);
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
    [intentos, repo],
  );

  const pedirOtro = async () => {
    const r = await repo.reenviarCodigo();
    setCodigo("");
    setEstado("escribiendo");
    setIntentos(INTENTOS);
    setVigencia(VIGENCIA);
    setParaReenviar(r.segundosParaReenviar);
    setReenviado(true);
    campo.current?.focus();
  };

  const bloqueado = estado === "validando" || estado === "exito" || (estado === "sin-intentos" && bloqueo > 0) || estado === "vencido";

  return (
    <Pantalla
      cabecera={{ titulo: "Crear cuenta" }}
      accion={
        <Boton
          texto={estado === "validando" ? "Verificando…" : "Continuar"}
          cargando={estado === "validando"}
          deshabilitado={codigo.length < 6 || bloqueado}
          bloque
          onPress={() => void validar(codigo)}
        />
      }
    >
      <Avance paso={1} />
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="h2">Escribe el código</Texto>
        <Texto tono="secundario">
          {celular ? "Lo enviamos por SMS al " : "Lo enviamos a "}
          <Cifra style={{ flexWrap: "wrap" }}>{contacto}</Cifra>.
        </Texto>
        <Enlace texto={celular ? "Cambiar celular" : "Cambiar correo"} onPress={() => router.back()} />
      </View>

      <View style={{ gap: espacio[2] }}>
        <CampoCodigo
          ref={campo}
          valor={codigo}
          autoFocus
          error={estado === "error"}
          exito={estado === "exito"}
          deshabilitado={bloqueado && estado !== "exito"}
          onCambiar={(v) => {
            setCodigo(v);
            if (estado === "error") setEstado("escribiendo");
            if (v.length === 6) void validar(v);
          }}
        />
        {estado === "error" ? (
          <ErrorCampo>
            El código no coincide. Te quedan <Cifra>{intentos}</Cifra> {intentos === 1 ? "intento" : "intentos"}.
          </ErrorCampo>
        ) : null}
        {estado === "sin-intentos" ? (
          bloqueo > 0 ? (
            <ErrorCampo>
              Superaste los intentos. Pide un código nuevo en <Cifra>{reloj(bloqueo)}</Cifra>.
            </ErrorCampo>
          ) : (
            <Enlace texto="Reenviar código" onPress={() => void pedirOtro()} />
          )
        ) : null}
        {estado === "vencido" ? (
          <>
            <ErrorCampo>Este código venció. Pide uno nuevo.</ErrorCampo>
            <Enlace texto="Reenviar código" onPress={() => void pedirOtro()} />
          </>
        ) : null}
      </View>

      {reenviado ? (
        <View accessibilityLiveRegion="polite">
          <Aviso tipo="info" texto="Te enviamos un código nuevo." />
        </View>
      ) : null}

      <View style={{ gap: espacio[2] }}>
        {estado !== "sin-intentos" && estado !== "vencido" ? (
          paraReenviar > 0 ? (
            <Texto nivel="pie" mono tono="secundario" accessibilityLiveRegion="none">
              Puedes pedir otro código en {reloj(paraReenviar)}
            </Texto>
          ) : (
            <Enlace texto="Reenviar código" onPress={() => void pedirOtro()} />
          )
        ) : null}
        <Texto nivel="pie" tono="secundario">
          El código vence en <Cifra>10</Cifra> minutos.
        </Texto>
      </View>
    </Pantalla>
  );
}
