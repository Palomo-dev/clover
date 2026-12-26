/** Piezas de «Tu control»: la barra del límite, la cifra que se escribe, las frases con una parte en negrita y la línea de ayuda. */
import { ErrorDatos, leerMonto, lineaDeAyuda, pesos, vaCerca, type LimiteGasto, type TuControl } from "@clover/datos-compradores";
import { Icono as IconoBase, tamanoQueCabe, useAlEnfocar, useTeclaListo } from "@clover/ui-movil";
import { router, useFocusEffect } from "expo-router";
import { Fragment, useCallback, useRef, useState, type ComponentRef, type ComponentType, type ReactNode } from "react";
import { Linking, Pressable, TextInput, View } from "react-native";
import { useApp } from "@/estado/app";
import { useControl } from "@/estado/control";
import { Traducida, useIdioma } from "@/idiomas";
import { localizar } from "@/idiomas/traductor";
import { Boton, Chip, Fila, FilaChips, Grupo, Icono, Seccion, Tarjeta, Texto, useTema, type PropsTexto } from "@/locales";
import { color, espacio, esquina, estiloFamilia, fuerte as negrita, radio } from "@/tema";
import { ConSesion, Esperando, Fallo, MarcoCuenta, NoCargo } from "../cuenta/piezas";
import { pegarPesos } from "../cuenta/textos";

export const RUTA = "/perfil/control";

/* ---------- Marco ---------- */

/** Pide cuenta y «Tu control»; vuelve a pedirlo cada vez que la pantalla queda a la vista. */
export function conControl(Contenido: ComponentType<{ control: TuControl }>, titulo: string) {
  function Cargado() {
    const { control, error, recargar } = useControl();
    const [intentando, setIntentando] = useState(false);
    useFocusEffect(
      useCallback(() => {
        void recargar();
      }, [recargar]),
    );
    if (control) return <Contenido control={control} />;
    return (
      <MarcoCuenta titulo={titulo} testID="control-carga">
        {error && !intentando ? (
          <NoCargo
            titulo="No pudimos cargar tu control"
            texto="Revisa tu conexión. Si tienes un límite, sigue rigiendo."
            onReintentar={() => {
              setIntentando(true);
              void recargar().finally(() => setIntentando(false));
            }}
          />
        ) : (
          <Esperando etiqueta="Cargando tu control" altos={[150, 150, 56, 200]} />
        )}
      </MarcoCuenta>
    );
  }
  return function RutaControl() {
    return (
      <Traducida>
        <ConSesion texto="Ingresa para ver tus límites y tus pausas.">
          <Cargado />
        </ConSesion>
      </Traducida>
    );
  };
}

/** Lo que cambia algo: guarda la respuesta para toda la app y, si falla, dice por qué. */
export function useAccion() {
  const { poner } = useControl();
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  /** El servidor explicó por qué no; si no, fue la conexión o un daño nuestro. */
  const [rechazo, setRechazo] = useState(false);
  const enCurso = useRef(false);
  const hacer = useCallback(
    async <T extends TuControl>(pedir: () => Promise<T>): Promise<T | null> => {
      if (enCurso.current) return null;
      enCurso.current = true;
      setOcupado(true);
      setFallo(null);
      try {
        const r = await pedir();
        poner(r);
        return r;
      } catch (e) {
        const explicado = e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.codigo !== "desconocido" && Boolean(e.message);
        setRechazo(explicado);
        setFallo(explicado ? (e as ErrorDatos).message : "No quedó guardado. Revisa tu conexión e intenta de nuevo.");
        return null;
      } finally {
        enCurso.current = false;
        setOcupado(false);
      }
    },
    [poner],
  );
  return { ocupado, fallo, rechazo, hacer, olvidarFallo: useCallback(() => setFallo(null), []) };
}

/** El fallo de una acción, si hubo. */
export const SiFalla = ({ children }: { children: string | null }) => (children ? <Fallo>{children}</Fallo> : null);

