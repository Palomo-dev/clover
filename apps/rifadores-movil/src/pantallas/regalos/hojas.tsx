/** Regalos · las hojas del detalle: datos para entregar, cambiar la fecha, contarlo en el canal y responder un reclamo. */
import { formatearFecha, formatearPesos, type DatosEntregaRegalo, type DetalleRegalo, type GanadorRegalo, type InstanteISO } from "@clover/datos-rifadores";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { mensajeServidor } from "@/datos/errores";
import { useRepositorio } from "@/datos/repositorio";
import { CampoFecha, CampoHora } from "@/flujos/f6/CampoFecha";
import { leerFecha } from "@/flujos/f6/logica";
import { FilasDato } from "@/flujos/f6/partes";
import { CampoTexto } from "@/flujos/f7/comun";
import { Boton, Esqueleto, Hoja, Icono, Texto } from "@/locales";
import { claro, espacio, esquina } from "@/tema";
import { NotaRegalo } from "./comun";
import { personas, soloDia, textoCanal } from "./logica";

const Fallo = ({ children }: { children: string }) => (
  <Texto nivel="pie" tono="error" accessibilityLiveRegion="assertive">
    {children}
  </Texto>
);

/** RegaloDatos */
export function HojaDatos({ r, g, onCerrar, onSeguir }: { r: DetalleRegalo; g: GanadorRegalo; onCerrar: () => void; onSeguir: () => void }) {
  const repo = useRepositorio();
  const [datos, setDatos] = useState<DatosEntregaRegalo | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    repo.datosGanadorRegalo(r.codigo, g.id).then(
      (d) => vivo && setDatos(d),
      (e: unknown) => vivo && setFallo(mensajeServidor(e) ?? "No pudimos abrir los datos. Intenta de nuevo."),
    );
    return () => {
      vivo = false;
    };
  }, [repo, r.codigo, g.id, vuelta]);
  const producto = r.tipo === "producto";
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo={`Entrégale a ${g.alias}`}
      accion={
        datos ? (
          <>
            <Boton bloque variante="compra" texto="Ya le envié, subir la prueba" onPress={onSeguir} />
            {datos.copiar ? (
              <Boton
                bloque
                variante="secundario"
                icono={copiado ? "check" : "copiar"}
                texto={copiado ? "Copiado" : producto ? "Copiar la dirección" : r.tipo === "bono" ? "Copiar el correo" : datos.filas.some((f) => f.etiqueta === "Llave") ? "Copiar la llave" : "Copiar el número"}
                onPress={() => void Clipboard.setStringAsync(datos.copiar ?? "").then(() => setCopiado(true))}
              />
            ) : null}
          </>
        ) : fallo ? (
          <Boton bloque texto="Reintentar" onPress={() => (setFallo(null), setVuelta(vuelta + 1))} />
        ) : undefined
      }
    >
      {fallo ? <Fallo>{fallo}</Fallo> : null}
      {datos ? (
        <>
          <Texto nivel={producto ? "h2" : "display"} accessibilityRole="text">
            {producto ? datos.que : formatearPesos(r.valor)}
          </Texto>
          <FilasDato filas={[...(r.tipo === "bono" && r.descripcion ? [{ concepto: "Bono", valor: r.descripcion }] : []), ...datos.filas.map((f) => ({ concepto: f.etiqueta, valor: f.valor }))]} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Icono nombre="candado" tamano={20} color={claro.textoTerciario} />
            <Texto nivel="pie" tono="secundario" style={{ flex: 1 }}>
              {datos.nota}
            </Texto>
          </View>
        </>
      ) : fallo ? null : (
        <View accessibilityLabel="Abriendo los datos" accessibilityRole="progressbar" style={{ gap: espacio[3] }}>
          <Esqueleto alto={44} ancho="60%" />
          <Esqueleto alto={24} />
          <Esqueleto alto={24} ancho="80%" />
        </View>
      )}
    </Hoja>
  );
}

