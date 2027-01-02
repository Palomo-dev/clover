/**
 * C14 · Entrega del premio. Lo acordado con el rifador (o su propuesta, para aceptarla o proponer
 * otra fecha), el acta, la declaración jurada (subida con expo-image-picker) y la confirmación
 * explícita de que se recibió el premio (diálogo + casilla; no se puede deshacer).
 */
import { type Reclamo, diaMes, diaYMes, fecha, identidadEnPersona, identidadVista, numeroBoleto, premioDeLaRifa, premioEnFrase, corto as enCorto } from "@clover/datos-compradores";
import { Bloque } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { volverAlBoleto } from "@/navegacion/volver";
import { useApp } from "@/estado/app";
import {
  Aviso,
  Boton,
  BotonIcono,
  Cabecera,
  Campo,
  Casilla,
  Datos,
  Desplazable,
  Dialogo,
  Dock,
  Enlace,
  Esqueleto,
  Estado,
  Fila,
  Grupo,
  Icono,
  Interruptor,
  LineaResponsable,
  Pantalla,
  Progreso,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
} from "@/locales";
import { espacio, esquina, margen } from "@/tema";
import { useAlVolver } from "../cuenta/gustos-comun";
import { FilaDeRifa, FotoRifa } from "../comun/rifa";
import { Fallo } from "../cuenta/piezas";
import { FilaPlazoVencido, escribirAClover, useChatRifador } from "../compra2026/caso-piezas";
import { CodigoEntrega } from "../compra2026/codigo-entrega";
import { EntregaCombo } from "../compra2026/entrega-combo";
import { EscrituraVivienda } from "../compra2026/escritura";
import { HojaProponerFecha, type PropuestaFecha } from "../compra2026/proponer-fecha";
import { mensajeDe } from "../compra2026/RespaldoPremio";
import { FichaNumero } from "./comun/componentes";
import { useAhora } from "./comun/estado";
import { HojaArchivo, errorArchivo, type ArchivoElegido } from "./comun/HojaArchivo";
import { conPunto, pesoArchivo } from "./comun/texto";

type Archivo = { nombre: string; peso?: number; subidaEn: Date };
type Subida = { fase: "nada" | "subiendo" | "error"; avance: number; nombre: string; error?: string };

/** «Tu dirección en Medellín: Calle 00…» → «Medellín». */
const ciudadDe = (lugar: string) => /\ben ([^:]+):/.exec(lugar)?.[1];

