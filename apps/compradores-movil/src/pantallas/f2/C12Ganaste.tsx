/**
 * C12 · Ganaste. Los tres pasos para reclamar el premio (identidad, entrega y declaración jurada),
 * con su avance, su estado y el plazo. Lee el proceso con `repo.reclamo(boletoId)`.
 */
import { type Reclamo, fecha, identidadEnPersona, numeroBoleto, pesos } from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useCarga } from "@/datos/repositorio";
import { useAlVolver } from "../cuenta/gustos-comun";
import { Aviso, Boton, Cabecera, Datos, Desplazable, Dock, Enlace, Esqueleto, Estado, Etiqueta, LineaResponsable, Pantalla, TituloGrande } from "@/locales";
import { espacio, esquina, margen } from "@/tema";
import { Enlaces, FotoRifa } from "../comun/rifa";
import { FilaPlazoVencido } from "../compra2026/caso-piezas";
import { TarjetaPremios } from "../compra2026/combo";
import { FichaNumero, PasosAvance, type PasoAvance } from "./comun/componentes";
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

  const enPersona = identidadEnPersona(reclamo);
  const paso1: PasoAvance = enPersona
    ? { titulo: "Verifica tu identidad", estado: "En persona", forma: "disponible", texto: `${enPersona.texto}.` }
    : identidad === "hecho"
      ? { titulo: "Verifica tu identidad", estado: "Hecho", forma: "hecho" }
      : identidad === "en_revision"
        ? { titulo: "Verifica tu identidad", estado: "En revisión", forma: "disponible", texto: "Recibimos tus fotos. Te avisamos en menos de 24 horas." }
        : identidad === "rechazado"
          ? { titulo: "Verifica tu identidad", estado: "Rechazada", forma: "disponible", destacado: true, texto: reclamo.rechazo?.motivo ?? MOTIVO_RECHAZO }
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

  const textoDeclaracion = "Declaras que recibiste el premio y que el boleto es tuyo. Se firma el día de la entrega.";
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
      ? { texto: "Verificar mi identidad", destino: "verificacion" }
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
  const plazo = identidad === "hecho" || vencido ? null : `Son tres pasos. Hazlo antes del ${fecha(reclamo.plazo)}.`;

  const quedan = plazo === null ? null : dias === 1 ? "Te queda 1 día" : `Te quedan ${dias} días`;

  return { pasos, hechos, accion, plazo, quedan, vencido, recibido };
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
  /* Al volver de verificarse o de la entrega, los pasos ya cambiaron. */
  useAlVolver(() => void carga.refrescar());
  const volver = () => (router.canGoBack() ? router.back() : router.replace("/boletos"));
  const reclamar = () => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } });

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Tu premio" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado error icono="alerta" titulo="No pudimos cargar tu premio" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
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
  const base = estadoPremio(reclamo, rifador.nombre, ahora);
  const { combo } = reclamo;
  const enPersona = identidadEnPersona(reclamo) !== undefined;
  /* Un combo se entrega premio por premio: con la identidad lista, todo sigue en «Tus premios». */
  const p = combo && !base.vencido && reclamo.pasos.identidad === "hecho" ? { ...base, recibido: combo.entregados >= combo.total, accion: { texto: "Ver mis premios", destino: "entrega" as const } } : base;
  const atrasada = !p.recibido && Boolean(reclamo.venceEntrega && ahora.getTime() > Date.parse(reclamo.venceEntrega));
  const ir = () =>
    p.accion.destino === "reclamo" ? reclamar() : router.push(p.accion.destino === "verificacion" ? `/verificacion/${boleto.id}` : `/premio/${boleto.id}/entrega`);

  const [titulo, detalle] = p.vencido
    ? ["Se venció el plazo", `El plazo para reclamar terminó el ${fecha(reclamo.plazo)}. Si tuviste un problema para hacerlo, cuéntanos y lo revisamos.`]
    : combo
      ? p.recibido
        ? [`Ya son tuyos los ${combo.total}`, `Guardamos las ${combo.total} actas en tu boleto.`]
        : [`Son tuyos los ${combo.total}. Ahora reclámalos`, p.plazo ?? (enPersona ? "Cada premio tiene su fecha y su acta. Al recibir, muestra tu cédula original." : "Ya verificamos tu identidad. Cada premio tiene su fecha y su acta.")]
      : p.recibido && reclamo.entrega
        ? ["Ya es tuyo", `Entregado el ${fecha(reclamo.entrega.fecha)}. Guardamos el acta y tu declaración.`]
        : ["Es tuyo. Ahora reclámalo", p.plazo ?? (enPersona ? "Falta la entrega. Ese día muestras tu cédula original." : "Ya verificamos tu identidad. Falta la entrega.")];

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo={combo ? "Tus premios" : "Tu premio"} onAtras={volver} />
      <Desplazable>
        <View>
          <FotoRifa rifa={rifa} proporcion="16:10" style={esquina.bloque} />
          <View style={{ position: "absolute", left: 14, bottom: 14 }}>
            <FichaNumero numero={numeroBoleto(boleto.numero, rifa.cifras)} tono="ganador" />
          </View>
        </View>

        <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
          <TituloGrande detalle={detalle}>{titulo}</TituloGrande>
          {p.quedan ? (
            <Etiqueta tono="pendiente" icono="reloj" style={{ alignSelf: "flex-start" }}>
              {p.quedan}
            </Etiqueta>
          ) : null}
        </View>

        {atrasada && !combo ? <FilaPlazoVencido boletoId={boleto.id} clover={Boolean(rifa.garantias.respaldo)} /> : null}

        {combo && reclamo.pasos.identidad === "hecho" ? <TarjetaPremios premios={rifa.premios ?? []} /> : <PasosAvance pasos={p.pasos} hechos={p.hechos} onPress={ir} />}

        <Datos
          pares={[
            { rotulo: combo ? "Premios" : "Premio", valor: rifa.nombre },
            { rotulo: "Valor", valor: pesos(rifa.valorPremio, rifa.moneda) },
            { rotulo: "Rifador", valor: rifador.nombre },
            { rotulo: "Se sorteó", valor: fecha(rifa.fechaSorteo) },
          ]}
        />

        <Aviso icono="candado">Reclamar no tiene costo. Nadie de Clover ni del rifador te va a pedir dinero, claves ni códigos.</Aviso>

        <Enlaces>
          <Enlace onPress={() => router.push({ pathname: "/asistente", params: { pregunta: `¿Cómo reclamo mi premio de la rifa ${rifa.nombre}?` } })}>Preguntas sobre tu premio</Enlace>
          <Enlace onPress={reclamar}>Abrir un reclamo</Enlace>
        </Enlaces>
        <LineaResponsable />
      </Desplazable>
      <Dock>
        <Boton variante={p.accion.destino === "verificacion" ? "compra" : "principal"} onPress={ir}>
          {p.accion.texto}
        </Boton>
      </Dock>
    </Pantalla>
  );
}
