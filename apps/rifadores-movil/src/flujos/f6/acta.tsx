/**
 * Piezas del acta de entrega (R16): la persona que ganó, la cita, cada foto con su permiso, cada firma y la hoja con
 * las fotos, firmas y declaraciones ya registradas.
 */
import { Image, Linking, StyleSheet, View } from "react-native";
import { Avatar, Bloque, Boton, BotonIcono, CajaIcono, CifraMonumental, Enlace, Hoja, Icono, Tarjeta, Texto } from "@/locales";
import { claro, color, espacio, esquina } from "@/tema";
import type { FotoActa } from "./borradorActa";
import { TrazoFirma, type Firma } from "./firma";
import { leerFecha } from "./logica";
import { FilasDato } from "./partes";

export interface Firmado {
  firma: Firma;
  hora: string;
}

// ---------------------------------------------------------------- Quién ganó

export function TarjetaPersona({ nombre, lineas, etiquetaMensaje, onEscribir }: { nombre: string; lineas: string[]; etiquetaMensaje: string; onEscribir: () => void }) {
  return (
    <View style={{ gap: 10 }}>
      <Tarjeta>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
          <Avatar nombre={nombre} persona tamano={52} />
          <View style={{ flex: 1 }}>
            <Texto nivel="h3">{nombre}</Texto>
            {lineas.map((l) => (
              <Texto key={l} nivel="pie" tono="secundario">
                {l}
              </Texto>
            ))}
          </View>
          <BotonIcono icono="mensajes" etiqueta={etiquetaMensaje} variante="tinta" onPress={onEscribir} />
        </View>
      </Tarjeta>
      <Texto nivel="pie" tono="secundario">
        Usa estos datos solo para la entrega del premio.
      </Texto>
    </View>
  );
}

// ---------------------------------------------------------------- La cita

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** «22/01/2027» → «22 ene». */
export function fechaCorta(fecha: string): string {
  const iso = leerFecha(fecha);
  if (!iso) return fecha;
  return `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1] ?? ""}`;
}

export function BloqueCita({ rotulo, fecha, hora, lugar, quien, comentario }: { rotulo: string; fecha: string; hora: string; lugar: string; quien: string; comentario?: string }) {
  return (
    <Bloque tono="menta" style={{ gap: 0 }} accessible accessibilityLabel={[`${rotulo} ${fecha}${hora ? ` a las ${hora}` : ""}`, lugar, quien ? `Entrega ${quien}` : "", comentario ?? ""].filter(Boolean).join(". ")}>
      <Texto nivel="pieFuerte" tono="verde">
        {rotulo}
      </Texto>
      <CifraMonumental valor={[fechaCorta(fecha), hora].filter(Boolean).join(" · ")} tono="verde" />
      {lugar ? (
        <Texto nivel="cuerpoFuerte" tono="verde">
          {lugar}
        </Texto>
      ) : null}
      {quien ? (
        <Texto nivel="cuerpoFuerte" tono="verde">
          Entrega {quien}
        </Texto>
      ) : null}
      {comentario ? (
        <Texto nivel="cuerpo" tono="verde">
          «{comentario}»
        </Texto>
      ) : null}
    </Bloque>
  );
}

// ---------------------------------------------------------------- Fotos

function Mini({ foto, nombre }: { foto?: FotoActa; nombre: string }) {
  if (foto?.uri && !foto.documento) return <Image source={{ uri: foto.uri }} style={[esquina.chica, estilos.mini]} accessibilityLabel={nombre} />;
  return (
    <View style={[esquina.chica, estilos.mini, { backgroundColor: color.energia }]}>
      <Icono nombre={foto ? (foto.documento ? "documento" : "imagen") : "camara"} tamano={24} color={color.sobreEnergia} />
    </View>
  );
}

