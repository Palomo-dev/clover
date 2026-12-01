/**
 * C12 · Ganaste. Los tres pasos para reclamar el premio (identidad, entrega y declaración jurada),
 * con su avance, su estado y el plazo. Lee el proceso con `repo.reclamo(boletoId)`.
 */
import { type Reclamo, fecha, numeroBoleto, pesos } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { Aviso, Boton, Cabecera, Desplazable, Esqueleto, Estado, Etiqueta, Pantalla, PieFijo, Texto } from "@/locales";
import { espacio, margen } from "@/tema";
import { ListaDatos, MarcadorPremio, PasosAvance, verificadoExtra, type PasoAvance } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { MOTIVO_RECHAZO, conPunto } from "./comun/texto";

const DIA = 24 * 60 * 60 * 1000;

/** Pasos, avance y acción principal según el estado del reclamo. */
export function estadoPremio(reclamo: Reclamo, rifador: string, ahora: Date) {
  const { identidad, entrega, declaracion } = reclamo.pasos;
  const e = reclamo.entrega;
  const recibido = e?.recibido ?? false;
  const vencido = identidad !== "hecho" && ahora.getTime() > Date.parse(reclamo.plazo);
  const franja = e ? e.franja.charAt(0).toLowerCase() + e.franja.slice(1) : "";

  const paso1: PasoAvance =
    identidad === "hecho"
      ? { titulo: "Verifica tu identidad", estado: "Hecho", forma: "hecho" }
      : identidad === "en_revision"
        ? { titulo: "Verifica tu identidad", estado: "En revisión", forma: "disponible", texto: "Recibimos tus fotos. Te avisamos en menos de 24 horas." }
        : identidad === "rechazado"
          ? { titulo: "Verifica tu identidad", estado: "Rechazada", forma: "disponible", destacado: true, texto: MOTIVO_RECHAZO }
          : { titulo: "Verifica tu identidad", estado: "Por hacer", forma: "disponible", destacado: true, texto: "Foto de tu cédula por ambas caras y una selfie. Toma unos 3 minutos." };

  const textoEntrega = conPunto(`Acuerda fecha, hora y lugar con ${rifador}`);
  const paso2: PasoAvance =
    identidad !== "hecho"
      ? { titulo: "Coordina la entrega", estado: "Después del paso 1", forma: "bloqueado", texto: textoEntrega }
      : entrega === "hecho" && e
        ? { titulo: "Coordina la entrega", estado: "Hecho", forma: "hecho", texto: `Entrega el ${fecha(e.fecha)}, ${franja}.` }
        : entrega === "en_revision"
          ? { titulo: "Coordina la entrega", estado: "Propuesta enviada", forma: "disponible", texto: `Te avisamos cuando ${rifador} responda.` }
          : e && !e.acordada
            ? { titulo: "Coordina la entrega", estado: "Propuesta nueva", forma: "disponible", destacado: true, texto: `${rifador} propuso entregarte tu premio el ${fecha(e.fecha)}, ${franja}.` }
            : { titulo: "Coordina la entrega", estado: "Por hacer", forma: "disponible", destacado: true, texto: textoEntrega };

  const textoDeclaracion = "Declaras que recibiste el premio y que eres la titular del boleto. Se firma el día de la entrega.";
  const paso3: PasoAvance =
    entrega !== "hecho"
      ? { titulo: "Firma la declaración jurada", estado: "Después del paso 2", forma: "bloqueado", texto: textoDeclaracion }
      : declaracion === "hecho" || recibido
        ? { titulo: "Firma la declaración jurada", estado: "Hecho", forma: "hecho", texto: textoDeclaracion }
        : declaracion === "en_revision"
          ? { titulo: "Firma la declaración jurada", estado: "En revisión", forma: "disponible", texto: textoDeclaracion }
          : { titulo: "Firma la declaración jurada", estado: "Por hacer", forma: "disponible", destacado: true, texto: textoDeclaracion };

  let pasos = [paso1, paso2, paso3];
  if (vencido) pasos = pasos.map((p) => ({ ...p, forma: "bloqueado" as const, destacado: false }));
  const hechos = pasos.filter((p) => p.forma === "hecho").length;

  const accion: { texto: string; destino: "verificacion" | "entrega" | "reclamo" } = vencido
    ? { texto: "Abrir un reclamo", destino: "reclamo" }
    : identidad === "pendiente"
      ? { texto: "Empezar", destino: "verificacion" }
      : identidad === "en_revision"
        ? { texto: "Ver el estado", destino: "verificacion" }
        : identidad === "rechazado"
          ? { texto: "Corregir mi verificación", destino: "verificacion" }
          : recibido
            ? { texto: "Ver el acta de entrega", destino: "entrega" }
            : entrega === "hecho"
              ? { texto: "Ver la entrega", destino: "entrega" }
              : e && !e.acordada && entrega === "pendiente"
                ? { texto: "Revisar la propuesta", destino: "entrega" }
                : { texto: "Coordinar la entrega", destino: "entrega" };

  const dias = Math.max(0, Math.floor((Date.parse(reclamo.plazo) - ahora.getTime()) / DIA));
  const diasTexto = dias === 1 ? "1 día" : `${dias} días`;
  const plazo =
    identidad === "hecho" || vencido
      ? null
      : dias <= 7
        ? `Te quedan ${diasTexto} para verificar tu identidad: hasta el ${fecha(reclamo.plazo)}.`
        : `Tienes hasta el ${fecha(reclamo.plazo)} para verificar tu identidad. Te quedan ${diasTexto}.`;

  return { pasos, hechos, accion, plazo, vencido, recibido };
}

