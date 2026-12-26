/**
 * R26 con la API: el asistente contesta lo que responde el servidor (`repo.preguntarAsistente`). Leer la factura, revisar
 * el video y cambiar la descripción todavía no tienen ruta: no se ofrecen ni se simulan.
 */
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Fila, Grupo, Pantalla, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { PreguntaPropia, Puntos, RespuestaAsistente } from "@/flujos/f7/asistente";
import { BarraEscritura, LogoAsistente, MarcoHilo } from "@/flujos/f7/chat";
import { PIE_ASISTENTE } from "@/flujos/f7/guion";

interface Turno {
  id: string;
  pregunta: string;
  hora: string;
  respuesta?: string;
  error?: boolean;
}

const IDEAS = ["¿Cómo se elige al ganador?", "¿Cuánto me descuenta Clover?", "¿Cuándo recibo la plata?"];
const horaAhora = () => new Date(Date.now() - 5 * 3600_000).toISOString().slice(11, 16);

export function AsistenteServidor() {
  const repo = useRepositorio();
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [borrador, setBorrador] = useState("");
  const cuenta = useRef(0);

  const preguntar = async (texto: string, reintento?: string) => {
    const pregunta = texto.trim();
    if (!pregunta) return;
    const id = reintento ?? `t${++cuenta.current}`;
    const turno: Turno = { id, pregunta, hora: horaAhora() };
    setBorrador("");
    setTurnos((ts) => (reintento ? ts.map((t) => (t.id === id ? turno : t)) : [...ts, turno]));
    const cerrar = (con: Partial<Turno>) => setTurnos((ts) => ts.map((t) => (t.id === id ? { ...t, ...con } : t)));
    try {
      cerrar({ respuesta: (await repo.preguntarAsistente(pregunta)).texto });
    } catch {
      cerrar({ error: true });
    }
  };

  return (
    <Pantalla fija cabecera={{ titulo: "Asistente de Clover", subtitulo: "Inteligencia artificial", cerrar: () => (router.canGoBack() ? router.back() : router.replace("/mensajes")), inicio: <LogoAsistente tamano={40} /> }}>
      <MarcoHilo pie={<BarraEscritura valor={borrador} onCambio={setBorrador} onEnviar={() => void preguntar(borrador)} marcador="Pregunta lo que quieras" abajo={PIE_ASISTENTE} />}>
        {(hueco) => (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: margen, paddingTop: 10, paddingBottom: hueco, gap: 22 }}>
            {turnos.length === 0 ? (
              <View style={{ gap: espacio[5], marginTop: espacio[5] }}>
                <LogoAsistente tamano={64} />
                <View style={{ gap: espacio[2] }}>
                  <Texto nivel="h1">{"¿En qué te ayudo\ncon tu rifa?"}</Texto>
                  <Texto tono="secundario">Pregúntame por las reglas, los pagos y las entregas.</Texto>
                </View>
                <Grupo>
                  {IDEAS.map((i) => (
                    <Fila key={i} icono="info" titulo={i} onPress={() => void preguntar(i)} />
                  ))}
                </Grupo>
              </View>
            ) : null}
            {turnos.map((t) => (
              <View key={t.id} style={{ gap: 22 }}>
                <PreguntaPropia texto={t.pregunta} hora={t.hora} error={t.error} onReintentar={() => void preguntar(t.pregunta, t.id)} />
                {t.error ? null : (
                  <View accessibilityLiveRegion="polite">
                    <RespuestaAsistente texto={t.respuesta ?? "Escribiendo una respuesta…"}>{t.respuesta ? null : <Puntos />}</RespuestaAsistente>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
        )}
      </MarcoHilo>
    </Pantalla>
  );
}
