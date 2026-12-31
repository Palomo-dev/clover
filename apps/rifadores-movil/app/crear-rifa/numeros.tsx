/**
 * R8 · Números y precio. Simulador en vivo con `simular()` del paquete y los porcentajes de
 * `repo.obtenerReglas()` (en «Cómo se calcula» cada uno dice si es regla legal o supuesto). La cantidad de
 * boletos sale del catálogo de tamaños (`reglas.tamanos`); los «por validar» solo en ensayo.
 * Si no cumple el premio mínimo, el dock dice cuánto falta y ofrece «Ajustar». Gastos de administración e
 * impuesto de timbre (Coljuegos 2025, A-21) solo aparecen si las reglas traen su porcentaje.
 *
 * En un combo, la regla se cumple con la suma: si falta, «Cómo lo arreglas» propone tres salidas. Con boletos baratos se
 * puede poner una compra mínima.
 *
 * Variantes: combo, combo-corto, minimo, minimo-elegir, minimo-otra, minimo-tope, minimo-puesto, minimo-no-aplica, normal, teclado, calculando, incumple, incumple-cantidad, hoja-calculo, vacio,
 * cero, poliza-propia.
 */
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View, type TextInputInstance } from "react-native";
import { Pressable, VistaConEtiqueta, TextInput } from "@clover/ui-movil";
import {
  NOTA_POR_VALIDAR,
  agruparMiles,
  arreglosCombo,
  buscarTamano,
  formatearCantidad,
  errorMinimo,
  formatearPesos,
  formatearPorcentaje,
  maximoMinimo,
  precioTopeMinima,
  tamanosDisponibles,
  topesCombo,
  topesMinima,
  validarPrecio,
} from "@clover/datos-rifadores";
import { configuracion } from "@/datos/repositorio";
import { useBorrador } from "@/estado/borrador";
import { Bloque, Boton, Cargando, DockConCifra, Enlace, Fila, Lista, Texto } from "@/locales";
import { claro, color, esquina, espacio, estilosTexto, sombra } from "@/tema";
import { Encabezado, ErrorCampo, MarcoPaso, sinCortar } from "@/flujos/f5/componentes";
import { ayudaCantidad, ayudaPrecio, cuentasDe, errorCantidad } from "@/flujos/f5/cuentas";
import { BarraResultado, CuentasR8Vista, HojaCalculo } from "@/flujos/f5/Simulador";
import { FilaMinima, HojaMinima } from "@/flujos/f5/minima";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { FilaSuma } from "@/flujos/combo/piezas";
import { comboEjemplo } from "@/flujos/combo/ejemplo";

