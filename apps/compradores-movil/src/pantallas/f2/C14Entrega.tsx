/**
 * C14 · Entrega del premio. Lo acordado con el rifador (o su propuesta, para aceptarla o proponer
 * otra fecha), el acta, la declaración jurada (subida con expo-image-picker) y la confirmación
 * explícita de que se recibió el premio (diálogo + casilla; no se puede deshacer).
 */
import { type Reclamo, fecha, fechaHora, numeroBoleto, partesColombia } from "@clover/datos-compradores";
import type * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  Cabecera,
  Campo,
  Casilla,
  Chip,
  Desplazable,
  Dialogo,
  Esqueleto,
  Estado,
  Hoja,
  Icono,
  Interruptor,
  Pantalla,
  PieFijo,
  Progreso,
  Seccion,
  Texto,
  Verificado,
  useTema,
} from "@/locales";
import { esquina, espacio, margen } from "@/tema";
import { BoletoCompacto, ListaDatos, Subiendo, ZonaCarga } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { HojaArchivo, errorArchivo } from "./comun/HojaArchivo";
import { pesoArchivo } from "./comun/texto";

export const FRANJAS = ["Entre 09:00 y 12:00", "Entre 12:00 y 15:00", "Entre 15:00 y 18:00"] as const;

/** Fechas válidas para proponer: desde mañana hasta el plazo (formato AAAA-MM-DD, hora de Colombia). */
export function fechasValidas(ahora: Date, plazo: string): string[] {
  const p = partesColombia(ahora);
  const fin = partesColombia(plazo);
  const limite = Date.UTC(fin.anio, fin.mes - 1, fin.dia);
  const lista: string[] = [];
  for (let i = 1; i <= 60; i++) {
    const d = Date.UTC(p.anio, p.mes - 1, p.dia + i);
    if (d > limite) break;
    lista.push(new Date(d).toISOString().slice(0, 10));
  }
  return lista;
}

type Archivo = { nombre: string; peso?: number; subidaEn: Date };
type Subida = { fase: "nada" | "subiendo" | "error"; avance: number; nombre: string; error?: string };

