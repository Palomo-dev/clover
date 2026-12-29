/**
 * El respaldo de un premio ganado: pedir que Clover responda, ver cómo va, decidir si sirve el equivalente y confirmar
 * que llegó (tableros RespaldoDia30, RespaldoPedir, RespaldoCurso, RespaldoPropuesta, RespaldoAceptado y
 * RespaldoEntregado). El servidor decide si ya se puede pedir; aquí solo se dice por qué no.
 */
import {
  ciudadDeDireccion,
  corto as enCorto,
  direccionDeEntrega,
  diaYMes,
  ErrorDatos,
  fecha,
  franjaConArticulo,
  momentoCaso,
  numeroBoleto,
  pasosDelCaso,
  pesos,
  porQueNoRespaldo,
  premioEnFrase,
  type MotivoRespaldo,
  type RespaldoPremio as TipoRespaldo,
} from "@clover/datos-compradores";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { Boton, Campo, Datos, Dialogo, Enlace, Etiqueta, Grupo, Hoja, Pasos, Tarjeta, Texto } from "@/locales";
import { espacio, esquina } from "@/tema";
import { FilaDeRifa } from "../comun/rifa";
import { Centrado, ConSesion, Esperando, Fallo, FilaRadio, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { errorArchivo, HojaArchivo, type ArchivoElegido } from "../f2/comun/HojaArchivo";
import { BloqueCaso, escribirAClover, FilaQue, PaginaCumplida } from "./caso-piezas";
import { FotoDePremio } from "./dibujos";

const MOTIVOS: readonly (readonly [MotivoRespaldo, string])[] = [
  ["no_entregado", "No me han entregado nada"],
  ["otra_cosa", "Me entregaron otra cosa"],
  ["danado", "Llegó dañado o incompleto"],
];

export const mensajeDe = (e: unknown, porDefecto: string): string => (e instanceof ErrorDatos && e.message ? e.message : porDefecto);

export default function RespaldoPremio() {
  const { boletoId, premio } = useLocalSearchParams<{ boletoId: string; premio?: string }>();
  return (
    <ConSesion ruta={`/premio/${boletoId}/respaldo${premio ? `?premio=${encodeURIComponent(premio)}` : ""}`} texto="Así ves cómo va la entrega de tu premio.">
      <Caso boletoId={boletoId} premioId={premio} />
    </ConSesion>
  );
}

function Caso({ boletoId, premioId }: { boletoId: string; premioId?: string }) {
  const repo = useRepositorio();
  const abrirDocumento = useDocumento();
  const opciones = premioId ? { premioId } : undefined;
  const carga = useCarga(
    async (r) => {
      const [datos, reclamo, respaldo] = await Promise.all([r.boleto(boletoId), r.reclamo(boletoId, opciones), r.respaldoPremio(boletoId, opciones)]);
      return { ...datos, reclamo, respaldo };
    },
    [boletoId, premioId],
  );
  const [abierto, setAbierto] = useState<"pedir" | "recibi" | "declaracion" | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const volverA = premioId ? `/premio/${boletoId}/entrega` : `/premio/${boletoId}`;

  if (carga.estado !== "listo")
    return (
      <MarcoCuenta titulo="Tu premio" respaldo={volverA} centrada={carga.estado === "error"} testID="respaldo-premio">
        {carga.estado === "error" ? <NoCargo titulo="No pudimos cargar el respaldo" onReintentar={carga.reintentar} /> : <Esperando etiqueta="Cargando el respaldo" altos={[208, 88, 200]} />}
      </MarcoCuenta>
    );

  const { boleto, rifa, rifador, reclamo, respaldo: r } = carga.datos;
  const premio = rifa.premios?.find((p) => p.id === premioId);
  // En un combo se nombra el premio que falta, no el combo.
  const delCombo = reclamo.combo?.premios.find((p) => p.id === premioId);
  const corto = delCombo ? enCorto(delCombo) : premio || rifa.esCombo ? premioEnFrase({ nombre: r.premio }) : premioEnFrase(rifa);
  const femenino = corto.startsWith("la ");
  const lo = femenino ? "la" : "lo";
  const el = femenino ? "la" : "el";
  const momento = momentoCaso(r);
  const caso = r.caso;
  const ciudad = caso ? ciudadDeDireccion(caso.direccion) : undefined;

  const hacer = async (clave: string, accion: () => Promise<TipoRespaldo>, porDefecto: string) => {
    if (ocupado) return;
    setOcupado(clave);
    setFallo(null);
    try {
      const nuevo = await accion();
      carga.actualizar((d) => ({ ...d, respaldo: nuevo }));
      setAbierto(null);
    } catch (e) {
      setFallo(mensajeDe(e, porDefecto));
    } finally {
      setOcupado(null);
    }
  };
  const rutaDeclaracion = `/premios/${encodeURIComponent(boletoId)}/declaracion.pdf${premioId ? `?premio=${encodeURIComponent(premioId)}` : ""}`;
  const subirDeclaracion = (a: ArchivoElegido) => {
    setAbierto(null);
    const mal = errorArchivo(a, { formato: "Ese formato no sirve. Sube un PDF, JPG o PNG.", peso: "El archivo pesa más de 10 MB. Sube uno más liviano." });
    if (mal) return setFallo(mal);
    const nombre = a.fileName ?? `declaracion-${numeroBoleto(boleto.numero, rifa.cifras)}.${a.mimeType === "application/pdf" ? "pdf" : "jpg"}`;
    void hacer(
      "declaracion",
      async () => {
        await repo.subirDeclaracion(boletoId, { nombre, tamano: a.fileSize ?? 0, contenido: { uri: a.uri, nombre, ...(a.mimeType ? { tipo: a.mimeType } : {}) } }, opciones);
        return repo.respaldoPremio(boletoId, opciones);
      },
      "No pudimos subir el archivo. Intenta de nuevo.",
    );
  };
  const cerrar = () => {
    if (ocupado) return;
    setAbierto(null);
    setFallo(null);
  };

  if (momento === "cumplido" && caso)
    return (
      <PaginaCumplida
        icono="insignia"
        respaldo="/boletos"
        titulo="Clover cumplió"
        texto={`Recibiste ${corto.replace(/^(la|el) /, "tu ")} el ${fecha(caso.recibidoEn ?? caso.entregadoEn ?? caso.pedidoEn)}. ${r.respaldo ? `El respaldo ${r.respaldo} quedó cerrado y guardamos el acta.` : "Guardamos el acta."}`}
      >
        <Boton bloque grande onPress={() => void abrirDocumento(`/premios/${encodeURIComponent(boletoId)}/acta.pdf${premioId ? `?premio=${encodeURIComponent(premioId)}` : ""}`)}>
          Ver el acta de entrega
        </Boton>
        <Boton bloque grande variante="secundario" onPress={() => router.navigate("/boletos")}>
          Volver a mis boletos
        </Boton>
      </PaginaCumplida>
    );

  const elPremio = (
    <FilaDeRifa
      rifa={premio ? { nombre: premio.nombre, categoria: rifa.categoria, portada: premio.portada ?? premio.fotos?.[0] } : rifa}
      detalle={rifador.nombre}
      derecha={<Etiqueta tono="activa">{numeroBoleto(boleto.numero, rifa.cifras)}</Etiqueta>}
    />
  );
  // Si aceptó un premio equivalente, ese es el que va a recibir.
  const aceptado = caso?.equivalenteAceptado;
  const elAceptado = aceptado ? (
    <Tarjeta style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View style={[{ width: 72, height: 72, overflow: "hidden" }, esquina.chica]}>
        <FotoDePremio premio={{ nombre: aceptado.descripcion, categoria: rifa.categoria, ...(aceptado.foto && /^https?:/.test(aceptado.foto) ? { portada: aceptado.foto } : {}) }} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="pie" tono="2">
          Lo que aceptaste
        </Texto>
        <Texto nivel="cuerpoFuerte">{aceptado.descripcion}</Texto>
        <Texto nivel="pie" tono="2">{pesos(aceptado.valor, rifa.moneda)}</Texto>
      </View>
    </Tarjeta>
  ) : null;
  const enVista = (contenido: ReactNode, pie?: ReactNode, capas?: ReactNode) => (
    <MarcoCuenta titulo="Tu premio" respaldo={volverA} pie={pie ? <View style={{ gap: 10 }}>{pie}</View> : undefined} capas={capas} refrescar={{ actualizando: carga.actualizando, onRefresh: () => void carga.recargar() }} testID="respaldo-premio">
      {contenido}
      {fallo && !abierto ? <Fallo>{fallo}</Fallo> : null}
      {r.respaldo ? (
        <View style={{ alignSelf: "flex-start" }}>
          <Enlace onPress={() => router.push(`/respaldo/${r.respaldo}`)}>Qué es el respaldo</Enlace>
        </View>
      ) : null}
    </MarcoCuenta>
  );
  const pasos = caso ? (
    <Tarjeta>
      <Pasos pasos={pasosDelCaso(caso)} />
    </Tarjeta>
  ) : null;
  const escribir = (
    <Boton bloque grande icono="mensajes" onPress={() => escribirAClover(boletoId)}>
      {`Escribirle a ${caso?.atiende ?? "Clover"}`}
    </Boton>
  );

  if (momento === "pedir")
    return enVista(
      <>
        <BloqueCaso
          tono="ambar"
          chapa="30 días"
          icono="reloj"
          titulo="Tu premio no ha llegado"
          texto={r.venceRifador ? `El plazo para entregarte ${corto} venció el ${fecha(r.venceRifador)}. Desde hoy responde Clover.` : `Venció el plazo para entregarte ${corto}. Desde hoy responde Clover.`}
        />
        {elPremio}
        <Grupo>
          <FilaQue icono="verificado" titulo="No tienes que pelear con nadie" texto="Nosotros hablamos con el rifador" />
          <FilaQue icono="regalo" titulo="Recibes el mismo premio" texto="O uno equivalente, de igual o mayor valor" />
          <FilaQue icono="check" titulo="No pagas nada" linea={false} />
        </Grupo>
      </>,
      <Boton bloque grande onPress={() => setAbierto("pedir")}>
        Pedir que Clover responda
      </Boton>,
      <HojaPedir
        visible={abierto === "pedir"}
        direccionInicial={direccionDeEntrega(reclamo.entrega?.lugar)}
        ocupado={ocupado === "pedir"}
        fallo={fallo}
        onCerrar={cerrar}
        onEnviar={(p) => void hacer("pedir", () => repo.pedirRespaldo(boletoId, p, opciones), "No pudimos enviar tu pedido. Intenta de nuevo.")}
      />,
    );

  if (momento === "espera") {
    const q = porQueNoRespaldo(r, corto);
    return enVista(
      <>
        <BloqueCaso tono="menta" chapa="Respaldo de entrega" icono="poliza" titulo={q.titulo} texto={q.texto} />
        {elPremio}
      </>,
      <Boton bloque grande onPress={() => (q.destino === "reclamo" ? escribirAClover(boletoId) : router.push(q.destino === "identidad" ? `/verificacion/${boletoId}` : `/premio/${boletoId}/entrega`))}>
        {q.accion}
      </Boton>,
    );
  }

  if (momento === "propuesta" && caso?.propuesta) {
    const p = caso.propuesta;
    const responder = (acepta: boolean) => void hacer(acepta ? "si" : "no", () => repo.responderRespaldo(boletoId, acepta, opciones), "No pudimos guardar tu respuesta. Intenta de nuevo.");
    return enVista(
      <>
        <BloqueCaso tono="trebol" chapa="Tú decides" titulo={femenino ? "Encontramos una igual o mejor" : "Encontramos uno igual o mejor"} texto={p.porQue ?? "El original no se consigue. Te proponemos este, del mismo valor o más."} />
        <Tarjeta style={{ gap: espacio[4] }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={[{ width: 72, height: 72, overflow: "hidden" }, esquina.chica]}>
              <FotoDePremio premio={{ nombre: p.descripcion, categoria: rifa.categoria, ...(p.foto && /^https?:/.test(p.foto) ? { portada: p.foto } : {}) }} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Texto nivel="h3">{p.descripcion}</Texto>
              {p.detalle ? (
                <Texto nivel="pie" tono="2">
                  {p.detalle}
                </Texto>
              ) : null}
            </View>
          </View>
          <Datos
            pares={[
              { rotulo: "Valor", valor: pesos(p.valor, rifa.moneda) },
              { rotulo: femenino ? "La tuya valía" : "El tuyo valía", valor: pesos(r.valorPremio ?? premio?.valor ?? rifa.valorPremio, rifa.moneda) },
              ...(caso.cita ? [{ rotulo: "Llega el", valor: fecha(caso.cita.fecha) }] : []),
              ...(ciudad ? [{ rotulo: "Dónde", valor: ciudad }] : []),
            ]}
          />
        </Tarjeta>
        <Texto nivel="pie" tono="2">{`Si no te sirve, seguimos buscando ${el} original. No pierdes tu premio por decir que no.`}</Texto>
      </>,
      <>
        <Boton bloque grande cargando={ocupado === "si"} deshabilitado={!r.puedeResponder || ocupado !== null} onPress={() => responder(true)}>
          {femenino ? "Aceptar esta" : "Aceptar este"}
        </Boton>
        <Boton bloque grande variante="secundario" cargando={ocupado === "no"} deshabilitado={!r.puedeResponder || ocupado !== null} onPress={() => responder(false)}>
          {`Prefiero esperar ${el} original`}
        </Boton>
      </>,
    );
  }

  if ((momento === "acordado" || momento === "comprado" || momento === "recibido") && caso) {
    const c = {
      acordado: {
        chapa: "Entrega acordada",
        titulo: `Te llega el ${caso.cita ? diaYMes(caso.cita.fecha) : ""}`,
        texto: `${caso.cita?.franja ? franjaConArticulo(caso.cita.franja) : "Durante el día"}${ciudad ? ` en ${ciudad}` : ""}. Ten tu cédula a la mano.`,
      },
      comprado: { chapa: "Ya está comprado", titulo: "Falta la fecha de entrega", texto: `Conseguimos ${caso.equivalenteAceptado ? "el premio que aceptaste" : corto}. Te avisamos aquí y por correo qué día ${lo} recibes.` },
      recibido: { chapa: "Lo confirmaste", titulo: `Ya ${lo} tienes`, texto: "Clover guarda el acta y cierra el respaldo. Te avisamos cuando quede listo." },
    }[momento];
    return enVista(
      <>
        <BloqueCaso tono="pino" chapa={c.chapa} icono="check" titulo={c.titulo} texto={c.texto} />
        {pasos}
        {caso.faltaDeclaracion ? (
          <Tarjeta style={{ gap: espacio[3] }}>
            <View style={{ gap: espacio[1] }}>
              <Texto nivel="cuerpoFuerte">Falta tu declaración firmada para cerrar la entrega.</Texto>
              <Texto nivel="pie" tono="2">Fírmala y sube la foto o el PDF.</Texto>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[4] }}>
              <Boton compacto cargando={ocupado === "declaracion"} etiqueta="Subir la declaración firmada" onPress={() => setAbierto("declaracion")}>
                Subirla
              </Boton>
              <Enlace onPress={() => void abrirDocumento(rutaDeclaracion)}>Ver el formato</Enlace>
            </View>
          </Tarjeta>
        ) : null}
        {elAceptado}
        {elPremio}
      </>,
      r.puedeConfirmar && momento !== "recibido" ? (
        <Boton bloque grande variante="compra" onPress={() => setAbierto("recibi")}>
          {`Ya ${lo} recibí`}
        </Boton>
      ) : (
        escribir
      ),
      <>
        <HojaArchivo visible={abierto === "declaracion"} titulo="Sube la declaración" onCerrar={() => setAbierto(null)} onElegido={subirDeclaracion} />
        <Dialogo
          visible={abierto === "recibi"}
          titulo={`¿Ya tienes ${corto}?`}
          texto={`Confírmalo solo si ${lo} tienes en tus manos, ${femenino ? "completa" : "completo"} y en buen estado.`}
          confirmar={{
            texto: `Sí, ${lo} recibí`,
            compra: true,
            onPress: () => void hacer("recibi", () => repo.confirmarRespaldo(boletoId, opciones), "No pudimos guardar tu confirmación. Intenta de nuevo."),
          }}
          cancelar={{ texto: "Todavía no", onPress: cerrar }}
        >
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </Dialogo>
      </>,
    );
  }

  if (momento === "cancelado")
    return (
      <MarcoCuenta titulo="Tu premio" respaldo={volverA} centrada testID="respaldo-premio">
        <Centrado
          icono="documento"
          titulo="Cerramos este respaldo"
          texto="El rifador registró la entrega de tu premio. Si no lo tienes o algo no está bien, cuéntanos y lo revisamos."
          acciones={[
            { texto: "Abrir un reclamo", onPress: () => escribirAClover(boletoId) },
            { texto: "Ver la entrega", onPress: () => router.push(`/premio/${boletoId}/entrega`) },
          ]}
        />
      </MarcoCuenta>
    );

  return enVista(
    <>
      <BloqueCaso
        tono="menta"
        chapa="En curso"
        icono="verificado"
        titulo="Clover está respondiendo"
        texto={`${caso?.atiende ? `Te atiende ${caso.atiende}, del equipo de Clover. ` : ""}Te contamos cada paso aquí y por correo.`}
      />
      {pasos}
      {elAceptado}
      {elPremio}
    </>,
    escribir,
  );
}