export default function Numeros() {
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, cambiar, guardar } = useBorrador();
  const campo = useRef<TextInputInstance | null>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [errorVacio, setErrorVacio] = useState<string | null>(null);
  const [hoja, setHoja] = useState<null | "todo" | "parcial">(null);
  const [enfocado, setEnfocado] = useState(false);
  const [calculandoForzado, setCalculandoForzado] = useState(false);
  /** Lo último que cambió: el error habla de eso. */
  const [porCantidad, setPorCantidad] = useState(false);
  const [minimaAbierta, setMinimaAbierta] = useState(/^minimo-(elegir|otra|tope|no-aplica)$/.test(variante ?? ""));

  useSembrar(variante, ({ ejemplo }) => {
    if (/^minimo/.test(variante ?? "")) {
      // Con el boleto de $ 80.000 la compra mínima no aplica; con 10.000 boletos de $ 5.000, sí.
      if (variante === "minimo-no-aplica") return ejemplo();
      return ejemplo({ boletos: 10_000, precio: 5_000, compraMinima: { cantidad: variante === "minimo" ? 1 : 5 } });
    }
    switch (variante) {
      case "combo":
      case "combo-corto":
        ejemplo({ ...comboEjemplo("corto"), boletos: 10_000, precio: variante === "combo" ? 50_000 : 90_000 });
        return;
      case "incumple":
        ejemplo({ precio: 120_000 });
        return setTexto("120.000");
      case "incumple-cantidad":
        ejemplo({ boletos: 10_000, precio: 80_000 });
        setPorCantidad(true);
        return setTexto("80.000");
      case "vacio":
        ejemplo({ precio: undefined });
        return setTexto("");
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
  const combo = borrador?.combo;
  const que = combo ? "combo" : "premio";
  const c = useMemo(() => (reglas && borrador ? cuentasDe(borrador, boletos, reglas) : null), [boletos, borrador, reglas]);

  // Anuncio educado de las cuentas al terminar de escribir (no depende de ver la pantalla).
  useEffect(() => {
    if (!c?.anuncio) return;
    const t = setTimeout(() => AccessibilityInfo.announceForAccessibility(c.anuncio), 800);
    return () => clearTimeout(t);
  }, [c?.anuncio]);

  if (!borrador || !reglas || !c) {
    return (
      <MarcoPaso paso="numeros">
        <Cargando />
      </MarcoPaso>
    );
  }

  const tamano = buscarTamano(boletos, reglas.tamanos);
  const textoPrecio = texto ?? (precio ? agruparMiles(precio) : "");
  const numero = Number(textoPrecio.replace(/\D/g, ""));
  const errorCero = textoPrecio !== "" && numero === 0 ? "Escribe un precio mayor que cero, en múltiplos de $\u00a0100." : null;
  const errorMultiplo = numero > 0 ? validarPrecio(numero) : null;
  const incumple = c.listas && !c.cumple;
  const errorRegla = incumple && valorPremio && porCantidad ? errorCantidad(valorPremio, boletos, reglas.porcentajes, que) : c.errorPrecio;
  const errorPrecio = errorRegla ?? errorCero ?? errorMultiplo ?? errorVacio;

  const cambiarPrecio = (t: string) => {
    const n = Number(t.replace(/\D/g, ""));
    setTexto(t.replace(/\D/g, "") === "" ? "" : agruparMiles(n));
    setErrorVacio(null);
    setPorCantidad(false);
    cambiar({ precio: n > 0 ? n : undefined });
  };

  const cambiarCantidad = (n: number) => {
    setPorCantidad(true);
    cambiar({ boletos: n });
  };

  const irAlPremio = () => router.push({ pathname: "/crear-rifa/premio", params: combo ? { desde: "numeros" } : { foco: "valor", desde: "numeros" } });

  // ---- Compra mínima
  const topes = topesMinima(reglas);
  const minimo = borrador.compraMinima?.cantidad ?? 1;
  const conMinima = maximoMinimo(precio, topes) >= 2;
  // Con un boleto caro el mínimo ya no aplica: se quita al seguir. Si aplica pero se pasa, hay que elegir otro.
  const errorMinima = minimo > 1 && precio && conMinima ? errorMinimo(minimo, precio, topes) : null;

  // ---- Un combo que no alcanza
  const arreglos =
    combo && incumple && precio && valorPremio
      ? arreglosCombo({
          suma: valorPremio,
          premios: combo.premios.length,
          maximo: topesCombo(reglas, combo).maximo,
          boletos,
          precio,
          minimoPct: reglas.porcentajes.premioMinimo.valor,
          tamanos: tamanos.map((t) => ({ boletos: t.boletos, texto: formatearCantidad(t.boletos) })),
        })
      : [];

  const siguiente = () => {
    if (!precio) {
      setErrorVacio(textoPrecio === "" ? "Escribe el precio del boleto." : null);
      return campo.current?.focus();
    }
    if (!valorPremio) return irAlPremio();
    if (errorPrecio || incumple) return;
    if (errorMinima) return setMinimaAbierta(true);
    cambiar({ paso: Math.max(borrador.paso, 3), boletos, ...(minimo > 1 && !conMinima ? { compraMinima: { cantidad: 1 } } : {}) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/donde");
  };

  const textoSiguiente = desde === "resumen" ? "Volver al resumen" : "Siguiente";
  const barra = enfocado ? (
    <BarraResultado c={c} reglas={reglas} onListo={() => Keyboard.dismiss()} />
  ) : incumple ? (
    <DockConCifra cifra={c.falta} detalle="Te falta para seguir">
      <Boton texto="Ajustar" etiqueta="Ajustar el precio" onPress={() => campo.current?.focus()} style={{ minWidth: 140 }} />
    </DockConCifra>
  ) : c.listas ? (
    <DockConCifra cifra={calculandoForzado ? "Calculando…" : reglas.porcentajes.sinPagoPrevio ? c.todo.teQuedan : c.adelanto} detalle={reglas.porcentajes.sinPagoPrevio ? "Te quedan si vendes todo" : "Pagas ahora"}>
      <Boton variante="compra" texto={textoSiguiente} onPress={siguiente} style={{ minWidth: 168 }} />
    </DockConCifra>
  ) : undefined;

  return (
    <MarcoPaso paso="numeros" barra={barra} siguiente={{ texto: textoSiguiente, onPress: siguiente }}>
      <Encabezado titulo="Números y precio" bajada={combo ? `La regla del ${formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)} se cumple con la suma del combo.` : "Las cuentas cambian al instante."} />
      {combo ? (
        <FilaSuma
          plan={combo}
          derecha={
            <Enlace etiqueta="Cambiar los premios" onPress={irAlPremio}>
              Cambiar
            </Enlace>
          }
        />
      ) : null}

      <View style={{ gap: 10 }}>
        <Texto nivel="h3">Cantidad de boletos</Texto>
        <VistaConEtiqueta style={{ flexDirection: "row", gap: espacio[2] }} accessibilityRole="radiogroup" accessibilityLabel="Cantidad de boletos">
          {tamanos.map((t) => {
            const activa = t.boletos === boletos;
            return (
              <Pressable
                key={t.boletos}
                onPress={() => cambiarCantidad(t.boletos)}
                accessibilityRole="radio"
                accessibilityLabel={formatearCantidad(t.boletos)}
                accessibilityState={{ checked: activa }}
                style={[estilos.cantidad, activa ? { backgroundColor: claro.accion } : sombra.tarjeta]}
              >
                <Texto nivel="dato" tono={activa ? "sobreTinta" : "primario"}>
                  {formatearCantidad(t.boletos)}
                </Texto>
              </Pressable>
            );
          })}
        </VistaConEtiqueta>
        {tamano ? (
          <Texto nivel="rotulo" tono="secundario">
            {ayudaCantidad(tamano)}
          </Texto>
        ) : null}
        {tamano?.estado === "por validar" ? (
          <Texto nivel="rotulo" accessibilityLiveRegion="polite">
            {NOTA_POR_VALIDAR}
          </Texto>
        ) : null}
      </View>

      <View style={{ gap: 10 }}>
        <Texto nivel="h3">Precio del boleto</Texto>
        <Pressable
          onPress={() => campo.current?.focus()}
          accessible={false}
          style={[estilos.precio, errorPrecio ? { borderColor: color.alerta, borderWidth: 2 } : enfocado ? { borderColor: claro.accion, borderWidth: 2 } : null]}
        >
          <Texto style={[estilos.cifra, { color: claro.textoTerciario }]}>$</Texto>
          <TextInput
            ref={campo}
            accessibilityLabel="Precio del boleto"
            accessibilityHint={errorPrecio ?? undefined}
            aria-invalid={Boolean(errorPrecio)}
            keyboardType="number-pad"
            inputMode="numeric"
            returnKeyType="done"
            placeholder="0"
            placeholderTextColor={claro.textoTerciario}
            value={textoPrecio}
            onChangeText={cambiarPrecio}
            onFocus={() => setEnfocado(true)}
            onBlur={() => setEnfocado(false)}
            maxFontSizeMultiplier={1.2}
            style={[estilos.cifra, estilos.entrada]}
          />
        </Pressable>
        {errorPrecio ? (
          <ErrorCampo texto={errorPrecio} />
        ) : (
          <Texto nivel="rotulo" tono="secundario">
            {ayudaPrecio(valorPremio, boletos, reglas.porcentajes, que)}
          </Texto>
        )}
      </View>

      {valorPremio && !combo ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: espacio[3] }}>
          <Texto nivel="cuerpoFuerte">
            Tu premio: <Texto mono>{formatearPesos(valorPremio)}</Texto>
          </Texto>
          <Enlace etiqueta="Cambiar el valor del premio" onPress={irAlPremio}>
            Cambiar
          </Enlace>
        </View>
      ) : null}

      {!valorPremio ? (
        <Bloque tono="menta" style={{ padding: 20 }}>
          <Texto nivel="h2" tono="verde">
            Escribe el valor de tu premio para ver tus cuentas
          </Texto>
          <Boton compacto texto="Ir al premio" onPress={irAlPremio} style={{ alignSelf: "flex-start" }} />
        </Bloque>
      ) : !precio ? (
        <Bloque tono="menta" style={{ padding: 20, gap: espacio[2] }}>
          <Texto nivel="h2" tono="verde">
            Escribe el precio para ver tus cuentas
          </Texto>
          <Texto nivel="pie" tono="verde">
            Te decimos cuánto pagas ahora y cuánto te queda.
          </Texto>
        </Bloque>
      ) : (
        <CuentasR8Vista
          c={c}
          reglas={reglas}
          valorPremio={valorPremio}
          calculando={calculandoForzado}
          onVerCalculo={setHoja}
          combo={Boolean(combo)}
          bajoRegla={
            arreglos.length ? (
              <View style={{ gap: espacio[3] }}>
                <Texto nivel="h2">Cómo lo arreglas</Texto>
                <Lista>
                  {arreglos.map((x) => (
                    <Fila
                      key={x.clave}
                      icono={x.clave === "precio" ? "etiqueta" : x.clave === "premio" ? "mas" : "boleto"}
                      titulo={sinCortar(x.titulo)}
                      detalle={sinCortar(x.detalle)}
                      onPress={() => {
                        if (x.clave === "premio") return irAlPremio();
                        setTexto(null);
                        cambiar(x.clave === "precio" ? { precio: x.valor } : { boletos: x.valor });
                      }}
                    />
                  ))}
                </Lista>
              </View>
            ) : c.cumple ? (
              <View style={{ gap: espacio[2] }}>
                <FilaMinima
                  cantidad={conMinima ? minimo : 1}
                  precio={precio}
                  detalle={conMinima ? undefined : `Se activa con boletos de hasta ${formatearPesos(precioTopeMinima(topes))}`}
                  mal={errorMinima}
                  onPress={() => setMinimaAbierta(true)}
                />
                {conMinima && minimo > 1 && !errorMinima ? <Enlace onPress={() => router.push("/crear-rifa/vista-minima")}>Ver cómo lo ve el comprador</Enlace> : null}
              </View>
            ) : null
          }
        />
      )}

      {minimaAbierta && precio ? (
        <HojaMinima
          key={minimo}
          precio={precio}
          topes={topes}
          cantidad={minimo}
          vista={variante === "minimo-otra" || variante === "minimo-tope" ? "otra" : "elegir"}
          escrito={variante === "minimo-otra" ? "15" : variante === "minimo-tope" ? "40" : ""}
          onCerrar={() => setMinimaAbierta(false)}
          onElegir={(n) => {
            cambiar({ compraMinima: { cantidad: n } });
            setMinimaAbierta(false);
          }}
        />
      ) : null}
      {hoja ? <HojaCalculo visible onCerrar={() => setHoja(null)} c={c} reglas={reglas} inicial={hoja} /> : null}
    </MarcoPaso>
  );
}

const estilos = StyleSheet.create({
  cantidad: { ...esquina.chica, flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", backgroundColor: claro.superficieElevada },
  precio: {
    ...esquina.tarjeta,
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: claro.bordeCampo,
    backgroundColor: claro.superficieElevada,
  },
  cifra: { ...estilosTexto.display, fontSize: 40, lineHeight: 46, color: claro.texto },
  // Sin el aire propio de la fuente, que en Android bajaba la cifra respecto al «$».
  entrada: { flex: 1, minWidth: 0, height: 72, padding: 0, includeFontPadding: false, textAlignVertical: "center", outlineWidth: 0, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null) },
});