/* ---------- Textos ---------- */

/** Una frase con una parte en negrita. Se traduce entera y después se busca la parte. */
export function Frase({ children, fuerte, ...resto }: { children: string; fuerte: string } & Omit<PropsTexto, "children">) {
  const { t, idioma } = useIdioma();
  const toda = pegarPesos(t(children));
  const parte = pegarPesos(idioma === "es" ? fuerte : localizar(fuerte, idioma));
  const i = toda.indexOf(parte);
  if (i < 0) return <Texto {...resto}>{toda}</Texto>;
  return (
    <Texto {...resto}>
      <Fragment>{toda.slice(0, i)}</Fragment>
      <Texto {...resto} style={[resto.style, negrita]}>
        {parte}
      </Texto>
      <Fragment>{toda.slice(i + parte.length)}</Fragment>
    </Texto>
  );
}

/* ---------- Barra ---------- */

/** Cuánto va del límite. Desde el 80 % avisa en ámbar. */
export function BarraGasto({ porcentaje, etiqueta }: { porcentaje: number; etiqueta: string }) {
  const tema = useTema();
  const { t } = useIdioma();
  const v = Math.max(0, Math.min(100, porcentaje));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t(etiqueta)} accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }} style={{ height: 8, borderRadius: radio.pildora, overflow: "hidden", backgroundColor: tema.superficieHundida }}>
      <View style={{ width: `${v}%`, height: 8, borderRadius: radio.pildora, backgroundColor: vaCerca({ porcentaje: v }) ? color.reserva : color.estructura }} />
    </View>
  );
}
export const llevas = (l: Pick<LimiteGasto, "lleva" | "valor" | "moneda">): string => `Llevas ${pesos(l.lleva, l.moneda)} de ${pesos(l.valor, l.moneda)}`;

/* ---------- La cifra que se escribe ---------- */

const TOPE = 56;

/** El valor en grande, para escribir encima. La raya se pone roja si no cuadra. */
export function CampoMonto({ valor, moneda, onCambio, error, etiqueta }: { valor: number; moneda: string; onCambio: (v: number) => void; error?: string | null; etiqueta: string }) {
  const tema = useTema();
  const { t } = useIdioma();
  const [ancho, setAncho] = useState(0);
  const campo = useRef<ComponentRef<typeof TextInput>>(null);
  const alEnfocar = useAlEnfocar();
  const teclaListo = useTeclaListo({ inputMode: "numeric" });
  const texto = pegarPesos(pesos(valor, moneda));
  const t0 = tamanoQueCabe(texto, ancho, TOPE, -0.04);
  return (
    <View style={{ gap: espacio[2] }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], borderBottomWidth: 3, borderBottomColor: error ? color.alerta : tema.texto, paddingBottom: espacio[1] }}>
        <View style={{ flex: 1 }} onLayout={(e) => setAncho(Math.floor(e.nativeEvent.layout.width) - 4)}>
          <TextInput
            ref={campo}
            value={valor > 0 ? texto : ""}
            placeholder={texto}
            placeholderTextColor={tema.textoDeshabilitado}
            onChangeText={(v) => onCambio(leerMonto(v))}
            keyboardType="number-pad"
            inputMode="numeric"
            {...teclaListo}
            onFocus={() => alEnfocar(true)}
            onBlur={() => alEnfocar(false)}
            accessibilityLabel={t(etiqueta)}
            maxFontSizeMultiplier={1}
            style={[estiloFamilia(800, "marca"), { padding: 0, margin: 0, height: 68, fontSize: t0, letterSpacing: t0 * -0.04, color: tema.texto }, SIN_CONTORNO]}
          />
        </View>
        {valor > 0 ? (
          <Pressable
            onPress={() => {
              onCambio(0);
              campo.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel={t("Borrar el valor")}
            hitSlop={8}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: tema.superficieHundida }}
          >
            <Icono nombre="cerrar" tamano={20} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Fallo>{pegarPesos(error)}</Fallo> : null}
    </View>
  );
}
/** En la web la raya de abajo ya dice dónde se escribe. */
const SIN_CONTORNO = { outlineStyle: "none" } as object;