/** Una foto del acta: tomarla, ver si ya subió y repetirla. */
export function FilaFoto({ nombre, detalle, foto, error, linea, onAgregar, onQuitar }: { nombre: string; detalle: string; foto?: FotoActa; error?: string; linea: boolean; onAgregar: () => void; onQuitar?: () => void }) {
  const fallo = foto?.estado === "error" ? (foto.mensaje ?? "No pudimos subirla. Repítela.") : error;
  return (
    <View style={[estilos.fila, linea && estilos.linea]}>
      <Mini foto={foto} nombre={nombre} />
      <View style={{ flex: 1, gap: 2 }}>
        <Texto nivel="cuerpoFuerte">{nombre}</Texto>
        <Texto nivel="pie" tono="secundario" accessibilityLiveRegion="polite">
          {foto?.estado === "subiendo" ? "Subiendo…" : foto ? (foto.documento ? foto.nombre : `Lista · ${foto.hora}`) : detalle}
        </Texto>
        {foto && onQuitar ? (
          <Enlace etiqueta={`Quitar: ${nombre}`} onPress={onQuitar}>
            Quitar
          </Enlace>
        ) : null}
        {fallo ? (
          <Texto nivel="pieFuerte" tono="error" accessibilityLiveRegion="polite">
            {fallo}
          </Texto>
        ) : null}
      </View>
      {foto ? (
        foto.estado === "subiendo" ? null : (
          <Enlace etiqueta={`Repetir: ${nombre}`} onPress={onAgregar}>
            Repetir
          </Enlace>
        )
      ) : (
        <BotonIcono icono="mas" etiqueta={`Agregar: ${nombre}`} onPress={onAgregar} />
      )}
    </View>
  );
}

/** Aviso con salida a Ajustes cuando la cámara quedó sin permiso. */
export function SinCamara() {
  return (
    <Tarjeta style={{ gap: espacio[3] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <CajaIcono icono="camara-no" tono="gris" />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3">Clover no puede usar tu cámara</Texto>
          <Texto nivel="pie" tono="secundario">
            Actívala en Ajustes para tomar las fotos del acta.
          </Texto>
        </View>
      </View>
      <Boton texto="Abrir Ajustes" variante="secundario" icono="ajustes" bloque onPress={() => void Linking.openSettings()} />
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Firmas

export function TarjetaFirma({ titulo, nombre, papel, firmado, fecha, error, onFirmar }: { titulo: string; nombre: string; papel: string; firmado?: Firmado; fecha: string; error?: string; onFirmar?: () => void }) {
  return (
    <Tarjeta>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <View style={{ flex: 1 }}>
          <Texto nivel="h3">{nombre}</Texto>
          <Texto nivel="pie" tono="secundario">
            {papel}
          </Texto>
          {firmado ? (
            <Texto nivel="pie" tono="secundario">
              Firmado {fecha} · {firmado.hora}
            </Texto>
          ) : null}
          {error ? (
            <Texto nivel="pieFuerte" tono="error">
              {error}
            </Texto>
          ) : null}
        </View>
        {!onFirmar ? null : firmado ? (
          <Enlace etiqueta={`Repetir: ${titulo}`} onPress={onFirmar}>
            Repetir
          </Enlace>
        ) : (
          <Boton texto="Firmar" compacto etiqueta={`Firmar: ${titulo}`} onPress={onFirmar} />
        )}
      </View>
      {firmado ? <TrazoFirma firma={firmado.firma} ancho={210} alto={72} /> : null}
    </Tarjeta>
  );
}

// ---------------------------------------------------------------- Lo que quedó en el acta

export function HojaActa({
  visible,
  onCerrar,
  fotos,
  firmas,
  declaraciones,
  fecha,
}: {
  visible: boolean;
  onCerrar: () => void;
  fotos: { nombre: string; foto?: FotoActa }[];
  firmas: { titulo: string; nombre: string; papel: string; firmado: Firmado }[];
  declaraciones: { concepto: string; valor: string }[];
  fecha: string;
}) {
  return (
    <Hoja visible={visible} onCerrar={onCerrar} titulo="Fotos y firmas">
      <View style={{ gap: espacio[4] }}>
        <View style={{ flexDirection: "row", gap: espacio[3] }}>
          {fotos.map((f) => (
            <View key={f.nombre} style={{ flex: 1, gap: 6 }} accessible accessibilityLabel={`Foto: ${f.nombre}`}>
              <Mini foto={f.foto ?? { nombre: "", hora: "", estado: "lista" }} nombre={f.nombre} />
              <Texto nivel="pie" tono="secundario">
                {f.nombre}
              </Texto>
            </View>
          ))}
        </View>
        {firmas.map((f) => (
          <TarjetaFirma key={f.titulo} {...f} fecha={fecha} />
        ))}
        <FilasDato filas={declaraciones} />
      </View>
    </Hoja>
  );
}

const estilos = StyleSheet.create({
  mini: { width: 72, height: 72, alignItems: "center", justifyContent: "center" },
  fila: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: espacio[3] },
  linea: { borderTopWidth: 1, borderTopColor: claro.borde },
});