export default function C14Entrega() {
  const { boletoId, premio } = useLocalSearchParams<{ boletoId: string; premio?: string }>();
  const opciones = premio ? { premioId: premio } : undefined;
  const repo = useRepositorio();
  const { avisar } = useApp();
  const abrirDocumento = useDocumento();
  const ahora = useAhora(60000);
  const carga = useCarga(
    async (r) => {
      const [datos, reclamo, privacidad] = await Promise.all([r.boleto(boletoId), r.reclamo(boletoId, opciones), r.privacidad().catch(() => null)]);
      return { ...datos, reclamo, muestraPremios: Boolean(privacidad?.mostrarPremios) };
    },
    [boletoId, premio],
  );
  const escribirAlRifador = useChatRifador(carga.estado === "listo" ? carga.datos.rifa.rifadorId : undefined);
  const [direccion, setDireccion] = useState<string | null>(null);
  const [hoja, setHoja] = useState<"nada" | "fecha" | "subir">("nada");
  const [aceptando, setAceptando] = useState(false);
  const [subida, setSubida] = useState<Subida>({ fase: "nada", avance: 0, nombre: "" });
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [falloConfirmar, setFalloConfirmar] = useState<string | null>(null);
  const [falloAceptar, setFalloAceptar] = useState<string | null>(null);
  const [recibiBien, setRecibiBien] = useState(false);
  /* `null`: como está en Privacidad. */
  const [mostrar, setMostrar] = useState<boolean | null>(null);

  const volver = () => volverAlBoleto(premio ? `/premio/${boletoId}/entrega` : `/premio/${boletoId}`);
  /* Al volver de verificarse, el paso ya tiene que decirlo. */
  useAlVolver(() => void carga.refrescar());

  if (carga.estado !== "listo") {
    return (
      <Pantalla>
        <Cabecera titulo="Entrega del premio" onAtras={volver} />
        {carga.estado === "error" ? (
          <Estado error icono="alerta" titulo="No pudimos cargar la entrega" texto="Intenta de nuevo en un momento." accion={{ texto: "Intentar de nuevo", onPress: carga.reintentar }} />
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

  const { boleto, rifa, rifador, reclamo } = carga.datos;
  const mostrarPremio = mostrar ?? carga.datos.muestraPremios;
  const numero = numeroBoleto(boleto.numero, rifa.cifras);
  const e = reclamo.entrega;
  const acordada = Boolean(e?.acordada);
  const recibido = Boolean(e?.recibido);
  const lugarSolo = e?.lugar.includes(": ") ? e.lugar.slice(e.lugar.indexOf(": ") + 2) : (e?.lugar ?? "");
  const lugarCorto = e?.lugar.includes(": ") ? e.lugar.slice(0, e.lugar.indexOf(": ")) : (e?.lugar ?? "");
  if (reclamo.combo && !premio) return <EntregaCombo datos={{ ...carga.datos, reclamo: { ...reclamo, combo: reclamo.combo } }} cambiar={(r) => carga.actualizar((d) => ({ ...d, reclamo: r }))} />;
  if (reclamo.vivienda) return <EscrituraVivienda datos={{ ...carga.datos, reclamo: { ...reclamo, vivienda: reclamo.vivienda } }} />;

  const vista = identidadVista(reclamo);
  const enPersona = identidadEnPersona(reclamo);
  const hechos = [vista, reclamo.pasos.entrega === "hecho", recibido || Boolean(e?.declaracionSubida)].filter(Boolean).length;
  const diaEntrega = e ? Date.parse(`${e.fecha.slice(0, 10)}T00:00:00-05:00`) : Infinity;
  const declaracion = Boolean(e?.declaracionSubida);
  const puedeConfirmar = acordada && declaracion && ahora.getTime() >= diaEntrega;
  /* En un combo se nombra el premio de esta entrega, no el combo. */
  const delCombo = reclamo.combo?.premios.find((p) => p.id === (reclamo.premioId ?? premio));
  const deRifa = delCombo ? premioDeLaRifa(rifa, delCombo) : undefined;
  const nombrePremio = delCombo ? enCorto(delCombo) : premioEnFrase(rifa);
  const femenino = nombrePremio.startsWith("la ");
  const [lo, nuevo] = femenino ? ["la", "nueva"] : ["lo", "nuevo"];
  const atrasada = delCombo ? Boolean(delCombo.vencida) : Boolean(reclamo.venceEntrega && ahora.getTime() > Date.parse(reclamo.venceEntrega));
  const rutaRespaldo = `/premio/${boletoId}/respaldo${premio ? `?premio=${encodeURIComponent(premio)}` : ""}` as const;
  const actualizarReclamo = (r: Reclamo) => carga.actualizar((d) => ({ ...d, reclamo: r }));
  /* Un combo entrega premio por premio, con un acta y una declaración para cada uno. */
  const verDocumento = (cual: "acta" | "declaracion") =>
    void abrirDocumento(`/premios/${encodeURIComponent(boleto.id)}/${cual}.pdf${reclamo.premioId ? `?premio=${encodeURIComponent(reclamo.premioId)}` : ""}`);

  async function aceptar() {
    setAceptando(true);
    setFalloAceptar(null);
    try {
      actualizarReclamo(await repo.aceptarEntrega(boletoId, direccion ?? lugarSolo, opciones));
    } catch (err) {
      setFalloAceptar(mensajeDe(err, "No pudimos aceptar la propuesta. Intenta de nuevo."));
    } finally {
      setAceptando(false);
    }
  }

  /** Si falla, la hoja dice por qué y no se cierra. */
  async function enviarPropuesta(p: PropuestaFecha) {
    actualizarReclamo(await repo.proponerEntrega(boletoId, p.fecha, p.franja, p.comentario, { ...opciones, ...(p.direccion ? { direccion: p.direccion } : {}) }));
    if (p.direccion) setDireccion(p.direccion);
    setFalloAceptar(null);
    setHoja("nada");
  }

  async function subir(asset: ArchivoElegido) {
    const nombre = asset.fileName ?? `declaracion-${numero}.${asset.mimeType === "application/pdf" ? "pdf" : "jpg"}`;
    const error = errorArchivo(asset, { formato: "Ese formato no sirve. Sube un PDF, JPG o PNG.", peso: "El archivo pesa más de 10 MB. Sube uno más liviano." });
    if (error) {
      setSubida({ fase: "error", avance: 0, nombre, error });
      return;
    }
    setSubida({ fase: "subiendo", avance: 0, nombre });
    const t = setInterval(() => setSubida((s) => (s.fase === "subiendo" ? { ...s, avance: Math.min(90, s.avance + 15) } : s)), 200);
    try {
      const nuevo = await repo.subirDeclaracion(boletoId, { nombre, tamano: asset.fileSize ?? 0, contenido: { uri: asset.uri, nombre, ...(asset.mimeType ? { tipo: asset.mimeType } : {}) } }, opciones);
      clearInterval(t);
      setSubida({ fase: "nada", avance: 100, nombre });
      setArchivo({ nombre, peso: asset.fileSize, subidaEn: new Date() });
      actualizarReclamo(nuevo);
    } catch (err) {
      clearInterval(t);
      setSubida({ fase: "error", avance: 0, nombre, error: mensajeDe(err, "No pudimos subir el archivo. Intenta de nuevo.") });
    }
  }

  async function confirmarRecibido() {
    if (confirmando) return;
    setConfirmando(true);
    setFalloConfirmar(null);
    try {
      actualizarReclamo(await repo.confirmarRecibido(boletoId, opciones));
      setConfirmar(false);
    } catch (err) {
      setFalloConfirmar(mensajeDe(err, "No pudimos guardar tu confirmación. Intenta de nuevo."));
    } finally {
      setConfirmando(false);
    }
  }

  async function cambiarMostrar(v: boolean) {
    setMostrar(v);
    try {
      const p = await repo.privacidad();
      await repo.guardarPrivacidad({ ...p, mostrarPremios: v });
      avisar("Guardamos el cambio.");
    } catch {
      setMostrar(!v);
      avisar("No pudimos guardar el cambio. Intenta de nuevo.", "falla");
    }
  }

  const fotoPremio = delCombo ? { nombre: delCombo.nombre, categoria: rifa.categoria, portada: deRifa?.portada ?? deRifa?.fotos?.[0] } : rifa;
  const resumen = <FilaDeRifa rifa={fotoPremio} detalle={rifador.nombre} derecha={<FichaNumero numero={numero} tono="ganador" />} />;

  const pasos = (
    <Tarjeta style={{ gap: espacio[3] }}>
      <Progreso valor={(hechos / 3) * 100} fina izquierda={`${hechos} de 3 pasos`} etiqueta={`${hechos} de 3 pasos`} />
      {[
        { t: enPersona?.texto ?? "Identidad verificada", h: vista },
        { t: "Entrega acordada", h: reclamo.pasos.entrega === "hecho" },
        { t: "Declaración jurada", h: recibido || declaracion },
      ].map((p, i) => (
        <View key={p.t}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2] }} accessible accessibilityLabel={`${p.t}, ${p.h ? "hecho" : "por hacer"}`}>
            <Icono nombre={p.h ? "check-circulo" : "reloj"} tamano={20} />
            <Texto tono={p.h ? "1" : "2"}>{p.t}</Texto>
          </View>
          {i === 0 && enPersona?.enlace ? (
            <View style={{ alignItems: "flex-start", paddingLeft: 20 + espacio[2] }}>
              <Enlace onPress={() => router.push({ pathname: "/verificacion/[boletoId]", params: { boletoId, cambiar: "1" } })}>{enPersona.enlace}</Enlace>
            </View>
          ) : null}
        </View>
      ))}
    </Tarjeta>
  );

  const problema = (
    <Enlace onPress={() => router.push({ pathname: "/reclamo/nuevo", params: { tipo: "entrega", boletoId } })}>Tengo un problema con la entrega</Enlace>
  );
  const cabecera = (
    <Cabecera
      titulo="Entrega del premio"
      onAtras={volver}
      acciones={<BotonIcono variante="relleno" icono="mensajes" etiqueta={`Escribir a ${rifador.nombre}`} onPress={() => void escribirAlRifador()} />}
    />
  );

  /* ---------- Entrega cerrada ---------- */
  if (recibido) {
    return (
      <Pantalla sinZonaInferior>
        {cabecera}
        <Desplazable>
          <FotoRifa rifa={fotoPremio} proporcion="4:3" style={esquina.tarjeta} />
          <View accessibilityLiveRegion="polite">
            <TituloGrande detalle={e ? `${femenino ? "Entregada" : "Entregado"} el ${fecha(e.fecha)}${ciudadDe(e.lugar) ? ` en ${ciudadDe(e.lugar)}` : ""}.` : undefined}>{`Que ${lo} disfrutes`}</TituloGrande>
          </View>
          <Tarjeta>
            <Interruptor
              activo={mostrarPremio}
              onCambio={(v) => void cambiarMostrar(v)}
              etiqueta="Mostrar este premio en mi perfil"
              detalle="Se ve la rifa y el número, nunca el valor."
            />
          </Tarjeta>
          <Seccion titulo="Documentos">
            <Grupo>
              <Fila icono="documento" titulo="Acta de entrega" detalle={e?.acta ? `${e.acta} · Firmada` : "Firmada"} derecha={<BotonIcono variante="relleno" icono="descargar" etiqueta="Descargar el acta de entrega" onPress={() => verDocumento("acta")} />} />
              <Fila icono="documento" titulo="Declaración jurada" detalle="Firmada" derecha={<BotonIcono variante="relleno" icono="descargar" etiqueta="Descargar la declaración jurada" onPress={() => verDocumento("declaracion")} />} linea={false} />
            </Grupo>
          </Seccion>
        </Desplazable>
        <Dock>
          <Boton onPress={() => router.navigate("/boletos")}>Volver a mis boletos</Boton>
        </Dock>
      </Pantalla>
    );
  }

  const enviada = reclamo.pasos.entrega === "en_revision";
  /* Sin fecha y sin poder proponerla: la entrega está en pausa, falta la identidad o Clover ya compró el premio. */
  const enEspera = !e && reclamo.puedeProponer === false;
  const sinIdentidad = reclamo.pasos.identidad !== "hecho";
  const [titulo, detalle] = !e
    ? enEspera
      ? reclamo.pausada
        ? ["La entrega está en pausa", "Clover está revisando un caso. Te avisamos cuando puedan seguir."]
        : sinIdentidad
          ? ["Primero verifica tu identidad", "Después acuerdas el día de la entrega."]
          : ["Clover acuerda la entrega contigo", "Clover ya compró tu premio. Te avisamos el día y la hora."]
      : ["Coordina la entrega", conPunto(`Propón el día y la hora, y te avisamos cuando responda ${rifador.nombre}`)]
    : acordada
      ? [`Nos vemos el ${diaYMes(e.fecha)}`, undefined]
      : enviada
        ? ["Esperando respuesta", `Le enviamos tu propuesta a ${conPunto(rifador.nombre)} Te avisamos cuando responda.`]
        : ["¿Te sirve esta fecha?", undefined];

  return (
    <Pantalla sinZonaInferior>
      {cabecera}
      <Desplazable>
        <TituloGrande detalle={detalle}>{titulo}</TituloGrande>

        {e ? (
          <Bloque tono={acordada ? "trebol" : enviada ? "menta" : "pino"} style={{ gap: espacio[2] }}>
            <Texto nivel="pieFuerte">{rifador.nombre}</Texto>
            <View>
              <Texto nivel="h1" style={{ fontSize: 44, lineHeight: 48 }}>
                {diaMes(e.fecha)}
              </Texto>
              <Texto nivel="h3">{e.franja}</Texto>
            </View>
            <View style={{ flexDirection: "row", gap: espacio[3], marginTop: espacio[2] }}>
              <Icono nombre="ubicacion" tamano={20} />
              <Texto style={{ flex: 1 }}>{acordada ? e.lugar : lugarCorto}</Texto>
            </View>
          </Bloque>
        ) : null}

        {e && !enviada && (e.quienEntrega || e.envio) ? (
          <Datos
            columnas={1}
            pares={[
              ...(e.quienEntrega ? [{ rotulo: "Quién entrega", valor: e.quienEntrega }] : []),
              ...(e.envio ? [{ rotulo: "Envío e instalación", valor: e.envio }] : []),
            ]}
          />
        ) : null}
        {!e && !enEspera && reclamo.venceEntrega ? <Datos columnas={1} pares={[{ rotulo: `Plazo para entregárte${lo}`, valor: `Hasta el ${fecha(reclamo.venceEntrega)}` }]} /> : null}

        {e && !acordada && !enviada ? (
          <Campo etiqueta="Dirección de entrega" value={direccion ?? lugarSolo} onChangeText={setDireccion} ayuda={`Solo la ve ${rifador.nombre} para esta entrega.`} autoComplete="street-address" maxLength={200} />
        ) : null}
        {falloAceptar ? <Aviso tono="alerta">{falloAceptar}</Aviso> : null}

        {acordada && !delCombo ? <CodigoEntrega boletoId={boleto.id} codigo={reclamo.codigoEntrega} /> : null}

        {atrasada ? <FilaPlazoVencido boletoId={boleto.id} premioId={premio} clover={Boolean(rifa.garantias.respaldo)} /> : null}

        {resumen}
        {pasos}

        {e ? (
          <Seccion titulo="El día de la entrega">
            <Grupo>
              <Fila icono="cedula" titulo="Tu cédula original" />
              <Fila icono="boleto" titulo={`Tu boleto ${numero} en la app`} />
              <Fila icono="premio" titulo={`Revisa que sea ${nuevo}`} detalle="Con empaque, factura y garantía" />
              <Fila icono="documento" titulo="Firma el acta al final" detalle={`Solo después de revisar${lo}`} linea={false} />
            </Grupo>
          </Seccion>
        ) : null}

        <Seccion titulo="Documentos" detalle={acordada ? undefined : "Disponibles cuando acuerden la entrega."}>
          {acordada && e ? (
            <>
              <Grupo>
                <Fila
                  icono="documento"
                  titulo="Acta de entrega"
                  detalle={[e.acta, e.actaFirmada ? "Firmada" : "Pendiente de firma"].filter(Boolean).join(" · ")}
                  derecha={
                    /* El acta sale cuando el rifador registra la entrega. */
                    e.acta ? (
                      <Enlace onPress={() => verDocumento("acta")} etiqueta="Ver el acta de entrega">
                        Ver
                      </Enlace>
                    ) : undefined
                  }
                />
                <Fila
                  icono="documento"
                  titulo="Declaración jurada"
                  detalle={
                    subida.fase === "subiendo"
                      ? `Subiendo ${subida.nombre}… ${subida.avance} %`
                      : declaracion
                        ? `${archivo?.nombre ?? "Subida"}${archivo?.peso ? ` · ${pesoArchivo(archivo.peso)}` : ""}`
                        : "Fírmala y sube la foto o el PDF"
                  }
                  derecha={
                    <Boton compacto variante={declaracion ? "secundario" : "principal"} cargando={subida.fase === "subiendo"} onPress={() => setHoja("subir")} etiqueta={declaracion ? "Cambiar la declaración" : "Subir la declaración firmada"}>
                      {declaracion ? "Cambiar" : "Subir"}
                    </Boton>
                  }
                  linea={false}
                />
              </Grupo>
              <Texto nivel="pie" tono="2">{`Con la declaración dices bajo juramento que recibiste el premio y que el boleto ${numero} es tuyo. El acta la firman tú y ${rifador.nombre.replace(/\.$/, "")}.`}</Texto>
              <Enlace onPress={() => verDocumento("declaracion")}>Ver el formato de la declaración</Enlace>
              {subida.fase === "error" && subida.error ? <Aviso tono="alerta">{subida.error}</Aviso> : null}
            </>
          ) : null}
        </Seccion>

        {acordada ? <Texto nivel="pie" tono="2">Si algo cambia, acuérdalo por el chat de Clover: así queda registro.</Texto> : null}
        {problema}
        <LineaResponsable />
      </Desplazable>

      {acordada && e ? (
        <Dock nota={puedeConfirmar ? undefined : declaracion ? `Se activa el ${fecha(e.fecha)}, el día de la entrega.` : `Se activa el ${fecha(e.fecha)}, cuando subas la declaración jurada.`}>
          <Boton variante="compra" deshabilitado={!puedeConfirmar} onPress={() => setConfirmar(true)}>
            {`Ya ${lo} recibí`}
          </Boton>
        </Dock>
      ) : e && enviada ? (
        <Dock>
          {/* Con una propuesta enviada, el servidor espera la respuesta del rifador antes de recibir otra. */}
          {reclamo.puedeProponer === false ? (
            <Boton variante="secundario" icono="mensajes" onPress={() => void escribirAlRifador()}>
              Escribirle al rifador
            </Boton>
          ) : (
            <Boton variante="secundario" onPress={() => setHoja("fecha")}>
              Cambiar la propuesta
            </Boton>
          )}
        </Dock>
      ) : e ? (
        <Dock>
          <Boton variante="secundario" onPress={() => setHoja("fecha")}>
            Otra fecha
          </Boton>
          <Boton variante="compra" cargando={aceptando} deshabilitado={!(direccion ?? lugarSolo).trim()} onPress={() => void aceptar()}>
            Sí, me sirve
          </Boton>
        </Dock>
      ) : enEspera ? (
        <Dock>
          {reclamo.pausada ? (
            <Boton onPress={() => escribirAClover(boletoId)}>Hablar con Clover</Boton>
          ) : sinIdentidad ? (
            <Boton onPress={() => router.push(`/verificacion/${boletoId}`)}>Verificar mi identidad</Boton>
          ) : (
            <Boton onPress={() => router.push(rutaRespaldo)}>Ver cómo va</Boton>
          )}
        </Dock>
      ) : (
        <Dock>
          <Boton onPress={() => setHoja("fecha")}>Proponer una fecha</Boton>
        </Dock>
      )}

      {hoja === "fecha" ? (
        <HojaProponerFecha
          primera={!e}
          rifador={rifador.nombre}
          plazo={reclamo.venceEntrega ?? reclamo.plazo}
          franjas={reclamo.franjas}
          sinDia={e?.fecha.slice(0, 10)}
          ahora={ahora}
          onCerrar={() => setHoja("nada")}
          onEnviar={enviarPropuesta}
        />
      ) : null}

      <HojaArchivo visible={hoja === "subir"} titulo="Sube la declaración" onCerrar={() => setHoja("nada")} onElegido={(asset) => void subir(asset)} />

      <Dialogo
        visible={confirmar}
        titulo={`¿Ya tienes ${nombrePremio}?`}
        texto="Al confirmar, la entrega queda cerrada y no se puede deshacer."
        confirmar={{ texto: `Sí, ${lo} recibí`, compra: true, onPress: () => recibiBien && void confirmarRecibido() }}
        cancelar={{ texto: "Todavía no", onPress: () => !confirmando && setConfirmar(false) }}
      >
        <Casilla marcada={recibiBien} onCambio={setRecibiBien}>
          {`${femenino ? "La" : "Lo"} recibí ${nuevo}, en su empaque y en buen estado.`}
        </Casilla>
        {!recibiBien ? (
          <Texto nivel="pie" tono="2">
            Marca la casilla para confirmar.
          </Texto>
        ) : null}
        {falloConfirmar ? <Fallo>{falloConfirmar}</Fallo> : null}
      </Dialogo>
    </Pantalla>
  );
}
