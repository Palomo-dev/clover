/**
 * El acta de entrega en cuatro pasos: permisos, fotos, firmas y declaraciones. Nada bloquea el paso siguiente; al
 * registrar se dice qué falta y a dónde ir. Cada foto sube apenas se toma y lo llenado queda guardado en el celular.
 */
import type * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Platform, View } from "react-native";
import { textoArchivosPermitidos, validarArchivo, type PropositoArchivo } from "@clover/datos-rifadores";
import { useRepositorio } from "@/datos/repositorio";
import { codigoServidor, mensajeServidor } from "@/datos/errores";
import { subirAlServidor } from "@/datos/subir";
import { BarraPasos, Boton, Campo, Casilla, Dialogo, Enlace, Fila, Hoja, Icono, Pantalla, PermisoPrevio, Seccion, Tarjeta, Texto, TituloGrande, type NombreIcono } from "@/locales";
import { usePermiso } from "@/permisos";
import { claro, espacio } from "@/tema";
import { FilaFoto, SinCamara, TarjetaFirma } from "./acta";
import { elegirDocumento } from "./archivos";
import { horaAhora, type BorradorActa, type ClaveFirma, type ClaveFoto, type FotoActa } from "./borradorActa";
import { PantallaFirma } from "./firma";
import { TEXTO_FALTA, faltantesActa, resumenFaltantes, type FaltaActa } from "./logica";
import { FilasDato, useAtras, useAviso } from "./partes";
import { abrirCamara, abrirGaleria } from "@/datos/selector";

const PASOS_ACTA = ["Permisos", "Fotos", "Firmas", "Declaraciones"];

/** Lo que dice el acta: sale de la rifa, el resultado y la cita. */
export interface TextosActa {
  /** Primer nombre de quien ganó. */
  corto: string;
  ganador: string;
  documento?: string;
  entrega: string;
  empresa: string;
  nit: string;
  /** «la moto», «el premio». */
  premioCorto: string;
  premio: string;
  vehiculo: boolean;
  serial?: string;
  rifaId: string;
  nivel: string;
  fecha: string;
  ciudad: string;
  /** «hasta el 29/01/2027». */
  plazo: string;
}

/** Lo que solo pide el servidor: el código de quien ganó, su cédula original y los documentos en PDF. */
export interface ActaServidor {
  pideCodigo: boolean;
  /** La tarjeta de propiedad o la factura no siempre hace falta. */
  exigePapel: boolean;
  /** Quien ganó ya subió su declaración desde su cuenta. */
  declaracionLista: boolean;
}

export const papelTexto = (t: Pick<TextosActa, "vehiculo">) => (t.vehiculo ? "Tarjeta de propiedad" : "Factura o documento del premio");

export function textoDeclaracion(t: TextosActa): string {
  const quien = [t.entrega, t.entrega === t.empresa ? "" : `en nombre de ${t.empresa}`, t.nit].filter(Boolean).join(", ");
  return `Yo, ${quien}, declaro que el ${t.fecha} entregué a ${t.ganador}${t.documento ? `, ${t.documento}` : ""}, el premio ${t.premio} de la rifa ${t.rifaId}, nuevo y a su nombre, y que los datos de esta acta son ciertos.`;
}

export function loQueFaltaEnActa(b: BorradorActa, servidor?: Pick<ActaServidor, "pideCodigo" | "exigePapel">): FaltaActa[] {
  const lista = (f?: FotoActa) => Boolean(f && f.estado !== "error");
  return faltantesActa({
    fotoPremio: lista(b.fotos.premio),
    tarjeta: lista(b.fotos.tarjeta) || (servidor ? !servidor.exigePapel && !b.fotos.tarjeta : false),
    firmaEntrega: Boolean(b.firmas.entrega),
    firmaRecibe: Boolean(b.firmas.recibe),
    codigo: !servidor?.pideCodigo || Boolean(b.codigo.trim()),
    declaracion: b.declaro,
  });
}

const LUGAR: Record<FaltaActa, { paso: number; icono: NombreIcono }> = {
  fotoPremio: { paso: 1, icono: "camara" },
  tarjeta: { paso: 1, icono: "camara" },
  firmaEntrega: { paso: 2, icono: "firma" },
  firmaRecibe: { paso: 2, icono: "firma" },
  codigo: { paso: 3, icono: "candado" },
  declaracion: { paso: 3, icono: "documento" },
};