export default function C14Entrega() {
  const { boletoId } = useLocalSearchParams<{ boletoId: string }>();
  const repo = useRepositorio();
  const { avisar } = useApp();
  const ahora = useAhora(60000);
  const carga = useCarga(
    async (r) => {
      const [datos, reclamo, comprador] = await Promise.all([r.boleto(boletoId), r.reclamo(boletoId), r.sesion().catch(() => null)]);
      return { ...datos, reclamo, comprador };
    },
    [boletoId],
  );
  const tema = useTema();
  const [direccion, setDireccion] = useState<string | null>(null);
  const [hoja, setHoja] = useState<"nada" | "fecha" | "subir">("nada");
  const [fechaElegida, setFechaElegida] = useState<string | null>(null);
  const [franja, setFranja] = useState<string>(FRANJAS[0]);
  const [comentario, setComentario] = useState("");
  const [enviandoPropuesta, setEnviandoPropuesta] = useState(false);
  const [aceptando, setAceptando] = useState(false);
  const [subida, setSubida] = useState<Subida>({ fase: "nada", avance: 0, nombre: "" });
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [recibiBien, setRecibiBien] = useState(false);
  const [confirmadoEn, setConfirmadoEn] = useState<Date | null>(null);
  const [mostrarPremio, setMostrarPremio] = useState(false);

  const volver = () => (router.canGoBack() ? router.back() : router.replace(`/premio/${boletoId}`));

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Entrega del premio" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado icono="error-circulo" titulo="No pudimos cargar la entrega" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
        ) : (
          <View style={{ padding: margen, gap: espacio[4] }} accessible accessibilityLabel="Cargando la entrega">
            <Esqueleto alto={56} />
            <Esqueleto alto={200} />
            <Esqueleto alto={96} />
            <Esqueleto alto={96} />
          </View>
        )}
      </Pantalla>
    );
  }

  const { boleto, rifa, rifador, reclamo, comprador } = carga.datos;
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const e = reclamo.entrega;
  const acordada = Boolean(e?.acordada);
  const recibido = Boolean(e?.recibido);
  const lugarSolo = e?.lugar.includes(": ") ? e.lugar.slice(e.lugar.indexOf(": ") + 2) : (e?.lugar ?? "");
  const lugarCorto = e?.lugar.includes(": ") ? e.lugar.slice(0, e.lugar.indexOf(": ")) : (e?.lugar ?? "");
  const hechos = [reclamo.pasos.identidad === "hecho", reclamo.pasos.entrega === "hecho", recibido].filter(Boolean).length;
  const diaEntrega = e ? Date.parse(`${e.fecha.slice(0, 10)}T00:00:00-05:00`) : Infinity;
  const declaracion = Boolean(e?.declaracionSubida);
  const puedeConfirmar = acordada && declaracion && ahora.getTime() >= diaEntrega;
  const actualizarReclamo = (r: Reclamo) => carga.actualizar((d) => ({ ...d, reclamo: r }));
  const sinVisor = () => avisar("El visor de documentos todavía no está disponible.");

  async function aceptar() {
    setAceptando(true);
    try {
      actualizarReclamo(await repo.aceptarEntrega(boletoId, direccion ?? lugarSolo));
    } catch {
      avisar("No pudimos aceptar la propuesta. Intenta de nuevo.");
    } finally {
      setAceptando(false);
    }
  }

  async function enviarPropuesta() {
    if (!fechaElegida) return;
    setEnviandoPropuesta(true);
    try {
      const hora = franja.slice(6, 11);
      actualizarReclamo(await repo.proponerEntrega(boletoId, `${fechaElegida}T${hora}:00-05:00`, franja, comentario.trim() || undefined));
      setHoja("nada");
      avisar(`Enviamos tu propuesta. Te avisamos cuando ${rifador.nombre} responda.`);
    } catch {
      avisar("No pudimos enviar tu propuesta. Intenta de nuevo.");
    } finally {
      setEnviandoPropuesta(false);
    }
  }

  async function subir(asset: ImagePicker.ImagePickerAsset) {
    const nombre = asset.fileName ?? `declaracion-${numero}.${asset.mimeType === "application/pdf" ? "pdf" : "jpg"}`;
    const error = errorArchivo(asset, { formato: "Ese formato no sirve. Sube un PDF, JPG o PNG.", peso: "El archivo pesa más de 10 MB. Sube uno más liviano." });
    if (error) {
      setSubida({ fase: "error", avance: 0, nombre, error });
      return;
    }
    setSubida({ fase: "subiendo", avance: 0, nombre });
    const t = setInterval(() => setSubida((s) => (s.fase === "subiendo" ? { ...s, avance: Math.min(90, s.avance + 15) } : s)), 200);
    try {
      const nuevo = await repo.subirDeclaracion(boletoId, asset.uri);
      clearInterval(t);
      setSubida({ fase: "nada", avance: 100, nombre });
      setArchivo({ nombre, peso: asset.fileSize, subidaEn: new Date() });
      actualizarReclamo(nuevo);
    } catch {
      clearInterval(t);
      setSubida({ fase: "error", avance: 0, nombre, error: "No pudimos subir el archivo. Intenta de nuevo." });
    }
  }

  async function confirmarRecibido() {
    try {
      actualizarReclamo(await repo.confirmarRecibido(boletoId));
      setConfirmar(false);
      setConfirmadoEn(new Date());
    } catch (err) {
      setConfirmar(false);
      avisar(err instanceof Error ? err.message : "No pudimos confirmar la entrega. Intenta de nuevo.");
    }
  }

  async function cambiarMostrar(v: boolean) {
    setMostrarPremio(v);
    try {
      const p = await repo.privacidad();
      await repo.guardarPrivacidad({ ...p, mostrarPremios: v });
      avisar("Guardamos el cambio.");
    } catch {
      setMostrarPremio(!v);
    }
  }

  async function escribirAlRifador() {
    try {
      const lista = await repo.conversaciones();
      const c = lista.find((x) => x.tipo === "rifador" && x.contraparteId === rifa.rifadorId);
      router.push(c ? `/chat/${c.id}` : `/rifador/${rifa.rifadorId}`);
    } catch {
      router.push(`/rifador/${rifa.rifadorId}`);
    }
  }

  const resumen = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
      <BoletoCompacto numero={numero} tono="ganador" />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{rifa.nombre}</Texto>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: espacio[2] }}>
          <Texto nivel="pie" tono="2">
            {rifador.nombre}
          </Texto>
          {rifador.verificado ? <Verificado /> : null}
        </View>
      </View>
    </View>
  );

  const pasos = (
    <View style={{ gap: espacio[2] }}>
      <Progreso valor={(hechos / 3) * 100} fina etiqueta={`${hechos} de 3 pasos`} />
      <Texto nivel="datoPie" tono="2">{`${hechos} de 3 pasos`}</Texto>
      {[
        { t: "Identidad verificada", h: reclamo.pasos.identidad === "hecho" },
        { t: "Entrega acordada", h: reclamo.pasos.entrega === "hecho" },
        { t: "Declaración jurada", h: recibido },
      ].map((p) => (
        <View key={p.t} style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }} accessible accessibilityLabel={`${p.t}, ${p.h ? "hecho" : "por hacer"}`}>
          <Icono nombre={p.h ? "check-circulo" : "reloj"} tamano={20} color={p.h ? tema.textoVerde : tema.texto2} />
          <Texto tono={p.h ? "1" : "2"}>{p.t}</Texto>
        </View>
      ))}
    </View>
  );

  /* ---------- Entrega cerrada ---------- */
  if (recibido) {
    return (
      <Pantalla sinZonaInferior>
        <Cabecera titulo="Entrega del premio" onAtras={volver} />
        <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
          <Aviso tono="exito">{`Entrega confirmada · ${fechaHora(confirmadoEn ?? e?.fecha ?? new Date(0))}`}</Aviso>
          <Texto>{`Gracias${comprador ? `, ${comprador.nombre}` : ""}. Guardamos el acta y tu declaración en tu cuenta.`}</Texto>
          {resumen}
          {pasos}
          <Interruptor
            activo={mostrarPremio}
            onCambio={(v) => void cambiarMostrar(v)}
            etiqueta="Mostrar este premio en mi perfil"
            detalle="Si lo activas, se ve en tu perfil público. Puedes cambiarlo en Privacidad."
          />
          <Seccion titulo="Documentos">
            <ListaDatos filas={[{ rotulo: "Acta", valor: e?.acta ?? "", mono: true }, { rotulo: "Estado", valor: "Firmada" }]} />
            <View style={{ alignItems: "flex-start", marginLeft: -espacio[3] }}>
              <Boton variante="texto" onPress={sinVisor}>
                Ver el acta (PDF)
              </Boton>
              <Boton variante="texto" onPress={sinVisor}>
                Ver la declaración
              </Boton>
            </View>
          </Seccion>
        </Desplazable>
        <PieFijo enPestanas style={{ paddingBottom: espacio[3] }}>
          <Boton bloque onPress={() => router.navigate("/boletos")}>
            Volver a mis boletos
          </Boton>
        </PieFijo>
      </Pantalla>
    );
  }

  return (
    <Pantalla sinZonaInferior>
      <Cabecera titulo="Entrega del premio" onAtras={volver} />
      <Desplazable contentContainerStyle={{ paddingTop: espacio[2] }}>
        {resumen}
        {pasos}

        {!e ? (
          <Aviso>{`Todavía no hay una propuesta de entrega. Te avisamos cuando ${rifador.nombre} la envíe.`}</Aviso>
        ) : acordada ? (
          <Seccion titulo="Lo que acordaron">
            <Tarjeta>
              <ListaDatos
                filas={[
                  { rotulo: "Fecha", valor: fecha(e.fecha), mono: true },
                  { rotulo: "Hora", valor: e.franja },
                  { rotulo: "Lugar", valor: e.lugar },
                  { rotulo: "Quién entrega", valor: e.quienEntrega },
                  { rotulo: "Envío e instalación", valor: e.envio },
                ]}
              />
              <Boton bloque variante="secundario" onPress={() => void escribirAlRifador()}>
                Escribir al rifador
              </Boton>
              <Texto nivel="pie" tono="2">
                Si algo cambia, acuérdalo por el chat de Clover: así queda registro.
              </Texto>
            </Tarjeta>
          </Seccion>
        ) : (
          <Seccion titulo={`Propuesta de ${rifador.nombre}`}>
            <Tarjeta>
              <ListaDatos
                filas={[
                  { rotulo: "Fecha", valor: fecha(e.fecha), mono: true },
                  { rotulo: "Hora", valor: e.franja },
                  { rotulo: "Lugar", valor: lugarCorto },
                ]}
              />
              {reclamo.pasos.entrega === "en_revision" ? (
                <Aviso>{`Enviamos tu propuesta. Te avisamos cuando ${rifador.nombre} responda.`}</Aviso>
              ) : (
                <>
                  <Campo
                    etiqueta="Dirección de entrega"
                    value={direccion ?? lugarSolo}
                    onChangeText={setDireccion}
                    ayuda={`Solo la ve ${rifador.nombre} para esta entrega.`}
                  />
                  <Boton bloque cargando={aceptando} onPress={() => void aceptar()}>
                    Aceptar la propuesta
                  </Boton>
                </>
              )}
              <Boton bloque variante="secundario" onPress={() => setHoja("fecha")}>
                Proponer otra fecha
              </Boton>
            </Tarjeta>
          </Seccion>
        )}

        {acordada ? (
          <Seccion titulo="El día de la entrega">
            {[
              { i: "cedula" as const, t: "Ten a mano tu cédula original." },
              { i: "boleto" as const, t: `Muestra tu boleto ${numero} en la app.` },
              { i: "premio" as const, t: `Revisa que el premio sea nuevo y esté en su empaque, con su factura y la garantía del fabricante.` },
              { i: "documento" as const, t: "Firma el acta solo después de revisarla." },
            ].map((x) => (
              <View key={x.t} style={{ flexDirection: "row", gap: espacio[3] }}>
                <Icono nombre={x.i} tamano={20} />
                <Texto style={{ flex: 1 }}>{x.t}</Texto>
              </View>
            ))}
          </Seccion>
        ) : null}

        <Seccion titulo="Acta de entrega">
          {acordada && e ? (
            <>
              <ListaDatos
                filas={[
                  { rotulo: "Acta", valor: e.acta, mono: true },
                  { rotulo: "Estado", valor: e.actaFirmada ? "Firmada" : "Pendiente de firma" },
                ]}
              />
              <Texto>{`La firman tú y ${rifador.nombre} el día de la entrega. Te queda una copia aquí.`}</Texto>
              <Boton variante="texto" onPress={sinVisor} style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}>
                Ver el acta (PDF)
              </Boton>
            </>
          ) : (
            <Texto tono="2">Disponible cuando acuerden la entrega</Texto>
          )}
        </Seccion>

        <Seccion titulo="Declaración jurada">
          {acordada ? (
            <>
              <Texto>
                Declaras bajo juramento que recibiste el premio y que eres la titular del boleto <Texto nivel="dato">{numero}</Texto>.
              </Texto>
              <Boton variante="texto" onPress={sinVisor} style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}>
                Ver el formato (PDF)
              </Boton>
              {subida.fase === "subiendo" ? (
                <Subiendo nombre={subida.nombre} avance={subida.avance} />
              ) : declaracion ? (
                <FilaArchivo archivo={archivo} numero={numero} onCambiar={() => setHoja("subir")} />
              ) : (
                <ZonaCarga titulo="Subir la declaración firmada" ayuda="PDF, JPG o PNG · máximo 10 MB" onPress={() => setHoja("subir")} />
              )}
              {subida.fase === "error" && subida.error ? <Aviso tono="alerta">{subida.error}</Aviso> : null}
            </>
          ) : (
            <Texto tono="2">Disponible cuando acuerden la entrega</Texto>
          )}
        </Seccion>

        <Boton
          variante="texto"
          onPress={() => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } })}
          style={{ alignSelf: "flex-start", marginLeft: -espacio[3] }}
        >
          Tengo un problema con la entrega
        </Boton>
      </Desplazable>

      {acordada ? (
        <PieFijo enPestanas style={{ paddingBottom: espacio[3] }}>
          <Boton bloque deshabilitado={!puedeConfirmar} onPress={() => setConfirmar(true)}>
            Confirmar que lo recibí
          </Boton>
          {!puedeConfirmar && e ? (
            <Texto nivel="pie" tono="2" alineacion="center">
              {`Se activa el ${fecha(e.fecha)}, cuando subas la declaración jurada.`}
            </Texto>
          ) : null}
        </PieFijo>
      ) : null}

      <Hoja visible={hoja === "fecha"} onCerrar={() => setHoja("nada")} titulo="Propón otra fecha">
        <SelectorFecha fechas={fechasValidas(ahora, reclamo.plazo)} valor={fechaElegida} onCambio={setFechaElegida} />
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pieFuerte">Franja</Texto>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espacio[2] }}>
            {FRANJAS.map((f) => (
              <Chip key={f} activo={franja === f} onPress={() => setFranja(f)}>
                {f}
              </Chip>
            ))}
          </View>
        </View>
        <Campo
          etiqueta="Comentario para el rifador (opcional)"
          placeholder="Máximo 200 caracteres"
          value={comentario}
          onChangeText={(t) => setComentario(t.slice(0, 200))}
          maxLength={200}
          multilinea
        />
        <Boton bloque deshabilitado={!fechaElegida} cargando={enviandoPropuesta} onPress={() => void enviarPropuesta()}>
          Enviar propuesta
        </Boton>
      </Hoja>

      <HojaArchivo visible={hoja === "subir"} titulo="Sube tu declaración" onCerrar={() => setHoja("nada")} onElegido={(asset) => void subir(asset)} />

      <Dialogo
        visible={confirmar}
        titulo="¿Recibiste tu premio?"
        texto={`Confirma solo si ya tienes el premio ${rifa.nombre} contigo. Al confirmar, la entrega queda cerrada y no se puede deshacer.`}
        confirmar={{ texto: "Sí, lo recibí", onPress: () => recibiBien && void confirmarRecibido() }}
        cancelar={{ texto: "Todavía no", onPress: () => setConfirmar(false) }}
      >
        <Casilla marcada={recibiBien} onCambio={setRecibiBien}>
          Recibí el premio nuevo, en su empaque y en buen estado.
        </Casilla>
        {!recibiBien ? (
          <Texto nivel="pie" tono="2">
            Marca la casilla para confirmar.
          </Texto>
        ) : null}
      </Dialogo>
    </Pantalla>
  );
}