/** Los valores rápidos de ese país. Ninguno viene elegido. */
export function Rapidos({ valores, valor, moneda, onElegir }: { valores: number[]; valor: number; moneda: string; onElegir: (v: number) => void }) {
  return (
    <FilaChips>
      {valores.map((v) => (
        <Chip key={v} activo={v === valor} onPress={() => onElegir(v)}>
          {pegarPesos(pesos(v, moneda))}
        </Chip>
      ))}
    </FilaChips>
  );
}

/* ---------- Bloques que se repiten ---------- */

/** Nota Menta con una parte en negrita. */
export function NotaFuerte({ icono = "reloj", children, fuerte }: { icono?: "reloj" | "info" | "boleto" | "verificado"; children: string; fuerte: string }) {
  return (
    <View style={[{ flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: color.energia }, esquina.chica]}>
      <IconoBase nombre={icono} tamano={20} color={color.sobreEnergia} />
      <Frase nivel="pie" fuerte={fuerte} style={{ flex: 1, color: color.sobreEnergia }}>
        {children}
      </Frase>
    </View>
  );
}

/** Marca la línea de ayuda del país. Donde no hay teléfono, dice el número. */
export function useLlamar(numero: string) {
  const { avisar } = useApp();
  const linea = lineaDeAyuda(numero);
  return () => void Linking.openURL(linea.marcar).catch(() => avisar(`Marca ${numero} desde tu teléfono.`));
}

/** La línea de ayuda con su botón, siempre a la mano. */
export function TarjetaLinea({ numero, detalle }: { numero: string; detalle?: string }) {
  const llamar = useLlamar(numero);
  const linea = lineaDeAyuda(numero);
  return (
    <Tarjeta>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <View style={{ flex: 1, gap: 1 }}>
          <Texto nivel="h3">{linea.nombre}</Texto>
          <Texto nivel="pie" tono="2">
            {detalle ?? linea.corto}
          </Texto>
        </View>
        <Boton compacto etiqueta={`Llamar a la ${linea.nombre}`} onPress={llamar}>
          Llamar
        </Boton>
      </View>
    </Tarjeta>
  );
}

/** Pausa, autoexclusión y con quién hablar. */
export function SiNecesitasParar({ control, pausas }: { control: TuControl; pausas: string }) {
  const linea = lineaDeAyuda(control.lineaAyuda);
  return (
    <Seccion titulo="Si necesitas parar">
      <Grupo>
        <Fila icono="pausa" titulo="Tomar una pausa" detalle={pausas} onPress={() => router.push(`${RUTA}/pausa`)} />
        <Fila icono="bloquear" titulo="Autoexclusión" detalle="6 meses o más sin poder comprar" onPress={() => router.push(`${RUTA}/autoexclusion`)} />
        <Fila icono="mensajes" titulo="Hablar con alguien" detalle={`${linea.nombre}, ${linea.corto.toLowerCase()}`} onPress={() => router.push(`${RUTA}/ayuda`)} linea={false} />
      </Grupo>
    </Seccion>
  );
}

/** Filas para leer, sin flecha: qué pasa si sigue. */
export function Puntos({ puntos, children }: { puntos: { icono: Parameters<typeof Fila>[0]["icono"]; titulo: string; detalle?: string }[]; children?: ReactNode }) {
  return (
    <Grupo>
      {puntos.map((p, i) => (
        <Fila key={p.titulo} icono={p.icono} titulo={pegarPesos(p.titulo)} detalle={p.detalle ? pegarPesos(p.detalle) : undefined} linea={i < puntos.length - 1 || Boolean(children)} />
      ))}
      {children}
    </Grupo>
  );
}
