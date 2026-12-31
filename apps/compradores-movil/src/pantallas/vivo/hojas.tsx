/** Hojas sobre el en vivo: entrar para participar y reportar. El video sigue detrás. */
import type { MotivoReporteVivo } from "@clover/datos-compradores";
import { esperarCapas, Pressable } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useIngresoCelular } from "@/datos/ingresoCelular";
import { useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Hoja, Icono, Texto, useTema } from "@/locales";
import { motivoDe } from "./usar-en-vivo";

export type ParaQue = "comentar" | "me_gusta" | "recordar" | "reportar";

const TITULO: Record<ParaQue, string> = {
  comentar: "Entra para comentar",
  me_gusta: "Entra para dar me gusta",
  recordar: "Entra para que te lo recordemos",
  reportar: "Entra para reportar",
};

/** Sin cuenta: por qué hace falta y por dónde entrar. Al terminar vuelve a esta misma pantalla. */
export function HojaEntrar({ para, onCerrar }: { para: ParaQue | null; onCerrar: () => void }) {
  const { setDespuesDeIngresar } = useApp();
  const conCelular = useIngresoCelular();
  /* Al cerrar, la hoja sale con lo último que decía. */
  const [visto, setVisto] = useState(para);
  if (para && para !== visto) setVisto(para);
  const entrar = async (ruta: "/ingreso" | "/ingreso?con=correo") => {
    onCerrar();
    await esperarCapas();
    setDespuesDeIngresar(null);
    router.push(ruta);
  };
  return (
    <Hoja
      visible={para !== null}
      onCerrar={onCerrar}
      titulo={TITULO[visto ?? "comentar"]}
      testID="hoja-entrar"
      acciones={
        <>
          {conCelular ? (
            <Boton bloque variante="compra" icono="celular" onPress={() => void entrar("/ingreso")}>
              Entrar con tu celular
            </Boton>
          ) : null}
          <Boton bloque variante={conCelular ? "secundario" : "compra"} icono="correo" onPress={() => void entrar("/ingreso?con=correo")}>
            Entrar con tu correo
          </Boton>
          <Boton bloque variante="texto" onPress={onCerrar}>
            {visto === "recordar" ? "Ahora no" : "Seguir viendo"}
          </Boton>
        </>
      }
    >
      <Texto>Puedes ver el en vivo sin cuenta. Para escribir, preguntar o comprar necesitas una.</Texto>
    </Hoja>
  );
}

function Motivo({ texto, elegido, linea, onPress }: { texto: string; elegido: boolean; linea: boolean; onPress: () => void }) {
  const tema = useTema();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: elegido }}
      accessibilityLabel={texto}
      style={({ pressed }) => ({ minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: linea ? 1 : 0, borderTopColor: tema.borde, opacity: pressed ? 0.6 : 1 })}
    >
      <View style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: elegido ? 0 : 2, borderColor: tema.bordeControl, backgroundColor: elegido ? tema.accion : "transparent" }}>
        {elegido ? <Icono nombre="check" tamano={16} color={tema.sobreAccion} /> : null}
      </View>
      <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </Pressable>
  );
}

export function HojaReportar({ visible, rifaId, motivos, onCerrar, onEnviado }: { visible: boolean; rifaId: string; motivos: MotivoReporteVivo[]; onCerrar: () => void; onEnviado: () => void }) {
  const repo = useRepositorio();
  const [motivo, setMotivo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enviar = async () => {
    if (!motivo) return setError("Elige qué está pasando.");
    setEnviando(true);
    setError(null);
    try {
      await repo.reportarEnVivo(rifaId, { motivo });
      setMotivo(null);
      onEnviado();
    } catch (e) {
      setError(motivoDe(e));
    } finally {
      setEnviando(false);
    }
  };
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="¿Qué está pasando?"
      testID="hoja-reportar"
      acciones={
        <>
          {error ? (
            <Texto nivel="pieFuerte" tono="error" accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {error}
            </Texto>
          ) : null}
          <Boton bloque cargando={enviando} onPress={() => void enviar()}>
            Enviar el reporte
          </Boton>
          <Texto nivel="pie" tono="2" alineacion="center">
            Lo revisa una persona de Clover.
          </Texto>
        </>
      }
    >
      <View accessibilityRole="radiogroup">
        {motivos.map((m, i) => (
          <Motivo
            key={m.codigo}
            texto={m.texto}
            elegido={motivo === m.codigo}
            linea={i > 0}
            onPress={() => {
              setMotivo(m.codigo);
              setError(null);
            }}
          />
        ))}
      </View>
    </Hoja>
  );
}
