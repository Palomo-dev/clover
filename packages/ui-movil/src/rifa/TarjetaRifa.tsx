import { useState, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Pressable, VistaConEtiqueta } from "../base/nativo";
import type { NombreIcono } from "@clover/tokens/iconos";
import { color, esquina, espacio, medida, radio, sombra } from "@clover/tokens";
import { Icono } from "../base/Icono";
import { conLuz } from "../base/luz";
import { ProveedorTema, useTema } from "../base/tema";
import { Texto } from "../base/Texto";
import { partirMoneda, useTraduccion } from "../base/traduccion";
import { Vidrio } from "../base/Vidrio";
import { estiloFoco, estiloPulsado, type EstadoPulsable } from "../base/interaccion";
import { useReducirMovimiento } from "../base/movimiento";
import { estiloFamilia } from "../base/tipografia";
import { formatoMiles, textoPorcentaje } from "../base/formato";
import { FotoPremio } from "./FotoPremio";
import { ContextoMarcoFoto, ContextoSobreFoto } from "./marcoFoto";
import { Progreso } from "./Progreso";
import { SelloGarantias, type NivelGarantias } from "./SelloGarantias";
import { Verificado } from "./Verificado";

export interface TarjetaRifaProps {
  titulo: string;
  /** Precio por boleto, ya formateado: «$ 80.000». */
  precio: string;
  /** Fecha del sorteo, ya formateada: «15/01/2027». */
  fechaSorteo: string;
  /** Sobre la foto, en vez de la fecha: «Sortea en 23 días». */
  faltan?: string;
  /** Compra mínima, bajo el precio: «Desde 5: $ 10.000». Solo si la rifa la tiene. */
  minimo?: string;
  /** Dónde se vende: «Todo el país», «Solo Medellín». */
  alcance?: string;
  /** «Lotería de Medellín», junto al rifador. */
  loteria?: string;
  /** Cuántos boletos tiene la rifa: «1.000 boletos». */
  boletos?: string;
  vendidos?: number;
  total?: number;
  /** Los que quedan por comprar. Pásalo si hay números en reserva; si no, total menos vendidos. */
  disponibles?: number;
  /** Valor del premio (solo en la destacada): «$ 32.000.000». */
  premio?: string;
  rifador?: string;
  verificado?: boolean;
  /** «fila» (por defecto) con la foto a la izquierda; «vertical», la del catálogo, con la foto arriba. */
  formato?: "vertical" | "fila";
  /** Bloque Trébol, una por pantalla. Siempre es vertical. */
  destacada?: boolean;
  /** Etiqueta extra junto al sello: <Etiqueta tono="exito">3 premios</Etiqueta>. */
  etiqueta?: ReactNode;
  /** Nivel del sello. Por defecto «verificada», el que menos promete. */
  nivel?: NivelGarantias;
  /** Sello propio; `null` para quitarlo. */
  sello?: ReactNode;
  /** Foto del premio (una <FotoPremio> llena el hueco sola); por defecto, el marcador de la categoría. */
  foto?: ReactNode;
  /** Ícono de la categoría, para el marcador sin foto. */
  categoria?: NombreIcono;
  /** Botón de guardar: flota sobre la foto y responde aparte de la tarjeta. */
  guardar?: ReactNode;
  /** Acción propia al pie, en vez de «Elegir». Responde aparte de la tarjeta. */
  accion?: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const ANCHO_FOTO_FILA = 112;

const cuantosQuedan = (n: number): string => {
  return `${formatoMiles(n)} ${n === 1 ? "disponible" : "disponibles"}`;
};

/** En la tarjeta grande va en una línea y cede primero la lotería; en la lista, la lotería baja si no cabe. */
function Rifador({ rifador, verificado, loteria, enFila }: Pick<TarjetaRifaProps, "rifador" | "verificado" | "loteria"> & { enFila: boolean }) {
  if (!rifador && !loteria) return null;
  const linea = (t: string) => (
    <Texto nivel="compacto" tono="secundario" numberOfLines={1} style={[estiloFamilia(600), { flexShrink: 1 }]}>
      {t}
    </Texto>
  );
  return (
    <View style={[estilos.rifador, enFila ? estilos.rifadorFila : null]}>
      {rifador ? (
        <View style={estilos.quien}>
          {linea(rifador)}
          {verificado ? <Verificado etiqueta="" style={{ alignSelf: "center" }} /> : null}
        </View>
      ) : null}
      {loteria ? linea(rifador && !enFila ? `· ${loteria}` : loteria) : null}
    </View>
  );
}

/** Cápsula de vidrio sobre la foto: cuándo se sortea y dónde se vende. */
function Chapa({ icono, children }: { icono?: NombreIcono; children: string }) {
  return (
    <Vidrio modo="oscuro" forma="pildora" style={[estilos.chapa, icono ? { paddingLeft: 9 } : null]}>
      {icono ? <Icono nombre={icono} tamano={16} color={color.lienzo} /> : null}
      <Texto nivel="metadato" numberOfLines={1} style={[estiloFamilia(700), { color: color.lienzo, flexShrink: 1 }]}>
        {children}
      </Texto>
    </Vidrio>
  );
}

/** En otro idioma la plata va con su código («COP 80,000»): el código, chico, para que quepa la cifra. */
function Precio({ children }: { children: string }) {
  const traducir = useTraduccion();
  const { moneda, cifra } = partirMoneda(traducir ? traducir(children) : children);
  if (!moneda) return children;
  return (
    <>
      <Texto style={[estiloFamilia(700, "marca"), { fontSize: 16, letterSpacing: 0 }]}>{`${moneda} `}</Texto>
      {cifra}
    </>
  );
}

/** Toda la tarjeta es el botón: esto solo lo dibuja. */
function Elegir() {
  const tema = useTema();
  return (
    <View style={[estilos.elegir, { backgroundColor: tema.accion }]}>
      <Texto nivel="cuerpo" style={[estiloFamilia(700, "marca"), { color: tema.sobreAccion }]}>
        Elegir
      </Texto>
      <Icono nombre="adelante" tamano={20} color={tema.sobreAccion} />
    </View>
  );
}

function Contenido(props: TarjetaRifaProps) {
  const { titulo, precio, fechaSorteo, faltan, minimo, alcance, boletos, vendidos, total, disponibles, destacada, premio, etiqueta, nivel, sello } = props;
  const enFila = !destacada && props.formato !== "vertical";
  const hayProgreso = vendidos !== undefined && total !== undefined;
  const elSello = sello === undefined ? <SelloGarantias nivel={nivel} /> : sello;
  const foto = (
    <ContextoMarcoFoto.Provider value>{props.foto ?? <FotoPremio categoria={props.categoria} />}</ContextoMarcoFoto.Provider>
  );
  const quien = <Rifador rifador={props.rifador} verificado={props.verificado} loteria={props.loteria} enFila={enFila} />;

  if (enFila) {
    return (
      <View style={{ flexDirection: "row" }}>
        <View style={estilos.fotoFila}>{foto}</View>
        <View style={estilos.cuerpoFila}>
          <Texto nivel="cuerpo" numberOfLines={2} style={[estiloFamilia(700, "marca"), estilos.tituloFila]}>
            {titulo}
          </Texto>
          <View style={estilos.datos}>
            <Texto nivel="cuerpo" style={[estiloFamilia(800, "marca"), estilos.precioFila]}>
              {precio}
            </Texto>
            <Texto nivel="dato" tono="secundario">
              {faltan ?? fechaSorteo}
            </Texto>
            {boletos ? (
              <Texto nivel="dato" tono="secundario">
                {boletos}
              </Texto>
            ) : null}
          </View>
          {minimo ? <Minimo>{minimo}</Minimo> : null}
          {quien}
          {hayProgreso ? <Progreso vendidos={vendidos} total={total} fina /> : null}
          {elSello || etiqueta ? (
            <View style={estilos.pie}>
              {elSello}
              {etiqueta}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <>
      <View style={estilos.fotoArriba}>
        {foto}
        <View style={estilos.sobreFoto}>
          <View style={estilos.arribaFoto}>
            <Chapa>{faltan ?? `Sortea el ${fechaSorteo}`}</Chapa>
            <ContextoSobreFoto.Provider value>
              <View style={estilos.sellos}>
                {elSello}
                {etiqueta}
              </View>
            </ContextoSobreFoto.Provider>
          </View>
          {alcance ? (
            <View style={[estilos.abajoFoto, props.guardar ? { paddingRight: medida.areaTactil + espacio[2] } : null]}>
              <Chapa icono="ubicacion">{alcance}</Chapa>
            </View>
          ) : null}
        </View>
      </View>
      <View style={estilos.cuerpo}>
        <Texto nivel="h2" numberOfLines={2} style={estiloFamilia(800, "marca")}>
          {titulo}
        </Texto>
        {quien}
        {destacada && premio ? (
          <Texto nivel="compacto" style={[estiloFamilia(600), { marginTop: espacio[1] }]}>
            {`Premio de ${premio}`}
          </Texto>
        ) : null}
        <View style={estilos.venta}>
          <View style={estilos.cifra}>
            <Texto nivel="precio" numberOfLines={1} adjustsFontSizeToFit style={[estiloFamilia(800, "marca"), estilos.precio]}>
              <Precio>{precio}</Precio>
            </Texto>
            <Texto nivel="metadato" tono="secundario">
              por boleto
            </Texto>
            {minimo ? <Minimo>{minimo}</Minimo> : null}
          </View>
          {props.onPress && !props.accion ? <Elegir /> : null}
        </View>
        {hayProgreso ? (
          <Progreso vendidos={vendidos} total={total} fina texto={cuantosQuedan(disponibles ?? Math.max(0, total - vendidos))} style={{ marginTop: 14 }} />
        ) : boletos ? (
          <Texto nivel="metadato" tono="secundario">
            {boletos}
          </Texto>
        ) : null}
      </View>
    </>
  );
}

function Minimo({ children }: { children: string }) {
  return (
    <Texto nivel="compacto" style={[estiloFamilia(700), { marginTop: 2 }]}>
      {children}
    </Texto>
  );
}

/**
 * Tarjeta de rifa (equivale a cl-rifa y cl-rifa--destacada). El precio por boleto manda; siempre dice cuándo se sortea,
 * cuánto va vendido y el sello. Toda la tarjeta es un solo botón; `guardar` y `accion` responden aparte.
 */
export function TarjetaRifa(props: TarjetaRifaProps) {
  // La destacada es el bloque Trébol de la pantalla: lo de adentro toma sus papeles.
  return props.destacada ? (
    <ProveedorTema nombre="trebol">
      <Caja {...props} />
    </ProveedorTema>
  ) : (
    <Caja {...props} />
  );
}

function Caja(props: TarjetaRifaProps) {
  const { titulo, precio, fechaSorteo, faltan, minimo, alcance, boletos, vendidos, total, rifador, verificado, destacada, accion, guardar, onPress, style, testID } =
    props;
  const tema = useTema();
  const traducir = useTraduccion();
  const reducir = useReducirMovimiento();
  const [pulsada, setPulsada] = useState(false);
  const enFila = !destacada && props.formato !== "vertical";
  const forma = enFila ? esquina.tarjeta : esquina.bloque;
  const nombre = [
    titulo,
    `boleto ${precio}`,
    minimo,
    faltan ?? `sorteo ${fechaSorteo}`,
    alcance,
    vendidos !== undefined && total !== undefined ? `${textoPorcentaje(vendidos, total)} vendido` : boletos,
    rifador ? (traducir ? rifador : `de ${rifador}`) : null,
    rifador && verificado ? "verificado" : null,
  ]
    .filter((x): x is string => Boolean(x))
    .map((x) => (traducir ? traducir(x) : x))
    .join(", ");

  return (
    // El borde y la sombra van afuera y el recorte adentro: así la foto queda a sangre y la sombra no se corta.
    <View
      style={[
        forma,
        destacada
          ? [{ backgroundColor: color.protagonista }, conLuz("trebol"), estilos.destacada]
          : [sombra.tarjeta, { backgroundColor: tema.superficieElevada }],
        onPress ? estiloPulsado({ pressed: pulsada }, reducir) : null,
        style,
      ]}
    >
      <View style={[forma, { overflow: "hidden" }]}>
        {onPress ? (
          <Pressable
            testID={testID}
            onPress={onPress}
            onPressIn={() => setPulsada(true)}
            onPressOut={() => setPulsada(false)}
            accessibilityRole="button"
            accessibilityLabel={nombre}
            style={(e: EstadoPulsable) => [forma, estiloFoco(e, tema, -4)]}
          >
            <Contenido {...props} />
          </Pressable>
        ) : (
          <VistaConEtiqueta testID={testID} accessible={!accion} accessibilityLabel={accion ? undefined : nombre}>
            <Contenido {...props} />
          </VistaConEtiqueta>
        )}
        {accion ? <View style={estilos.accion}>{accion}</View> : null}
      </View>
      {guardar ? (
        enFila ? (
          <View style={estilos.guardarFila}>{guardar}</View>
        ) : (
          // Mismo hueco que la foto, para quedar en su esquina de abajo sin medir nada.
          <View pointerEvents="box-none" style={[estilos.fotoArriba, estilos.guardar]}>
            {guardar}
          </View>
        )
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  destacada: { boxShadow: "0 10px 24px rgba(0,120,70,.16)" },
  fotoFila: { width: ANCHO_FOTO_FILA, minHeight: ANCHO_FOTO_FILA, overflow: "hidden" },
  fotoArriba: { width: "100%", aspectRatio: 16 / 9 },
  sobreFoto: { ...StyleSheet.absoluteFill, justifyContent: "space-between", padding: espacio[3] },
  // Si la fecha y el sello no caben juntos, el sello baja: nunca se corta la fecha.
  arribaFoto: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: espacio[2] },
  abajoFoto: { flexDirection: "row" },
  sellos: { alignItems: "flex-end", marginLeft: "auto", gap: 6, paddingTop: 2, flexShrink: 0 },
  chapa: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 32, paddingHorizontal: espacio[3], flexShrink: 1 },
  cuerpoFila: { flex: 1, minWidth: 0, gap: espacio[2], paddingVertical: espacio[3], paddingHorizontal: espacio[4] },
  tituloFila: { fontSize: 17, lineHeight: 22, letterSpacing: -0.17 },
  precioFila: { fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  cuerpo: { padding: espacio[4] },
  datos: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: espacio[2], rowGap: 2 },
  rifador: { flexDirection: "row", alignItems: "center", gap: espacio[1], marginTop: 2 },
  rifadorFila: { flexWrap: "wrap", columnGap: espacio[2], rowGap: 0 },
  quien: { flexDirection: "row", alignItems: "center", gap: espacio[1], flexShrink: 0, maxWidth: "100%" },
  pie: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: espacio[2] },
  venta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3], marginTop: espacio[3] },
  cifra: { flex: 1, minWidth: 0 },
  precio: { fontSize: 36, lineHeight: 38, letterSpacing: -1.6, maxWidth: "100%" },
  elegir: {
    flexDirection: "row",
    alignItems: "center",
    gap: espacio[2],
    minHeight: 52,
    paddingLeft: 22,
    paddingRight: 18,
    borderRadius: radio.pildora,
  },
  accion: { paddingHorizontal: espacio[4], paddingBottom: espacio[4] },
  guardar: { position: "absolute", top: 0, left: 0, alignItems: "flex-end", justifyContent: "flex-end", padding: espacio[2] },
  guardarFila: { position: "absolute", top: espacio[1], left: ANCHO_FOTO_FILA - medida.areaTactil - espacio[1] },
});
