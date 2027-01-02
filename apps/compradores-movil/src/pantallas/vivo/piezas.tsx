/** Piezas que se repiten antes, durante y después del en vivo. */
import { miles, pesos, seCompraDesde, ventasAbiertas, type PaginaVivo, type Rifa, type RifadorVivo, type RifaVivo } from "@clover/datos-compradores";
import { FotoPremio, InsigniaVerificado, Pressable, useReducirMovimiento, VistaConEtiqueta } from "@clover/ui-movil";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Share, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import { useLugar } from "@/estado/ciudad";
import { useControl } from "@/estado/control";
import { SinTraducir } from "@/idiomas";
import { Avatar, Boton, Icono, ProveedorTema, Texto } from "@/locales";
import { claro, color, espacio, estiloFamilia } from "@/tema";
import { FotoRifa, textoNivel } from "../comun/rifa";
import { useVendeEnSuPais } from "../cuenta/region";
import { useAhora } from "../f2/comun/estado";

export const rutaVivo = (rifaId: string) => `/rifa/${encodeURIComponent(rifaId)}/en-vivo` as const;

/** Tres esquinas redondas y una recta, como en todo Clover. */
export const ganadora = (r: number): ViewStyle => ({ borderTopLeftRadius: r, borderTopRightRadius: 0, borderBottomRightRadius: r, borderBottomLeftRadius: r });
/** La foto llena el marco que la contiene. */
export const LLENA: ViewStyle = { position: "absolute", top: 0, left: 0, width: "100%", height: "100%", aspectRatio: undefined, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomRightRadius: 0, borderBottomLeftRadius: 0 };

/** La franja que no se oculta nunca. El nivel se dice cuando la ficha lo confirma, no antes. */
export function textoLegal(ficha: Rifa | null): string {
  const resto = "+18 · Juega con responsabilidad";
  return ficha ? `${textoNivel(ficha)} · ${resto}` : resto;
}

/** El mismo enlace que en la web: abre la app si la tiene y, si no, la página. */
export const compartirVivo = ({ rifa, rifador }: Pick<PaginaVivo, "rifa" | "rifador">, t: (texto: string) => string) =>
  void Share.share({ message: `${t(`${rifa.nombre}, en vivo con ${rifador.nombre} en Clover:`)} https://goclover.app/rifas/${encodeURIComponent(rifa.id)}/en-vivo` }).catch(() => undefined);

/** La foto del premio o el dibujo de su categoría, que viene en la ficha. */
export function FotoVivo({ rifa, ficha }: { rifa: Pick<RifaVivo, "foto">; ficha: Rifa | null }) {
  if (ficha) return <FotoRifa rifa={ficha} style={LLENA} />;
  return rifa.foto ? <FotoPremio imagen={rifa.foto} style={LLENA} /> : null;
}

const letras = (nombre: string) =>
  nombre
    .split(/\s+/)
    .filter((p) => /^[A-ZÁÉÍÓÚÑÜ]/.test(p) && !p.includes("."))
    .slice(0, 2)
    .map((p) => p[0])
    .join("") || nombre.slice(0, 1).toUpperCase();

/** El rifador va en Pino también sobre el video. */
export function AvatarRifador({ rifador, tamano = 44, enPino }: { rifador: Pick<RifadorVivo, "nombre" | "foto">; tamano?: number; /** Sobre un bloque Pino pasa a Menta. */ enPino?: boolean }) {
  return (
    <ProveedorTema nombre={enPino ? "negativo" : "claro"}>
      <Avatar empresa iniciales={letras(rifador.nombre)} foto={rifador.foto} tamano={tamano} />
    </ProveedorTema>
  );
}

export function Quien({ rifador, apoyo, enPino }: { rifador: RifadorVivo; apoyo?: ReactNode; enPino?: boolean }) {
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 }}>
      <AvatarRifador rifador={rifador} enPino={enPino} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <SinTraducir>
            <Texto numberOfLines={1} accessibilityRole="header" style={[estiloFamilia(700), { flexShrink: 1, fontSize: enPino ? 16 : 15, lineHeight: enPino ? 22 : 19 }]}>
              {rifador.nombre}
            </Texto>
          </SinTraducir>
          {rifador.verificado ? (
            <View style={{ flexShrink: 0 }}>
              <InsigniaVerificado tamano={16} />
            </View>
          ) : null}
        </View>
        {apoyo}
      </View>
    </View>
  );
}