/** «Confirma cómo estás»: qué pasó y dónde se entrega. */
function HojaPedir({
  visible,
  direccionInicial,
  ocupado,
  fallo,
  onCerrar,
  onEnviar,
}: {
  visible: boolean;
  direccionInicial: string;
  ocupado: boolean;
  fallo: string | null;
  onCerrar: () => void;
  onEnviar: (p: { motivo: MotivoRespaldo; direccion: string; detalle?: string }) => void;
}) {
  const [motivo, setMotivo] = useState<MotivoRespaldo>("no_entregado");
  const [direccion, setDireccion] = useState(direccionInicial);
  const [detalle, setDetalle] = useState("");
  const corta = direccion.trim().length < 8;
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Confirma cómo estás"
      bloqueada={ocupado}
      acciones={
        <Boton bloque grande cargando={ocupado} deshabilitado={corta} onPress={() => onEnviar({ motivo, direccion: direccion.trim(), ...(detalle.trim() ? { detalle: detalle.trim() } : {}) })}>
          Enviar
        </Boton>
      }
      testID="hoja-pedir"
    >
      <View accessibilityRole="radiogroup" accessibilityLabel="¿Te ha llegado algo?">
        <Texto nivel="h3" accessibilityRole="header">
          ¿Te ha llegado algo?
        </Texto>
        {MOTIVOS.map(([valor, texto], i) => (
          <FilaRadio key={valor} texto={texto} elegida={motivo === valor} linea={i < MOTIVOS.length - 1} onPress={() => setMotivo(valor)} />
        ))}
      </View>
      {motivo !== "no_entregado" ? <Campo etiqueta="Qué pasó (opcional)" placeholder="Máximo 500 caracteres" value={detalle} onChangeText={(v) => setDetalle(v.slice(0, 500))} maxLength={500} multilinea /> : null}
      <Campo etiqueta="Dirección de entrega" value={direccion} onChangeText={setDireccion} autoComplete="street-address" maxLength={200} error={direccion && corta ? "Escríbela completa, con la ciudad." : null} />
      {fallo ? <Fallo>{fallo}</Fallo> : null}
    </Hoja>
  );
}
