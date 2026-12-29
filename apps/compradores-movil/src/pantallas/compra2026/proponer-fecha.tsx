/**
 * «Propón otra fecha» (tablero EntregaFecha): cinco días a la vista, el calendario para otro día, la hora y un comentario.
 * Si todavía nadie propuso, quien ganó propone primero y también dice dónde recibirlo.
 */
import { fecha, partesColombia } from "@clover/datos-compradores";
import { Calendario } from "@clover/ui-movil";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Boton, Campo, Chip, Enlace, Esqueleto, Hoja, Texto, useTema } from "@/locales";
import { espacio, esquina } from "@/tema";
import { Fallo } from "../cuenta/piezas";
import { conPunto } from "../f2/comun/texto";
import { mensajeDe } from "./RespaldoPremio";

const UN_DIA = 24 * 60 * 60 * 1000;
const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"] as const;
const mediodia = (dia: string) => new Date(`${dia}T12:00:00Z`);

/** Día de calendario en Colombia, «AAAA-MM-DD». */
export function diaColombia(d: Date): string {
  const p = partesColombia(d);
  return `${p.anio}-${String(p.mes).padStart(2, "0")}-${String(p.dia).padStart(2, "0")}`;
}

/**
 * Desde mañana y hasta el plazo del rifador. Si el plazo ya pasó, igual se puede acordar un día del mes que sigue.
 * `dias`: los cinco primeros, sin domingos ni el que ya propusieron.
 */
export function diasParaProponer(ahora: Date, plazo: string, sinDia?: string): { minimo: string; maximo: string; dias: string[] } {
  const minimo = diaColombia(new Date(ahora.getTime() + UN_DIA));
  const limite = diaColombia(new Date(plazo));
  const maximo = limite < minimo ? diaColombia(new Date(ahora.getTime() + 31 * UN_DIA)) : limite;
  const dias: string[] = [];
  for (let i = 1; dias.length < 5 && i < 15; i++) {
    const d = diaColombia(new Date(ahora.getTime() + i * UN_DIA));
    if (d <= maximo && d !== sinDia && mediodia(d).getUTCDay() !== 0) dias.push(d);
  }
  return { minimo, maximo, dias };
}

const enPalabras = (dia: string) => {
  const f = mediodia(dia);
  return `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} de ${MESES[f.getUTCMonth()]}`;
};

/** Un día: el nombre corto y la cifra, con la Esquina Ganadora. */
function CeldaDia({ dia, elegido, onPress }: { dia: string; elegido: boolean; onPress: () => void }) {
  const tema = useTema();
  const f = mediodia(dia);
  const tinta = elegido ? { color: tema.sobreAccion } : null;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegido, selected: elegido }}
      accessibilityLabel={enPalabras(dia)}
      onPress={onPress}
      style={({ pressed }) => [{ flex: 1, minHeight: 72, alignItems: "center", justifyContent: "center", gap: 2, paddingVertical: espacio[2], backgroundColor: elegido ? tema.accion : tema.superficieHundida, opacity: pressed ? 0.7 : 1 }, esquina.chica]}
    >
      <Texto nivel="rotulo" style={tinta}>
        {DIAS[f.getUTCDay()] ?? ""}
      </Texto>
      <Texto nivel="h2" style={tinta}>
        {String(f.getUTCDate())}
      </Texto>
    </Pressable>
  );
}

export interface PropuestaFecha {
  /** Día y hora de inicio, en hora de Colombia. */
  fecha: string;
  franja: string;
  comentario?: string;
  /** Solo si propone primero. */
  direccion?: string;
}

