/**
 * R8 · Números y precio. Simulador en vivo con `simular()` del paquete y los porcentajes de
 * `repo.obtenerReglas()` (cada uno con su chip «Regla legal» o «Supuesto»). La cantidad de
 * boletos sale del catálogo de tamaños (`reglas.tamanos`); los «por validar» solo en ensayo.
 * Si no cumple el premio mínimo, «Siguiente» queda deshabilitado. Gastos de administración e
 * impuesto de timbre (Coljuegos 2025, A-21) solo aparecen si las reglas traen su porcentaje.
 *
 * Variantes: normal, teclado, calculando, incumple, incumple-cantidad, hoja-calculo, vacio,
 * cero, poliza-propia.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Keyboard, View, type TextInputInstance } from "react-native";
import {
  NOTA_POR_VALIDAR,
  agruparMiles,
  buscarTamano,
  formatearCantidad,
  formatearPesos,
  tamanosDisponibles,
  validarPrecio,
} from "@clover/datos-rifadores";
import { configuracion } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Campo, Cargando, Segmentado, Texto } from "@/locales";
import { espacio } from "@/tema";
import { Encabezado, Enlace, MarcoPaso } from "@/flujos/f5/componentes";
import { ayudaCantidad, ayudaPrecio, cuentasR8 } from "@/flujos/f5/cuentas";
import { BarraResultado, CuentasR8Vista, HojaCalculo } from "@/flujos/f5/Simulador";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";

export default function Numeros() {
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, cambiar, guardar } = useBorrador();
  const campo = useRef<TextInputInstance | null>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [errorVacio, setErrorVacio] = useState<string | null>(null);
  const [hoja, setHoja] = useState<null | "todo" | "parcial">(null);
  const [enfocado, setEnfocado] = useState(false);
  const [calculandoForzado, setCalculandoForzado] = useState(false);

  useSembrar(variante, ({ ejemplo }) => {
    switch (variante) {
      case "incumple":
        ejemplo({ precio: 90_000 });
        return setTexto("90.000");
      case "incumple-cantidad":
        ejemplo({ boletos: 10_000, precio: 80_000 });
        return setTexto("80.000");
      case "vacio":
        ejemplo({ precio: undefined });
        setTexto("");
        return setErrorVacio("Escribe el precio del boleto.");
      case "cero":
        ejemplo({ precio: undefined });
        return setTexto("0");
      case "poliza-propia":
        ejemplo({ poliza: { modo: "propia", valorAsegurado: 32_000_000, costo: 0, vigente: true } });
        return setTexto("80.000");
      case "hoja-calculo":
        ejemplo();
        setTexto("80.000");
        return setHoja("parcial");
      case "teclado":
        ejemplo();
        setTexto("80.000");
        setTimeout(() => campo.current?.focus(), 400);
        return;
      case "calculando":
        ejemplo();
        setTexto("80.000");
        return setCalculandoForzado(true);
      default:
        ejemplo();
        setTexto("80.000");
    }
  });

  const tamanos = useMemo(() => (reglas ? tamanosDisponibles(reglas.tamanos, configuracion.ensayo) : []), [reglas]);
  const porDefecto = tamanos.find((t) => t.boletos === 1000) ?? tamanos[0];

  const boletos = borrador?.boletos ?? porDefecto?.boletos ?? 0;
  const precio = borrador?.precio;
  const valorPremio = borrador?.premio.valor;
  const polizaPropia = borrador?.poliza?.modo === "propia";
  const c = useMemo(
    () => (reglas ? cuentasR8({ boletos, precio, valorPremio, polizaPropia, reglas }) : null),
    [boletos, precio, valorPremio, polizaPropia, reglas],
  );

  // Anuncio educado de las cuentas al terminar de escribir (no depende de ver la pantalla).
  useEffect(() => {
    if (!c?.anuncio) return;
    const t = setTimeout(() => AccessibilityInfo.announceForAccessibility(c.anuncio), 800);
    return () => clearTimeout(t);
  }, [c?.anuncio]);

  if (!borrador || !reglas || !c) {
    return (
      <MarcoPaso paso={2}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const tamano = buscarTamano(boletos, reglas.tamanos);
  const textoPrecio = texto ?? (precio ? agruparMiles(precio) : "");
  const numero = Number(textoPrecio.replace(/\D/g, ""));
  const errorCero = textoPrecio !== "" && numero === 0 ? `El precio debe ser mayor que ${formatearPesos(0)}.` : null;
  const errorMultiplo = numero > 0 ? validarPrecio(numero) : null;
  const errorPrecio = c.errorPrecio ?? errorCero ?? errorMultiplo ?? errorVacio;
  const incumple = c.listas && !c.cumple;

  const cambiarPrecio = (t: string) => {
    const n = Number(t.replace(/\D/g, ""));
    setTexto(t.replace(/\D/g, "") === "" ? "" : agruparMiles(n));
    setErrorVacio(null);
    cambiar({ precio: n > 0 ? n : undefined });
  };

  const siguiente = () => {
    if (!precio) {
      setErrorVacio(textoPrecio === "" ? "Escribe el precio del boleto." : null);
      return campo.current?.focus();
    }
    if (errorPrecio || incumple) return;
    cambiar({ paso: Math.max(borrador.paso, 3), boletos });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/sorteo");
  };

  const barra = enfocado ? (
    <BarraResultado c={c} reglas={reglas} onListo={() => Keyboard.dismiss()} />
  ) : undefined;

  return (
    <MarcoPaso
      paso={2}
      barra={barra}
      siguiente={{
        texto: desde === "resumen" ? "Volver al resumen" : "Siguiente",
        onPress: siguiente,
        deshabilitado: incumple || Boolean(errorCero),
        ...(incumple ? { nota: "Ajusta el precio o la cantidad para seguir." } : {}),
      }}
    >
      <Encabezado titulo="Números y precio" bajada="Elige cuántos boletos y a qué precio. Las cuentas cambian al instante." />

      <View style={{ gap: espacio[2] }}>
        <Texto nivel="pie">Cantidad de boletos</Texto>
        <Segmentado
          etiqueta="Cantidad de boletos"
          valor={String(boletos)}
          onCambiar={(v) => cambiar({ boletos: Number(v) })}
          opciones={tamanos.map((t) => ({ valor: String(t.boletos), texto: formatearCantidad(t.boletos) }))}
        />
        {tamano ? (
          <Texto nivel="pie" tono="secundario">
            {ayudaCantidad(tamano)}
          </Texto>
        ) : null}
        {tamano?.estado === "por validar" ? (
          <Texto nivel="pie" accessibilityLiveRegion="polite">
            {NOTA_POR_VALIDAR}
          </Texto>
        ) : null}
      </View>

      <View style={{ gap: espacio[2] }}>
        <Campo
          ref={campo}
          etiqueta="Precio del boleto"
          prefijo="$"
          mono
          keyboardType="number-pad"
          inputMode="numeric"
          returnKeyType="done"
          value={textoPrecio}
          onChangeText={cambiarPrecio}
          onFocus={() => setEnfocado(true)}
          onBlur={() => setEnfocado(false)}
          error={errorPrecio}
        />
        <Texto nivel="pie" tono="secundario">
          {ayudaPrecio(valorPremio, boletos, reglas.porcentajes)}
        </Texto>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
        <Texto>
          Tu premio: <Texto mono>{valorPremio ? formatearPesos(valorPremio) : "—"}</Texto>
        </Texto>
        <Enlace
          texto="Cambiar"
          etiqueta="Cambiar el valor del premio"
          onPress={() => router.push({ pathname: "/crear-rifa/premio", params: { foco: "valor", desde: "numeros" } })}
        />
      </View>

      <CuentasR8Vista c={c} reglas={reglas} calculando={calculandoForzado} onVerCalculo={() => setHoja("todo")} />

      {hoja ? <HojaCalculo visible onCerrar={() => setHoja(null)} c={c} inicial={hoja} /> : null}
    </MarcoPaso>
  );
}
