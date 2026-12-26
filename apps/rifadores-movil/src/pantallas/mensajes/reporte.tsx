/** Reportar una conversación, un grupo o una pregunta, y lo que se ve cuando el reporte llegó. */
import { AreaTexto, Campo } from "@clover/ui-movil";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { FilaRadio } from "@/flujos/f7/chat";
import { CODIGO_REPORTE, MOTIVOS_REPORTE } from "@/flujos/f7/guion";
import { Boton, Hoja, Icono, Lista, Pantalla, Texto } from "@/locales";
import { color, espacio, esquina } from "@/tema";

export function HojaReporte({ visible, id, alias, grupo, pregunta, onCerrar, onListo, onFallo }: { visible: boolean; id: string; alias: string; grupo?: boolean; /** Una pregunta de la ficha, no una conversación. */ pregunta?: boolean; onCerrar: () => void; onListo: () => void; onFallo: (e: unknown) => void }) {
  const repo = useRepositorio();
  const [motivo, setMotivo] = useState<string | null>(null);
  const [detalles, setDetalles] = useState("");
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    setEnviando(true);
    try {
      const texto = `${motivo ?? ""}${detalles.trim() ? ` · ${detalles.trim()}` : ""}`;
      await (pregunta ? repo.reportarPregunta(id, texto) : repo.reportarConversacion(id, texto));
      onListo();
    } catch (e) {
      onFallo(e);
    }
    setEnviando(false);
  };
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo={`¿Qué pasó ${grupo ? "en" : "con"} ${alias}?`} bloqueada={enviando} accion={<Boton bloque texto="Enviar el reporte" deshabilitado={!motivo} cargando={enviando} onPress={() => void enviar()} />}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Qué pasó">
        <Lista suelta>
          {MOTIVOS_REPORTE.map((m) => (
            <FilaRadio key={m} marcada={motivo === m} titulo={m} onPress={() => setMotivo(m)} />
          ))}
        </Lista>
      </View>
      {motivo ? (
        <Campo etiqueta="Detalles" opcional>
          <AreaTexto valor={detalles} onChangeText={setDetalles} marcador="Escribe lo que pasó" filas={3} maxLength={500} />
        </Campo>
      ) : null}
      <Texto nivel="pie" tono="secundario">
        {pregunta ? "Clover recibe esta pregunta." : "Clover recibe los últimos 20 mensajes."} {grupo ? "El grupo" : alias} no se entera.
      </Texto>
    </Hoja>
  );
}

export function ReporteRecibido({ onVolver, onBloquear, alias }: { onVolver: () => void; onBloquear?: () => void; alias: string }) {
  const repo = useRepositorio();
  return (
    <Pantalla cabecera={{ atras: onVolver }}>
      <View style={{ paddingTop: 72, gap: espacio[4] }} accessibilityLiveRegion="polite">
        <View style={[esquina.bloque, { width: 96, height: 96, alignItems: "center", justifyContent: "center", backgroundColor: color.energia }]}>
          <Icono nombre="check" tamano={48} color={color.sobreEnergia} />
        </View>
        <Texto nivel="h1">Recibimos tu reporte</Texto>
        <Texto tono="secundario">{repo.origen === "api" ? "" : `Código ${CODIGO_REPORTE}. `}Una persona de Clover lo revisa y te contamos qué decidió.</Texto>
        <View style={{ gap: 10, marginTop: espacio[2] }}>
          <Boton bloque texto="Volver a Mensajes" onPress={() => router.replace("/mensajes")} />
          {onBloquear ? <Boton bloque variante="secundario" texto={`Bloquear a ${alias}`} onPress={onBloquear} /> : null}
        </View>
      </View>
    </Pantalla>
  );
}
