/** Las hojas de un regalo que ya se envió: la prueba, confirmar y «No me ha llegado». */
import { MAXIMO_DETALLE_REGALO, MAXIMO_INFORMACION_REGALO, nombreMedioRegalo, pesos, validarInformacion, validarNoLlego, type MotivoNoLlego, type Regalo } from "@clover/datos-compradores";
import { useState } from "react";
import { Image, View } from "react-native";
import { aDataUrl, useDocumento } from "@/datos/documentos";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { Boton, Campo, Datos, Enlace, Esqueleto, Hoja, Icono, Interruptor, Texto, useTema } from "@/locales";
import { HojaArchivo, errorArchivo } from "@/pantallas/f2/comun/HojaArchivo";
import { espacio, esquina } from "@/tema";
import { Fallo, FilaRadio } from "./piezas";
import { destinoTapado, diaHora, mensajeError, motivosNoLlego, nombreCorto, pegarPesos, tituloMio } from "./textos";

interface PropsHojaRegalo {
  regalo: Regalo;
  visible: boolean;
  onCerrar: () => void;
}

/** Una foto que pide sesión: se baja con ella. Si es de este teléfono, se muestra tal cual. */
export function FotoPrivada({ ruta, etiqueta }: { ruta: string; etiqueta: string }) {
  const tema = useTema();
  const c = useCarga(async (r) => (ruta.startsWith("/") ? aDataUrl((await r.descargar(ruta)).contenido) : ruta), [ruta]);
  if (c.estado === "error")
    return (
      <Enlace enFila onPress={c.reintentar}>
        No cargó la foto. Intentar de nuevo
      </Enlace>
    );
  if (c.estado !== "listo") return <Esqueleto alto={200} style={esquina.chica} />;
  return <Image source={{ uri: c.datos }} accessible accessibilityRole="image" accessibilityLabel={etiqueta} resizeMode="contain" style={[{ width: "100%", height: 240, backgroundColor: tema.superficieHundida }, esquina.chica]} />;
}

/** La constancia del envío, con lo mínimo: cuánto, cuándo y a dónde (tapado). */
export function PapelPrueba({ regalo }: { regalo: Regalo }) {
  const tema = useTema();
  const m = regalo.mio;
  return (
    <View style={[{ backgroundColor: tema.superficieHundida, alignItems: "center", paddingVertical: 28, paddingHorizontal: espacio[4] }, esquina.chica]}>
      <View style={[{ backgroundColor: tema.superficieElevada, alignItems: "center", padding: espacio[4], gap: 2, minWidth: 150 }, esquina.celda]}>
        <Icono nombre="check" tamano={24} color={tema.textoSecundario} />
        <Texto nivel="h2" alineacion="center">
          {pegarPesos(regalo.tipo === "producto" ? tituloMio(m?.que ?? regalo.que) : pesos(regalo.valor))}
        </Texto>
        {m?.prueba ? (
          <Texto nivel="rotulo" tono="2">
            {diaHora(m.prueba.subidaEn)}
          </Texto>
        ) : null}
        {destinoTapado(m) ? <Texto nivel="rotulo" tono="2">{`Para ${destinoTapado(m)}`}</Texto> : null}
      </View>
    </View>
  );
}