export function HojaFecha({ r, ahora, antesDe, onCerrar, onGuardar }: { r: DetalleRegalo; ahora: InstanteISO; antesDe?: InstanteISO; onCerrar: () => void; onGuardar: (elegirEn: InstanteISO) => Promise<void> }) {
  const [fecha, setFecha] = useState(formatearFecha(r.elegirEn.slice(0, 10)));
  const [hora, setHora] = useState(r.elegirEn.slice(11, 16));
  const [fallo, setFallo] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    const dia = leerFecha(fecha);
    if (!dia || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return setFallo("Escribe la fecha y la hora.");
    const elegirEn = `${dia}T${hora}:00-05:00`;
    if (antesDe && Date.parse(elegirEn) > Date.parse(antesDe)) return setFallo(`Elige una fecha antes del ${soloDia(antesDe)}.`);
    if (Date.parse(elegirEn) < Date.parse(ahora) + 5 * 60_000) return setFallo("Elige una hora por lo menos 5 minutos después de ahora.");
    setGuardando(true);
    try {
      await onGuardar(elegirEn);
    } catch (e) {
      setGuardando(false);
      setFallo(mensajeServidor(e) ?? "No pudimos cambiar la fecha. Intenta de nuevo.");
    }
  };
  return (
    <Hoja visible onCerrar={onCerrar} titulo="Cambiar la fecha" accion={<Boton bloque texto="Guardar la fecha" cargando={guardando} onPress={() => void guardar()} />}>
      <CampoFecha
        etiqueta="Fecha"
        valor={fecha}
        onCambiar={(v) => (setFecha(v), setFallo(null))}
        minimo={ahora.slice(0, 10)}
        {...(antesDe ? { maximo: antesDe.slice(0, 10), ayuda: `Antes del ${soloDia(antesDe)}, cuando cierran las ventas` } : {})}
      />
      <CampoHora valor={hora} onCambiar={(v) => (setHora(v), setFallo(null))} />
      {fallo ? <Fallo>{fallo}</Fallo> : <NotaRegalo>{`Les avisamos a las ${personas(r.participan ?? 0)} que participan.`}</NotaRegalo>}
    </Hoja>
  );
}

/** RegaloCanal: el texto se puede cambiar antes de publicar. */
export function HojaCanal({ r, onCerrar, onPublicar }: { r: DetalleRegalo; onCerrar: () => void; onPublicar: (texto: string) => Promise<void> }) {
  const [texto, setTexto] = useState(() => textoCanal(r));
  const [editando, setEditando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const publicar = async () => {
    setEnviando(true);
    setFallo(null);
    try {
      await onPublicar(texto.trim());
    } catch (e) {
      setEnviando(false);
      setFallo(mensajeServidor(e) ?? "No pudimos publicarlo. Intenta de nuevo.");
    }
  };
  return (
    <Hoja
      visible
      onCerrar={onCerrar}
      titulo="Cuéntales a todos"
      accion={
        <>
          <Boton bloque variante="compra" texto="Publicar en el canal" cargando={enviando} deshabilitado={!texto.trim()} onPress={() => void publicar()} />
          {editando ? null : <Boton bloque variante="secundario" texto="Editar" onPress={() => setEditando(true)} />}
        </>
      }
    >
      {editando ? (
        <CampoTexto etiqueta="Lo que verán" valor={texto} onCambiar={setTexto} lineas={4} max={600} autoFocus />
      ) : (
        <View style={[{ backgroundColor: claro.pagina, padding: espacio[4] }, esquina.tarjeta]}>
          <Texto>{texto}</Texto>
        </View>
      )}
      <NotaRegalo>{`${r.participan ? `Les llega a ${personas(r.participan)}` : "Les llega a quienes compraron"}, sin comprobantes ni nombres completos.`}</NotaRegalo>
      {fallo ? <Fallo>{fallo}</Fallo> : null}
    </Hoja>
  );
}

export function HojaResponder({ g, onCerrar, onEnviar }: { g: GanadorRegalo; onCerrar: () => void; onEnviar: (texto: string) => Promise<void> }) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const enviar = async () => {
    if (texto.trim().length < 10) return setFallo("Cuenta qué pasó con al menos 10 letras.");
    setEnviando(true);
    setFallo(null);
    try {
      await onEnviar(texto.trim());
    } catch (e) {
      setEnviando(false);
      setFallo(mensajeServidor(e) ?? "No pudimos enviarlo. Intenta de nuevo.");
    }
  };
  return (
    <Hoja visible onCerrar={onCerrar} titulo="Cuéntale a Clover qué pasó" accion={<Boton bloque texto="Enviar" cargando={enviando} onPress={() => void enviar()} />}>
      {g.reclamo ? <NotaRegalo>{`${g.alias} dijo: ${g.reclamo.motivo}${g.reclamo.detalle ? `. ${g.reclamo.detalle}` : ""}`}</NotaRegalo> : null}
      <CampoTexto etiqueta="Tu respuesta" valor={texto} onCambiar={(t) => (setTexto(t), setFallo(null))} lineas={4} max={500} error={fallo} />
    </Hoja>
  );
}