/** Se monta al abrirla: así empieza siempre en blanco. */
export function HojaProponerFecha({
  primera,
  rifador,
  plazo,
  franjas: propias,
  sinDia,
  ahora,
  onCerrar,
  onEnviar,
}: {
  /** Todavía nadie ha propuesto: también se dice dónde recibirlo. */
  primera: boolean;
  rifador: string;
  plazo: string;
  /** Las que manda el servidor para este premio. Sin ellas, las de los parámetros. */
  franjas?: string[];
  /** El día que ya propusieron: no se ofrece otra vez. */
  sinDia?: string;
  ahora: Date;
  onCerrar: () => void;
  onEnviar: (p: PropuestaFecha) => Promise<void>;
}) {
  const parametros = useCarga(async (r) => (propias?.length ? propias : (await r.parametros()).franjasEntrega), []);
  const { minimo, maximo, dias } = diasParaProponer(ahora, plazo, sinDia);
  const [dia, setDia] = useState("");
  const [otro, setOtro] = useState(false);
  const [franja, setFranja] = useState("");
  const [comentario, setComentario] = useState("");
  const [direccion, setDireccion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const falta = !dia || !franja || (primera && direccion.trim().length < 10);

  const enviar = async () => {
    if (falta || enviando) return;
    setEnviando(true);
    setFallo(null);
    try {
      await onEnviar({
        fecha: `${dia}T${franja.match(/\d{2}:\d{2}/)?.[0] ?? "09:00"}:00-05:00`,
        franja,
        ...(comentario.trim() ? { comentario: comentario.trim() } : {}),
        ...(primera ? { direccion: direccion.trim() } : {}),
      });
    } catch (e) {
      setFallo(mensajeDe(e, "No pudimos enviar tu propuesta. Intenta de nuevo."));
      setEnviando(false);
    }
  };

  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo={primera ? "Propón la fecha" : "Propón otra fecha"}
      bloqueada={enviando}
      testID="hoja-fecha"
      acciones={
        <Boton bloque grande deshabilitado={falta} cargando={enviando} onPress={() => void enviar()}>
          Enviar propuesta
        </Boton>
      }
    >
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="cuerpoFuerte">Día</Texto>
        {otro ? (
          <Calendario etiqueta="Día de la entrega" valor={dia || undefined} minimo={minimo} maximo={maximo} alElegir={setDia} />
        ) : (
          <View accessibilityRole="radiogroup" accessibilityLabel="Día" style={{ flexDirection: "row", gap: espacio[2] }}>
            {dias.map((d) => (
              <CeldaDia key={d} dia={d} elegido={dia === d} onPress={() => setDia(d)} />
            ))}
          </View>
        )}
        {otro ? (
          <Texto nivel="pie" tono="2">{`${dia ? `Elegiste el ${fecha(`${dia}T12:00:00-05:00`)}. ` : ""}Puedes elegir hasta el ${fecha(`${maximo}T12:00:00-05:00`)}.`}</Texto>
        ) : (
          <View style={{ alignSelf: "flex-start" }}>
            <Enlace
              onPress={() => {
                setOtro(true);
                setDia("");
              }}
            >
              Elegir otro día
            </Enlace>
          </View>
        )}
      </View>
      <View style={{ gap: espacio[2] }}>
        <Texto nivel="cuerpoFuerte">Hora</Texto>
        {parametros.estado === "error" ? (
          <View style={{ gap: espacio[2], alignItems: "flex-start" }}>
            <Fallo>No pudimos cargar las horas.</Fallo>
            <Enlace onPress={parametros.reintentar}>Intentar de nuevo</Enlace>
          </View>
        ) : parametros.estado === "cargando" ? (
          <Esqueleto alto={40} />
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {parametros.datos.map((f) => (
              <Chip key={f} activo={franja === f} onPress={() => setFranja(f)}>
                {f.replace(/^entre (?:las )?(.+) y (?:las )?(.+)$/i, "$1 a $2")}
              </Chip>
            ))}
          </View>
        )}
      </View>
      {primera ? <Campo etiqueta="Dirección de entrega" ayuda={`Completa, con la ciudad. Solo la ve ${conPunto(rifador)}`} value={direccion} onChangeText={setDireccion} autoComplete="street-address" maxLength={200} /> : null}
      <Campo etiqueta="Comentario para el rifador (opcional)" placeholder="Máximo 200 caracteres" value={comentario} onChangeText={(v) => setComentario(v.slice(0, 200))} maxLength={200} multilinea />
      {fallo ? <Fallo>{fallo}</Fallo> : null}
    </Hoja>
  );
}