export default function C12Ganaste() {
  const { boletoId } = useLocalSearchParams<{ boletoId: string }>();
  const ahora = useAhora(60000);
  const carga = useCarga(
    async (r) => {
      const [datos, reclamo] = await Promise.all([r.boleto(boletoId), r.reclamo(boletoId)]);
      return { ...datos, reclamo };
    },
    [boletoId],
  );
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/boletos"));
  const reclamar = () => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } });

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Tu premio" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar tu premio" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }} accessible accessibilityLabel="Cargando tu premio">
            <Esqueleto alto={160} />
            <Esqueleto alto={20} ancho="60%" />
            <Esqueleto alto={16} />
            <Esqueleto alto={16} ancho="80%" />
            {[0, 1, 2].map((i) => (
              <Esqueleto key={i} alto={56} />
            ))}
          </View>
        )}
      </Pantalla>
    );
  }

  const { boleto, rifa, rifador, reclamo } = carga.datos;
  const p = estadoPremio(reclamo, rifador.nombre, ahora);
  const ir = () =>
    p.accion.destino === "reclamo" ? reclamar() : router.push(p.accion.destino === "verificacion" ? `/verificacion/${boleto.id}` : `/premio/${boleto.id}/entrega`);

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Tu premio" onAtras={volver} />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
        <View style={{ gap: espacio[3] }}>
          <MarcadorPremio alto={160} nota="FOTO DEL PREMIO" />
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }}>
            <Texto nivel="h3" style={{ flex: 1 }}>
              {rifa.nombre}
            </Texto>
            <Etiqueta tono="ganador" icono="ganador">
              Ganador
            </Etiqueta>
          </View>
          <ListaDatos
            filas={[
              { rotulo: "Valor del premio", valor: pesos(rifa.valorPremio), mono: true },
              { rotulo: "Tu boleto", valor: numeroBoleto(boleto.numero, rifa.cifras), mono: true },
              { rotulo: "Rifador", valor: rifador.nombre, extra: verificadoExtra(rifador.verificado) },
            ]}
          />
        </View>

        <Texto nivel="h2">Ganaste. Ahora reclama tu premio.</Texto>

        {p.vencido ? (
          <View style={{ gap: espacio[3] }}>
            <Aviso icono="reloj">{`El plazo para reclamar venció el ${fecha(reclamo.plazo)}.`}</Aviso>
            <Texto>Si crees que es un error o tuviste un problema para reclamar, abre un reclamo y lo revisamos.</Texto>
          </View>
        ) : p.recibido && reclamo.entrega ? (
          <Aviso tono="exito">{`Premio entregado el ${fecha(reclamo.entrega.fecha)}. Guardamos el acta y tu declaración en tu cuenta.`}</Aviso>
        ) : p.plazo ? (
          <Aviso icono="reloj">{p.plazo}</Aviso>
        ) : null}

        <PasosAvance pasos={p.pasos} hechos={p.hechos} />

        <Aviso icono="candado">Reclamar tu premio no tiene costo. Nadie de Clover ni del rifador te va a pedir dinero, claves ni códigos para entregártelo.</Aviso>

        <View style={{ alignItems: "flex-start", marginLeft: -espacio[3] }}>
          <Boton variante="texto" onPress={() => router.push({ pathname: "/asistente", params: { pregunta: `¿Cómo reclamo mi premio de la rifa ${rifa.nombre}?` } })}>
            Preguntas sobre tu premio
          </Boton>
          <Boton variante="texto" onPress={reclamar}>
            Abrir un reclamo
          </Boton>
        </View>
      </Desplazable>
      <PieFijo enPestanas style={{ paddingBottom: espacio[3] }}>
        <Boton bloque onPress={ir}>
          {p.accion.texto}
        </Boton>
      </PieFijo>
    </Pantalla>
  );
}