function Tarjeta({ children }: { children: ReactNode }) {
  const tema = useTema();
  return <View style={{ borderWidth: 1, borderColor: tema.linea, padding: espacio[4], gap: espacio[3], ...esquina.m }}>{children}</View>;
}

function FilaArchivo({ archivo, numero, onCambiar }: { archivo: Archivo | null; numero: string; onCambiar: () => void }) {
  const tema = useTema();
  const detalle = archivo ? `${archivo.peso ? `${pesoArchivo(archivo.peso)} · ` : ""}subida el ${fecha(archivo.subidaEn)}` : "Subida";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3], padding: espacio[3], borderWidth: 1, borderColor: tema.linea, ...esquina.m }} accessibilityLiveRegion="polite">
      <Icono nombre="documento" tamano={24} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto numberOfLines={1}>{archivo?.nombre ?? `declaracion-${numero}.pdf`}</Texto>
        <Texto nivel="datoPie" tono="2">
          {detalle}
        </Texto>
      </View>
      <Boton variante="texto" onPress={onCambiar}>
        Cambiar archivo
      </Boton>
    </View>
  );
}

/** Selector de fecha y franja (nuevo): solo las fechas válidas, dibujado por Clover. */
function SelectorFecha({ fechas, valor, onCambio }: { fechas: string[]; valor: string | null; onCambio: (f: string) => void }) {
  const tema = useTema();
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="pieFuerte">Fecha</Texto>
      <ScrollView horizontal style={{ flexGrow: 0, flexShrink: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: espacio[2] }}>
        {fechas.map((f) => {
          const activa = f === valor;
          const legible = `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;
          return (
            <Pressable
              key={f}
              onPress={() => onCambio(f)}
              accessibilityRole="button"
              accessibilityLabel={legible}
              accessibilityState={{ selected: activa }}
              style={{
                width: 64,
                height: 56,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 1,
                borderColor: activa ? tema.accion : tema.linea,
                backgroundColor: activa ? tema.accion : tema.fondo,
                ...esquina.s,
              }}
            >
              <Texto nivel="dato" style={{ color: activa ? tema.sobreAccion : tema.texto }}>
                {`${f.slice(8, 10)}/${f.slice(5, 7)}`}
              </Texto>
              <Texto nivel="datoPie" style={{ color: activa ? tema.sobreAccion : tema.texto2 }}>
                {f.slice(0, 4)}
              </Texto>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