/** Por qué no se puede comprar ahora, con las palabras de la ficha. `null`: sí se puede. */
export function useMotivoSinCompra(rifa: RifaVivo, ficha: Rifa | null): string | null {
  const ahora = useAhora(30_000);
  const { control } = useControl();
  const { ciudad } = useLugar();
  const vendeEnSuPais = useVendeEnSuPais();
  if (!rifa.enVenta || (ficha && (ficha.estado !== "en_venta" || !ventasAbiertas(ficha.cierreVentas, ahora)))) return "Ventas cerradas";
  if (rifa.disponibles <= 0) return "Se acabaron los boletos";
  if (!vendeEnSuPais) return "Solo se vende en Colombia";
  // La ciudad que alguien escogió para mirar no dice dónde está: eso se confirma al pagar.
  if (ficha?.lugar && ciudad && ciudad.origen !== "elegida" && seCompraDesde(ficha.lugar, ciudad.municipio) === false) return `Desde ${ciudad.nombre} no la puedes comprar`;
  if (control && control.estado !== "libre") return control.estado === "pausa" ? "Estás en pausa" : "Autoexclusión activa";
  return ficha?.ventasSuspendidas ? "Ventas en pausa" : null;
}

/** El premio, el precio y lo que se puede hacer con la rifa. */
export function TarjetaPremio({ rifa, ficha, children }: { rifa: RifaVivo; ficha: Rifa | null; children: ReactNode }) {
  const { width } = useWindowDimensions();
  return (
    <ProveedorTema nombre="claro">
      <View style={[{ flexDirection: "row", alignItems: "center", gap: espacio[3], paddingVertical: 10, paddingHorizontal: espacio[3], backgroundColor: claro.superficieElevada }, ganadora(20)]}>
        {/* En un celular angosto manda el precio. */}
        {width >= 360 ? (
          <View style={[{ width: 52, height: 52, overflow: "hidden" }, ganadora(12)]}>
            <FotoVivo rifa={rifa} ficha={ficha} />
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <SinTraducir>
            <Texto nivel="pieFuerte" numberOfLines={1}>
              {rifa.nombre}
            </Texto>
          </SinTraducir>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 4 }}>
            <Texto style={[estiloFamilia(800, "marca"), { fontSize: 18, lineHeight: 24, letterSpacing: -0.54 }]}>{pesos(rifa.precioBoleto, ficha?.moneda)}</Texto>
            <Texto style={[estiloFamilia(500), { fontSize: 13, lineHeight: 18 }]}>por boleto</Texto>
          </View>
        </View>
        {children}
      </View>
    </ProveedorTema>
  );
}

/** Vuelve a la rifa que quedó debajo; si no hay, la pone en lugar de esta. Abrirla encima dejaría «atrás» dando vueltas. */
export function VerLaRifa({ rifaId, principal }: { rifaId: string; principal: boolean }) {
  return (
    <Boton compacto variante={principal ? "compra" : "secundario"} onPress={() => router.dismissTo(`/rifa/${encodeURIComponent(rifaId)}`)}>
      Ver la rifa
    </Boton>
  );
}

const CHIP: ViewStyle = { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28, paddingHorizontal: 11, borderRadius: 14 };
const LETRA_CHIP = [estiloFamilia(700), { fontSize: 13, lineHeight: 17 }];

/** «En vivo» con el punto, sobre el video o una foto. */
export function ChipVivo() {
  return (
    <View style={[CHIP, { backgroundColor: color.protagonista }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.sobreProtagonista }} />
      <Texto style={[LETRA_CHIP, { color: color.sobreProtagonista }]}>En vivo</Texto>
    </View>
  );
}

export function ChipOscuro({ children }: { children: string }) {
  return (
    <View style={[CHIP, { backgroundColor: "rgba(0,0,0,0.72)" }]} accessibilityLiveRegion="polite">
      <Texto style={[LETRA_CHIP, { color: color.lienzo }]}>{children}</Texto>
    </View>
  );
}

export function ChipViendo({ cuantos }: { cuantos: number }) {
  return (
    <VistaConEtiqueta accessible accessibilityLabel={`${miles(cuantos)} viendo`} style={[CHIP, { backgroundColor: "rgba(0,0,0,0.72)" }]}>
      <Icono nombre="ojo" tamano={16} color={color.lienzo} />
      <Texto style={[LETRA_CHIP, { color: color.lienzo }]}>{miles(cuantos)}</Texto>
    </VistaConEtiqueta>
  );
}

/** Botón redondo sobre el video. Con `texto`, el rótulo va debajo y también se toca. */
export function Redondo({ etiqueta, texto, activo, onPress, children, style }: { etiqueta: string; texto?: string; activo?: boolean; onPress: () => void; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reducir = useReducirMovimiento();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={activo === undefined ? undefined : { selected: activo }}
      style={({ pressed }) => [{ alignItems: "center", gap: 4, minWidth: 48, opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed && !reducir ? 0.96 : 1 }] }, style]}
    >
      <View style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: 24, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)", backgroundColor: "rgba(12,18,16,0.72)" }}>{children}</View>
      {texto ? (
        <Texto style={[estiloFamilia(700), SOMBRA_LETRA, { fontSize: 12, lineHeight: 16, color: color.lienzo }]} numberOfLines={1}>
          {texto}
        </Texto>
      ) : null}
    </Pressable>
  );
}

/** Para que el texto suelto se lea sobre cualquier imagen. */
export const SOMBRA_LETRA = { textShadowColor: "rgba(0,0,0,0.6)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 } as const;
