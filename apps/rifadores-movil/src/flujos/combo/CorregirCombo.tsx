/** Corregir los premios devueltos de un combo, uno por uno, y reenviar la rifa sin pagar de nuevo. */
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { agruparMiles, deEse, devueltos, falloDePapel, formatearFecha, papelObservado, textoObservacion, type PlanPremios, type PremioCombo, type Rifa } from "@clover/datos-rifadores";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { Boton, Campo, Icono, Pantalla, Tarjeta, Texto, Vacio } from "@/locales";
import { claro, espacio } from "@/tema";
import { ErrorCampo } from "@/flujos/f5/componentes";
import { usePapeles, type PruebaParaMandar } from "./papeles";
import { MiniPremio } from "./piezas";

const SIN_RED = "No pudimos enviar la corrección. Lo que cambiaste sigue aquí.";

export function CorregirCombo({ rifa, plan, titular, hoy, premioId }: { rifa: Rifa; plan: PlanPremios; titular: string; hoy: string; premioId?: string }) {
  const [actual, setActual] = useState(plan);
  // Los devueltos al entrar: el que se corrige deja de estar devuelto al guardarlo. Primero, el que se tocó.
  const [pendientes] = useState(() => {
    const ids = devueltos(plan).map((p) => p.id);
    return premioId && ids.includes(premioId) ? [premioId, ...ids.filter((x) => x !== premioId)] : ids;
  });
  const [cual, setCual] = useState(0);
  const premio = actual.premios.find((p) => p.id === pendientes[cual]);
  const volver = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifa.id } }));
  if (!premio) {
    return (
      <Pantalla cabecera={{ titulo: "Corregir", atras: volver }}>
        <Vacio icono="check-circulo" titulo="Ya no hay premios por corregir" accion={<Boton bloque texto="Ver cómo va la revisión" onPress={volver} />} />
      </Pantalla>
    );
  }
  return <Corregir key={premio.id} rifa={rifa} premio={premio} titular={titular} hoy={hoy} ultimo={cual === pendientes.length - 1} volver={volver} onPlan={setActual} onSeguir={() => setCual((x) => x + 1)} />;
}

function Corregir({ rifa, premio, titular, hoy, ultimo, volver, onPlan, onSeguir }: { rifa: Rifa; premio: PremioCombo; titular: string; hoy: string; ultimo: boolean; volver: () => void; onPlan: (p: PlanPremios) => void; onSeguir: () => void }) {
  const repo = useRepositorio();
  const [observacion] = useState(premio.observacion);
  const [observado] = useState(() => papelObservado(premio)?.tipo);
  const [valor, setValor] = useState(premio.valor);
  const [errorValor, setErrorValor] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const mandar = async (prueba: PruebaParaMandar) => {
    try {
      onPlan(await repo.guardarPruebaPremio(rifa.id, premio.id, prueba));
      return null;
    } catch (e) {
      return falloDePapel(e, mensajeServidor(e) ?? SIN_RED);
    }
  };
  // El avalúo se compara con el valor que se está corrigiendo aquí mismo.
  const { tarjetas, guardar, cambio } = usePapeles({ rifaId: rifa.id, premio: { ...premio, valor }, titular, hoy, observado, mandar });
  const { fecha } = textoObservacion(rifa);

  const reenviar = async () => {
    if (!valor) return setErrorValor("Escribe el valor del premio.");
    setFallo(null);
    setEnviando(true);
    try {
      if (valor !== premio.valor) onPlan(await repo.guardarPremio(rifa.id, premio.id, { valor }));
      if (!(await guardar())) return;
      setGuardado(true);
      if (!ultimo) return onSeguir();
      await repo.corregirRifa(rifa.id, "");
      router.replace({ pathname: "/rifa/[id]/revision", params: { id: rifa.id, aviso: "correccion" } });
    } catch (e) {
      setFallo(mensajeServidor(e) ?? SIN_RED);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Pantalla
      cabecera={{ titulo: "Corregir", atras: volver }}
      accion={
        <>
          <Texto nivel="pie" tono="secundario" centrado>
            {rifa.nivelGarantias === "verificada" ? "La revisamos otra vez y te avisamos." : "No tienes que pagar de nuevo."}
          </Texto>
          <Boton bloque variante="compra" texto={fallo ? "Intentar de nuevo" : ultimo ? "Reenviar a revisión" : "Guardar y seguir"} cargando={enviando} deshabilitado={!(cambio || valor !== premio.valor || guardado)} onPress={() => void reenviar()} />
        </>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <MiniPremio premio={premio} lado={64} />
        <Texto nivel="h1" accessibilityRole="header" style={{ flex: 1 }}>
          Papeles {deEse(premio)}
        </Texto>
      </View>
      {fallo ? <ErrorCampo texto={fallo} /> : null}
      <Tarjeta style={{ gap: espacio[2], padding: 18 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
          <Texto nivel="h2">Qué corregir</Texto>
        </View>
        <Texto>{observacion ?? "Revisa los papeles de este premio."}</Texto>
        <Texto nivel="pie" tono="secundario">
          Equipo de Clover{fecha ? ` · ${/^\d{4}-/.test(fecha) ? formatearFecha(fecha) : fecha}` : ""}
        </Texto>
      </Tarjeta>
      <Campo
        etiqueta="Valor del premio"
        prefijo="$"
        keyboardType="number-pad"
        inputMode="numeric"
        ayuda="Cámbialo solo si no es el del papel."
        value={valor ? agruparMiles(valor) : ""}
        onChangeText={(t) => {
          setValor(Number(t.replace(/\D/g, "")) || 0);
          setErrorValor(null);
        }}
        error={errorValor}
      />
      {tarjetas}
    </Pantalla>
  );
}