/** RegaloComprobante */
export function HojaPrueba({ regalo, visible, onCerrar }: PropsHojaRegalo) {
  const m = regalo.mio;
  const abrir = useDocumento();
  const archivo = m?.prueba?.archivo;
  const pares = [
    { rotulo: "Enviado", valor: m?.prueba ? diaHora(m.prueba.subidaEn) : "" },
    { rotulo: "Valor", valor: pegarPesos(pesos(regalo.valor)) },
    { rotulo: "Desde", valor: m?.datos?.medio ? nombreMedioRegalo(m.datos.medio) : nombreCorto(regalo.rifador) },
    { rotulo: "Para", valor: destinoTapado(m) },
  ].filter((p) => p.valor);
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      titulo="Prueba del envío"
      acciones={
        <Boton bloque onPress={onCerrar}>
          Cerrar
        </Boton>
      }
    >
      <View style={{ gap: espacio[5] }}>
        {visible && archivo?.esImagen ? <FotoPrivada ruta={archivo.ruta} etiqueta="Lo que subió el rifador como prueba del envío" /> : <PapelPrueba regalo={regalo} />}
        <Datos pares={pares} />
        {archivo && !archivo.esImagen ? (
          <Enlace enFila onPress={() => void abrir(archivo.ruta)}>
            Abrir el archivo
          </Enlace>
        ) : null}
        {m?.prueba?.revisado.length ? (
          <View style={{ gap: espacio[2] }}>
            {m.prueba.revisado.map((x) => (
              <View key={x.texto} style={{ flexDirection: "row", gap: espacio[2] }}>
                <Icono nombre={x.cumplido ? "check" : "alerta"} tamano={20} />
                <Texto nivel="pie" style={{ flex: 1 }}>
                  {x.texto}
                </Texto>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </Hoja>
  );
}

/** RegaloConfirmar */
export function HojaConfirmar({ regalo, visible, onCerrar, onListo }: PropsHojaRegalo & { onListo: (r: Regalo) => void }) {
  const repo = useRepositorio();
  const { sesion } = useApp();
  const tema = useTema();
  const [mensaje, setMensaje] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const enviar = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      const texto = mensaje.trim();
      onListo(await repo.confirmarRegalo(regalo.id, { ...(texto ? { mensaje: texto } : {}), mostrar }));
    } catch (e) {
      setFallo(mensajeError(e, "No pudimos guardar tu respuesta. Intenta otra vez."));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      bloqueada={ocupado}
      titulo="¿Llegó completo?"
      acciones={
        <>
          <Boton bloque variante="compra" cargando={ocupado} onPress={() => void enviar()}>
            Sí, lo recibí completo
          </Boton>
          <Boton bloque variante="secundario" deshabilitado={ocupado} onPress={onCerrar}>
            Volver
          </Boton>
        </>
      }
    >
      <View style={{ gap: espacio[4] }}>
        <Texto tono="2">Al confirmar, el regalo queda cerrado y no se puede deshacer.</Texto>
        <Campo etiqueta="Déjale unas palabras (opcional)" value={mensaje} onChangeText={setMensaje} maxLength={200} multilinea />
        <View style={[{ backgroundColor: tema.superficie, paddingHorizontal: espacio[4] }, esquina.chica]}>
          <Interruptor etiqueta="Mostrarlo en su perfil" detalle={`Sale como ${sesion?.alias ?? "tu alias"}, sin el valor`} activo={mostrar} onCambio={setMostrar} />
        </View>
        {fallo ? <Fallo>{fallo}</Fallo> : null}
      </View>
    </Hoja>
  );
}

/** RegaloNoLlego */
export function HojaNoLlego({ regalo, visible, onCerrar, onListo }: PropsHojaRegalo & { onListo: (r: Regalo) => void }) {
  const repo = useRepositorio();
  const [motivo, setMotivo] = useState<MotivoNoLlego>("no_veo");
  const [detalle, setDetalle] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const enviar = async () => {
    const falta = validarNoLlego(motivo, detalle);
    if (falta) return setFallo(falta);
    setOcupado(true);
    setFallo(null);
    try {
      const texto = detalle.trim();
      onListo(await repo.avisarRegaloNoLlego(regalo.id, { motivo, ...(texto ? { detalle: texto } : {}) }));
    } catch (e) {
      setFallo(mensajeError(e, "No pudimos enviar tu aviso. Intenta otra vez."));
    } finally {
      setOcupado(false);
    }
  };
  const motivos = motivosNoLlego(regalo);
  return (
    <Hoja
      visible={visible}
      onCerrar={onCerrar}
      bloqueada={ocupado}
      titulo="¿Qué pasó?"
      acciones={
        <Boton bloque cargando={ocupado} onPress={() => void enviar()}>
          Avisar
        </Boton>
      }
    >
      <View style={{ gap: espacio[4] }}>
        <View accessibilityRole="radiogroup" accessibilityLabel="¿Qué pasó?">
          {motivos.map((o, i) => (
            <FilaRadio key={o.id} texto={o.texto} detalle={o.apoyo} elegida={motivo === o.id} onPress={() => setMotivo(o.id)} linea={i < motivos.length - 1} />
          ))}
        </View>
        <Campo
          etiqueta={motivo === "otra" ? "Cuéntanos" : "Cuéntanos (opcional)"}
          value={detalle}
          onChangeText={setDetalle}
          maxLength={MAXIMO_DETALLE_REGALO}
          placeholder={`Máximo ${MAXIMO_DETALLE_REGALO} caracteres`}
          ayuda={detalle ? `${detalle.length} de ${MAXIMO_DETALLE_REGALO}` : undefined}
          multilinea
        />
        {fallo ? <Fallo>{fallo}</Fallo> : null}
      </View>
    </Hoja>
  );
}

/** «Agregar información»: algo más sobre un regalo en revisión, con texto, foto o los dos. */
export function HojaInformacion({ regalo, visible, onCerrar, onListo }: PropsHojaRegalo & { onListo: (r: Regalo) => void }) {
  const repo = useRepositorio();
  const [texto, setTexto] = useState("");
  const [foto, setFoto] = useState<{ uri: string; nombre: string; tamano: number } | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const quedan = regalo.mio?.informacionQuedan;
  const enviar = async () => {
    const falta = validarInformacion(texto, foto !== null);
    if (falta) return setFallo(falta);
    setOcupado(true);
    setFallo(null);
    try {
      const limpio = texto.trim();
      const listo = await repo.agregarInformacionRegalo(regalo.id, { ...(limpio ? { texto: limpio } : {}), ...(foto ? { archivo: { nombre: foto.nombre, tamano: foto.tamano, contenido: { uri: foto.uri } } } : {}) });
      setTexto("");
      setFoto(null);
      onListo(listo);
    } catch (e) {
      setFallo(mensajeError(e, "No pudimos enviarlo. Intenta otra vez."));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <>
      <Hoja
        visible={visible && !eligiendo}
        onCerrar={onCerrar}
        bloqueada={ocupado}
        titulo="Agregar información"
        acciones={
          <Boton bloque cargando={ocupado} onPress={() => void enviar()}>
            Enviar
          </Boton>
        }
      >
        <View style={{ gap: espacio[4] }}>
          <Texto tono="2">{`Lo ven el rifador y la persona de Clover que revisa tu caso.${quedan ? ` Puedes agregar ${quedan === 1 ? "una vez más" : `${quedan} veces más`}.` : ""}`}</Texto>
          <Campo etiqueta="Cuéntanos" value={texto} onChangeText={setTexto} maxLength={MAXIMO_INFORMACION_REGALO} ayuda={texto ? `${texto.length} de ${MAXIMO_INFORMACION_REGALO}` : undefined} multilinea />
          {foto ? (
            <View style={{ gap: espacio[2] }}>
              <FotoPrivada ruta={foto.uri} etiqueta="La foto que vas a enviar" />
              <Enlace enFila onPress={() => setFoto(null)}>
                Quitar la foto
              </Enlace>
            </View>
          ) : (
            <Boton bloque variante="secundario" icono="camara" deshabilitado={ocupado} onPress={() => setEligiendo(true)}>
              Agregar una foto
            </Boton>
          )}
          {fallo ? <Fallo>{fallo}</Fallo> : null}
        </View>
      </Hoja>
      <HojaArchivo
        visible={visible && eligiendo}
        titulo="Agregar una foto"
        soloFotos
        onCerrar={() => setEligiendo(false)}
        onElegido={(a) => {
          const error = errorArchivo(a, { formato: "Ese formato no sirve. Sube una foto JPG o PNG.", peso: "La foto pesa más de 10 MB." });
          setFallo(error);
          if (!error) setFoto({ uri: a.uri, nombre: a.fileName ?? "foto.jpg", tamano: a.fileSize ?? 0 });
        }}
      />
    </>
  );
}