const nombreFoto = (a: ImagePicker.ImagePickerAsset, k: string) => a.fileName ?? `${k}.${a.mimeType?.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg"}`;

export function ActaPasos({
  t,
  b,
  cambiar,
  servidor,
  pasoInicial = 0,
  intentoInicial = false,
  firmandoInicial = null,
  onSalir,
  onRegistrar,
}: {
  t: TextosActa;
  b: BorradorActa;
  cambiar: (c: Partial<BorradorActa> | ((x: BorradorActa) => Partial<BorradorActa>)) => void;
  servidor?: ActaServidor;
  pasoInicial?: number;
  /** Ya se intentó registrar: se señala lo que falta. */
  intentoInicial?: boolean;
  firmandoInicial?: ClaveFirma | null;
  onSalir: () => void;
  /** Lanza si no se pudo registrar. */
  onRegistrar: () => Promise<void>;
}) {
  const repo = useRepositorio();
  const [paso, setPaso] = useState(pasoInicial);
  const [intento, setIntento] = useState(intentoInicial);
  const [firmando, setFirmando] = useState<ClaveFirma | null>(firmandoInicial);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);
  const [previa, setPrevia] = useState<ClaveFoto | null>(null);
  const [errorPdf, setErrorPdf] = useState<{ tarjeta?: string; declaracion?: string }>({});
  const camara = usePermiso("camara");
  const { aviso, avisar } = useAviso();
  const pasoAtras = () => (firmando ? setFirmando(null) : paso > 0 ? setPaso(paso - 1) : onSalir());
  useAtras(true, pasoAtras);

  /** Sube el archivo y deja en el acta cómo va. */
  const subir = async (a: { uri: string; nombre: string; tipo?: string | null }, proposito: PropositoArchivo, documento: boolean, poner: (f: FotoActa) => void) => {
    const base: FotoActa = { nombre: a.nombre, uri: a.uri, hora: horaAhora(), estado: "subiendo", ...(documento ? { documento } : {}) };
    poner(base);
    try {
      poner({ ...base, estado: "lista", referencia: await subirAlServidor(repo, proposito, a) });
    } catch (e) {
      poner({ ...base, estado: "error", mensaje: mensajeServidor(e) ?? "No subió. Revisa tu conexión y repítela." });
    }
  };
  const ponerFoto = (k: ClaveFoto) => (f: FotoActa) => cambiar((x) => ({ fotos: { ...x.fotos, [k]: f } }));

  const tomar = async (k: ClaveFoto) => {
    const opciones: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7 };
    const r = Platform.OS === "web" ? await abrirGaleria(opciones) : await abrirCamara(opciones);
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    const nombre = nombreFoto(a, k);
    const mal = validarArchivo("foto_entrega", { nombre, tipo: a.mimeType, tamano: a.fileSize ?? 1 });
    if (mal) return ponerFoto(k)({ nombre, uri: a.uri, hora: horaAhora(), estado: "error", mensaje: mal.mensaje });
    await subir({ uri: a.uri, nombre, tipo: a.mimeType }, "foto_entrega", false, ponerFoto(k));
  };
  const elegirPdf = async (k: "tarjeta" | "declaracion") => {
    const r = await elegirDocumento(k === "tarjeta" ? "acta_entrega" : "declaracion_jurada");
    if (!r) return;
    setErrorPdf((e) => ({ ...e, [k]: "error" in r ? r.error : undefined }));
    if ("error" in r) return;
    await subir(r, k === "tarjeta" ? "acta_entrega" : "declaracion_jurada", true, k === "tarjeta" ? ponerFoto("tarjeta") : (f) => cambiar({ declaracionGanador: f }));
  };
  const agregar = (k: ClaveFoto) => {
    // El servidor recibe la tarjeta de propiedad o la factura solo en PDF.
    if (k === "tarjeta" && servidor) return void elegirPdf("tarjeta");
    if (camara.estado === "concedido") void tomar(k);
    else if (camara.estado === "sin-pedir") setPrevia(k);
    else void camara.pedir().then((r) => (r === "concedido" ? tomar(k) : undefined));
  };

  const faltan = intento ? loQueFaltaEnActa(b, servidor) : [];
  const falta = (k: FaltaActa) => (faltan.includes(k) ? TEXTO_FALTA[k] : undefined);
  const lejos = faltan.find((k) => LUGAR[k].paso < 3);
  const deQuien: Record<FaltaActa, string> = {
    fotoPremio: "La foto del premio",
    tarjeta: t.vehiculo ? (servidor ? "La tarjeta de propiedad" : "La foto de la tarjeta de propiedad") : "El documento del premio",
    firmaEntrega: `La firma de ${t.entrega.split(" ")[0] ?? t.entrega}`,
    firmaRecibe: `La firma de ${t.corto}`,
    codigo: `El código de ${t.corto}`,
    declaracion: "Aceptar la declaración",
  };

  const pedirRegistro = () => {
    setIntento(true);
    if (loQueFaltaEnActa(b, servidor).length) return;
    if ([...Object.values(b.fotos), b.declaracionGanador].some((f) => f?.estado === "subiendo")) return avisar("Espera a que terminen de subir las fotos.", "info");
    setConfirmando(true);
  };
  const registrar = async () => {
    setConfirmando(false);
    setEnviando(true);
    try {
      await onRegistrar();
    } catch (e) {
      const mensaje = mensajeServidor(e);
      // El código errado se queda dicho en su campo, con los intentos que quedan.
      if (mensaje && codigoServidor(e).startsWith("CODIGO_")) setErrorCodigo(mensaje);
      else avisar(mensaje ?? "No pudimos registrar la entrega. Tus datos siguen aquí.", "alerta");
      setEnviando(false);
    }
  };

  if (firmando) {
    const k = firmando;
    return (
      <PantallaFirma
        key={k}
        nombre={k === "entrega" ? t.entrega : t.ganador}
        papel={k === "entrega" ? (t.entrega === t.empresa ? "Entrega el premio" : `En nombre de ${t.empresa}`) : "Recibe el premio"}
        onCerrar={() => setFirmando(null)}
        onGuardar={(firma) => {
          cambiar((x) => ({ firmas: { ...x.firmas, [k]: { firma, hora: horaAhora() } } }));
          setFirmando(null);
        }}
      />
    );
  }

  const claves: ClaveFoto[] = b.permisoFotos ? ["premio", "ganador", "tarjeta"] : ["premio", "tarjeta"];
  const textoFoto: Record<ClaveFoto, { nombre: string; detalle: string }> = {
    premio: { nombre: "El premio", detalle: t.vehiculo ? "Completo, con la placa visible" : "Completo y con buena luz" },
    ganador: { nombre: `${t.corto} con el premio`, detalle: "Dio permiso" },
    tarjeta: { nombre: papelTexto(t), detalle: servidor ? (servidor.exigePapel ? "En PDF" : "En PDF, si lo tienes") : "Foto o PDF" },
  };
  const accion =
    paso < 3 ? (
      <Boton texto={paso === 0 ? "Seguir con las fotos" : paso === 1 ? "Seguir con las firmas" : "Seguir"} variante="compra" bloque onPress={() => setPaso(paso + 1)} />
    ) : lejos ? (
      <Boton texto="Ver lo que falta" bloque onPress={() => setPaso(LUGAR[lejos].paso)} />
    ) : (
      <Boton texto="Registrar la entrega" variante="compra" bloque cargando={enviando} onPress={pedirRegistro} />
    );

  return (
    <Pantalla
      key={`acta-${paso}`}
      cabecera={{ titulo: "Haz el acta", atras: pasoAtras, acciones: <Enlace etiqueta="Guardar y salir" onPress={onSalir}>Guardar</Enlace> }}
      bajoCabecera={<BarraPasos actual={paso + 1} total={4} nombre={PASOS_ACTA[paso] ?? ""} derecha={b.guardado ? `Guardado ${b.guardado}` : ""} />}
      accion={accion}
      encima={aviso}
    >
      {paso === 0 ? (
        <>
          <TituloGrande detalle="Pídele permiso antes de tomar las fotos. Puede decir que no.">{`Permisos de ${t.corto}`}</TituloGrande>
          <View style={{ gap: espacio[3] }}>
            <Casilla
              marcada={b.permisoFotos}
              onCambiar={(v) =>
                // Sin permiso no queda ninguna foto de la persona, ni se publica nada.
                cambiar((x) => ({ permisoFotos: v, ...(v ? {} : { permisoPerfil: false, fotos: { ...x.fotos, ganador: undefined } }) }))
              }
            >
              {`${t.corto} dio permiso para tomar fotos de la entrega.`}
            </Casilla>
            {b.permisoFotos ? (
              <Casilla marcada={b.permisoPerfil} onCambiar={(v) => cambiar({ permisoPerfil: v })}>
                {`${t.corto} dio permiso para que salgan en mi perfil de Clover.`}
              </Casilla>
            ) : null}
          </View>
          <Tarjeta style={{ paddingVertical: espacio[1] }}>
            <FilasDato
              filas={[
                { concepto: "Premio", valor: t.premio },
                ...(t.serial ? [{ concepto: t.vehiculo ? "Chasis" : "Serial", valor: t.serial }] : []),
                { concepto: "Rifa", valor: t.rifaId, detalle: t.nivel },
                { concepto: "Entrega", valor: [t.fecha, t.ciudad].filter(Boolean).join(" · ") },
              ]}
            />
          </Tarjeta>
        </>
      ) : null}

      {paso === 1 ? (
        <>
          <TituloGrande>Fotos de la entrega</TituloGrande>
          {camara.estado === "negado" ? <SinCamara /> : null}
          <View style={{ gap: 10 }}>
            <Tarjeta style={{ paddingVertical: espacio[1], gap: 0 }}>
              {claves.map((k, i) => (
                <FilaFoto
                  key={k}
                  {...textoFoto[k]}
                  linea={i > 0}
                  foto={b.fotos[k]}
                  error={k === "premio" ? falta("fotoPremio") : k === "tarjeta" ? (errorPdf.tarjeta ?? (falta("tarjeta") && t.vehiculo ? "Agrega la tarjeta de propiedad o el trámite de matrícula." : falta("tarjeta"))) : undefined}
                  onAgregar={() => agregar(k)}
                  onQuitar={k === "ganador" ? () => cambiar((x) => ({ fotos: { ...x.fotos, ganador: undefined } })) : undefined}
                />
              ))}
            </Tarjeta>
            <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
              {claves.filter((k) => b.fotos[k]?.estado === "lista").length} de {claves.length} fotos listas
              {b.permisoFotos ? "" : `. ${t.corto} no ha dado permiso para salir en las fotos`}
            </Texto>
            {servidor || b.fotos.tarjeta ? null : (
              <Enlace etiqueta={`Elegir un PDF: ${papelTexto(t)}. ${textoArchivosPermitidos("acta_entrega")}`} onPress={() => void elegirPdf("tarjeta")}>
                {`Elegir un PDF ${t.vehiculo ? "de la tarjeta de propiedad" : "del documento"}`}
              </Enlace>
            )}
          </View>
        </>
      ) : null}

      {paso === 2 ? (
        <>
          <TituloGrande detalle="Cada quien firma en tu celular.">Firmas</TituloGrande>
          <View style={{ gap: 10 }}>
            <TarjetaFirma titulo={`Firma de ${t.entrega}`} nombre={t.entrega} papel={t.entrega === t.empresa ? "Entrega el premio" : `En nombre de ${t.empresa}`} firmado={b.firmas.entrega} fecha={t.fecha} error={falta("firmaEntrega")} onFirmar={() => setFirmando("entrega")} />
            <TarjetaFirma titulo={`Firma de ${t.ganador}`} nombre={t.ganador} papel="Recibe el premio" firmado={b.firmas.recibe} fecha={t.fecha} error={falta("firmaRecibe")} onFirmar={() => setFirmando("recibe")} />
          </View>
        </>
      ) : null}

      {paso === 3 ? (
        <>
          {faltan.length > 0 ? (
            <View accessibilityLiveRegion="polite">
              <Tarjeta style={{ gap: espacio[1], paddingBottom: espacio[1] }}>
                <Texto nivel="h3">{resumenFaltantes(faltan.length)}</Texto>
                <View>
                  {faltan.map((k, i) => (
                    <Fila key={k} linea={i < faltan.length - 1} icono={LUGAR[k].icono} titulo={deQuien[k]} onPress={LUGAR[k].paso === 3 ? undefined : () => setPaso(LUGAR[k].paso)} />
                  ))}
                </View>
              </Tarjeta>
            </View>
          ) : null}
          <TituloGrande>Declaraciones</TituloGrande>
          <Texto>{textoDeclaracion(t)}</Texto>
          <Casilla marcada={b.declaro} onCambiar={(v) => cambiar({ declaro: v })} error={falta("declaracion")}>
            {`Leí la declaración y la firmo${t.entrega === t.empresa ? "" : ` en nombre de ${t.empresa}`}`}
          </Casilla>
          {servidor ? (
            <View style={{ gap: espacio[3] }}>
              {servidor.pideCodigo ? (
                <Campo
                  etiqueta={`Código de ${t.corto}`}
                  ayuda={`${t.corto} lo pide en su boleto ganador. Que te lo dicte cuando reciba el premio.`}
                  value={b.codigo}
                  onChangeText={(v) => {
                    setErrorCodigo(null);
                    cambiar({ codigo: v.toUpperCase().replace(/\s/g, "") });
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoComplete="off"
                  error={falta("codigo") ?? errorCodigo ?? undefined}
                />
              ) : null}
              <Casilla marcada={b.cedulaVista} onCambiar={(v) => cambiar({ cedulaVista: v })}>
                {`Vi la cédula original de ${t.corto}`}
              </Casilla>
            </View>
          ) : null}
          <Seccion titulo={`Declaración de ${t.corto}`} style={{ marginTop: espacio[2] }}>
            {servidor?.declaracionLista ? (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Icono nombre="check" tamano={20} color={claro.textoVerde} />
                <Texto nivel="cuerpoFuerte" style={{ flex: 1 }}>{`${t.corto} ya la firmó y la subió.`}</Texto>
              </View>
            ) : (
              <SubirDeclaracion corto={t.corto} plazo={t.plazo} archivo={b.declaracionGanador} error={errorPdf.declaracion} onSubir={() => void elegirPdf("declaracion")} />
            )}
          </Seccion>
        </>
      ) : null}

      <Dialogo
        visible={confirmando}
        titulo="¿Registrar la entrega?"
        texto="Después no podrás cambiar el acta. Clover la revisa."
        confirmar={{ texto: "Registrar la entrega", onPress: () => void registrar() }}
        cancelar={{ texto: "Revisar otra vez", onPress: () => setConfirmando(false) }}
      />
      <Hoja
        visible={previa !== null}
        onCerrar={() => setPrevia(null)}
        accion={
          <>
            <Boton
              texto="Continuar"
              bloque
              onPress={async () => {
                const k = previa;
                setPrevia(null);
                if ((await camara.pedir()) === "concedido" && k) void tomar(k);
              }}
            />
            <Boton texto="Ahora no" variante="secundario" bloque onPress={() => setPrevia(null)} />
          </>
        }
      >
        <PermisoPrevio icono="camara" titulo="Clover necesita tu cámara" texto="La usamos para las fotos del acta de entrega." />
      </Hoja>
      {camara.dialogo}
    </Pantalla>
  );
}

/** La declaración de quien ganó, en PDF: con el acta o después. */
export function SubirDeclaracion({ corto, plazo, archivo, error, onSubir }: { corto: string; plazo: string; archivo?: FotoActa; error?: string; onSubir: () => void }) {
  const fallo = archivo?.estado === "error" ? archivo.mensaje : error;
  return (
    <View style={{ gap: espacio[2] }}>
      <Texto nivel="pie" tono="secundario">
        {`${corto} dice que recibió el premio.${plazo ? ` Puedes subirla después, ${plazo}.` : " Puedes subirla después."}`}
      </Texto>
      {archivo && archivo.estado !== "error" ? (
        <Texto nivel="pieFuerte" accessibilityLiveRegion="polite">
          {archivo.estado === "subiendo" ? "Subiendo…" : archivo.nombre}
        </Texto>
      ) : null}
      <Boton texto={archivo ? "Cambiar el PDF" : "Subir el PDF"} etiqueta={`${archivo ? "Cambiar" : "Subir"} la declaración de ${corto}, en PDF`} variante="secundario" icono="subir" compacto deshabilitado={archivo?.estado === "subiendo"} onPress={onSubir} style={{ alignSelf: "flex-start" }} />
      <Texto nivel="pie" tono="secundario">
        {textoArchivosPermitidos("declaracion_jurada")}
      </Texto>
      {fallo ? (
        <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
          {fallo}
        </Texto>
      ) : null}
    </View>
  );
}
