/**
 * R11 · Póliza. Cotización con la aseguradora aliada (simulada; la prima sale de
 * `reglas.porcentajes.poliza`) o póliza propia con su PDF, aseguradora, número, valor asegurado
 * y vigencia (calendario de marca en hoja). Valida cobertura y vigencia contra el premio y el sorteo.
 * El archivo va solo en los tipos de `LIMITES_ARCHIVO.poliza` (A-13: solo PDF), dicho antes de subir.
 *
 * El diseño aprobado no trae este paso (allá la entrega la respalda Clover): conserva sus funciones con el mismo
 * lenguaje de los demás pasos.
 *
 * Variantes: cotizacion, elegida, cotizando, sin-elegir, error-cotizar, propia, propia-error.
 */
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View, type ScrollViewInstance } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { agruparMiles, aplicarPorcentaje, formatearFecha, formatearPesos, formatearPorcentaje, sumarDias, textoArchivosPermitidos, type FechaISO } from "@clover/datos-rifadores";
import { Calendario } from "@clover/ui-movil";
import { useRepositorio } from "@/datos/repositorio";
import { abrirArchivos } from "@/datos/selector";
import { useBorrador } from "@/estado/borrador";
import { Bloque, Boton, Campo, Cargando, ChipOrigen, Enlace, Esqueleto, Hoja, Icono, Tarjeta, Texto } from "@/locales";
import { claro, espacio } from "@/tema";
import { archivoLista, cambiarF5, nuevoIdArchivo, subir, useDatosF5, type ArchivoLocal } from "@/flujos/f5/almacen";
import { Archivo, CampoSeleccion, Encabezado, ErrorCampo, FilaDato, MarcoPaso, Nota, Punto, TarjetaDocumento, useIrAError } from "@/flujos/f5/componentes";
import { revisarArchivo, tiposSelector } from "@/flujos/f5/coljuegos";
import { MESES_VIGENCIA_POLIZA, horaLocal, sumarMeses } from "@/flujos/f5/datos";
import { OpcionTipo } from "@/flujos/f5/TipoSorteo";
import { useParametrosF5, useSembrar } from "@/flujos/f5/variante";
import { comboEjemplo } from "@/flujos/combo/ejemplo";
import { GarantiaCombo } from "@/flujos/combo/GarantiaCombo";

type Opcion = "aliada" | "propia";
type Errores = Partial<Record<"opcion" | "pdf" | "aseguradora" | "numero" | "valor" | "vigencia", string>>;

/** Un combo sin pago previo lo respalda Clover; lo demás lleva la póliza de una aseguradora. */
export default function Garantia() {
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas } = useBorrador();
  const deCombo = variante?.startsWith("combo");
  useSembrar(deCombo ? variante : undefined, ({ ejemplo }) => ejemplo(comboEjemplo(variante === "combo-chico" ? "chico" : "listo")));
  if (deCombo && !borrador?.combo) return <MarcoPaso paso="garantia"><Cargando /></MarcoPaso>;
  if (borrador?.combo && (deCombo || reglas?.porcentajes.sinPagoPrevio)) return <GarantiaCombo desde={desde} />;
  return <PolizaR11 />;
}

function PolizaR11() {
  const repo = useRepositorio();
  const { variante, desde } = useParametrosF5();
  const { borrador, reglas, hoy, cambiar, guardar } = useBorrador();
  const f5 = useDatosF5();
  const scroll = useRef<ScrollViewInstance | null>(null);
  const { registrar, irA } = useIrAError(scroll);
  const [opcion, setOpcion] = useState<Opcion | null>(null);
  const [cotizacion, setCotizacion] = useState<"cotizando" | "lista" | "error">("lista");
  const [errores, setErrores] = useState<Errores>({});
  const [hojaFecha, setHojaFecha] = useState(false);
  const [condiciones, setCondiciones] = useState(false);
  const [valorTexto, setValorTexto] = useState<string | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const iniciada = useRef(false);

  useSembrar(variante, ({ ejemplo }) => {
    const propia = (valor: number) => {
      ejemplo({ poliza: { modo: "propia", numero: "000000", valorAsegurado: valor, costo: 0, vigente: true } });
      cambiarF5((d) => ({
        cotizacionElegida: false,
        cargas: { ...d.cargas, poliza: archivoLista("poliza-moto.pdf", 860 * 1024) },
        polizaPropia: { aseguradora: "Aseguradora (marcador)", numero: "000000", vigenteHasta: "2027-05-15" },
      }));
      setOpcion("propia");
      setValorTexto(agruparMiles(valor));
    };
    switch (variante) {
      case "elegida":
        ejemplo();
        return setOpcion("aliada");
      case "cotizando":
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        setOpcion("aliada");
        return setCotizacion("cotizando");
      case "sin-elegir":
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        return setOpcion(null);
      case "error-cotizar":
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        setOpcion("aliada");
        return setCotizacion("error");
      case "propia":
        return propia(32_000_000);
      case "propia-error":
        propia(25_000_000);
        return setErrores({ valor: "La póliza cubre $ 25.000.000. Debe cubrir al menos $ 32.000.000, el valor del premio." });
      default:
        ejemplo({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
        return setOpcion("aliada");
    }
  });

  useEffect(() => {
    if (!borrador || iniciada.current || variante) return;
    iniciada.current = true;
    setOpcion(borrador.poliza?.modo ?? null);
  }, [borrador, variante]);
  useEffect(
    () => () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    },
    [],
  );

  if (!borrador || !reglas) {
    return (
      <MarcoPaso paso="garantia" scrollRef={scroll}>
        <Cargando />
      </MarcoPaso>
    );
  }

  const valorPremio = borrador.premio.valor ?? 0;
  const pct = reglas.porcentajes.poliza;
  const prima = aplicarPorcentaje(valorPremio, pct.valor);
  const vigenciaMinima: FechaISO | null = borrador.fechaSorteo ? sumarMeses(borrador.fechaSorteo, MESES_VIGENCIA_POLIZA) : null;
  const elegida = borrador.poliza?.modo === "aliada" && f5.cotizacionElegida;
  const pp = f5.polizaPropia;
  const pdf = f5.cargas.poliza;
  const valorAsegurado = borrador.poliza?.modo === "propia" ? borrador.poliza.valorAsegurado : 0;

  const marcar = (o: Opcion) => {
    setErrores({});
    setOpcion(o);
    if (o === "aliada") {
      if (borrador.poliza?.modo !== "aliada") {
        cambiar({ poliza: undefined });
        cambiarF5({ cotizacionElegida: false });
      }
      setCotizacion("cotizando");
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => setCotizacion("lista"), 900);
    } else {
      cambiarF5({ cotizacionElegida: false });
      cambiar({ poliza: { modo: "propia", valorAsegurado, costo: 0, vigente: false, ...(pp.numero ? { numero: pp.numero } : {}) } });
    }
  };

  const elegirAliada = () => {
    cambiar({ poliza: { modo: "aliada", valorAsegurado: valorPremio, costo: prima, vigente: true } });
    cambiarF5({ cotizacionElegida: true });
  };

  const cambiarPropia = (c: { numero?: string; valor?: number; vigente?: string }) => {
    const numero = c.numero ?? pp.numero;
    const valor = c.valor ?? valorAsegurado;
    const vigenteHasta = c.vigente ?? pp.vigenteHasta;
    cambiarF5({ polizaPropia: { ...pp, numero, vigenteHasta } });
    cambiar({
      poliza: {
        modo: "propia",
        valorAsegurado: valor,
        costo: 0,
        vigente: Boolean(vigenteHasta && vigenciaMinima && vigenteHasta >= vigenciaMinima),
        ...(numero ? { numero } : {}),
        ...(pdf?.referencia ? { documentoRef: pdf.referencia } : {}),
      },
    });
  };

  const subirPdf = async () => {
    // A-13: solo los tipos de `LIMITES_ARCHIVO.poliza` (hoy, PDF), revisados con `validarArchivo`.
    const r = await abrirArchivos({ type: tiposSelector("poliza"), copyToCacheDirectory: true }).catch(() => null);
    if (!r) return setErrores((e) => ({ ...e, pdf: "No pudimos abrir tus archivos. Cierra la app e inténtalo de nuevo." }));
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    const base: ArchivoLocal = { id: nuevoIdArchivo(), nombre: a.name, bytes: a.size ?? 0, uri: a.uri, estado: "subiendo", progreso: 0 };
    setErrores((e) => ({ ...e, pdf: undefined }));
    const revision = revisarArchivo("poliza", { nombre: a.name, tipo: a.mimeType, bytes: base.bytes });
    if (revision) return cambiarF5((d) => ({ cargas: { ...d.cargas, poliza: { ...base, estado: revision.estado, mensaje: revision.mensaje } } }));
    cambiarF5((d) => ({ cargas: { ...d.cargas, poliza: base } }));
    subir(repo, "poliza", base, a.mimeType, (cambio) => {
      cambiarF5((d) => (d.cargas.poliza?.id === base.id ? { cargas: { ...d.cargas, poliza: { ...d.cargas.poliza, ...cambio, ...(cambio.estado === "lista" ? { subida: horaLocal() } : {}) } } } : {}));
      if (cambio.referencia) cambiar({ poliza: { modo: "propia", valorAsegurado, costo: 0, vigente: false, ...borrador.poliza, documentoRef: cambio.referencia } });
    });
  };

  const validarPropia = (): Errores => {
    const e: Errores = {};
    if (!pdf || pdf.estado !== "lista") e.pdf = "Sube la póliza en PDF.";
    if (!pp.aseguradora.trim()) e.aseguradora = "Escribe el nombre de la aseguradora.";
    if (!pp.numero.trim()) e.numero = "Escribe el número de póliza.";
    if (!valorAsegurado || valorAsegurado < valorPremio)
      e.valor = `La póliza cubre ${formatearPesos(valorAsegurado)}. Debe cubrir al menos ${formatearPesos(valorPremio)}, el valor del premio.`;
    if (!pp.vigenteHasta || (vigenciaMinima && pp.vigenteHasta < vigenciaMinima))
      e.vigencia = `La póliza vence el ${pp.vigenteHasta ? formatearFecha(pp.vigenteHasta) : "—"}. Debe estar vigente al menos hasta el ${vigenciaMinima ? formatearFecha(vigenciaMinima) : "—"}.`;
    return e;
  };

  const siguiente = () => {
    let e: Errores = {};
    if (!opcion) e.opcion = "Elige cómo vas a asegurar el premio.";
    else if (opcion === "aliada") {
      if (cotizacion !== "lista") e.opcion = "Elige cómo vas a asegurar el premio.";
      else if (!elegida) elegirAliada();
    } else e = validarPropia();
    setErrores(e);
    const primero = (["opcion", "pdf", "aseguradora", "numero", "valor", "vigencia"] as const).find((k) => e[k]);
    if (primero) return irA(primero === "opcion" ? "opcion" : primero);
    cambiar({ paso: Math.max(borrador.paso, 6) });
    void guardar();
    if (desde) router.back();
    else router.push("/crear-rifa/resumen");
  };

  const hasta = vigenciaMinima ? formatearFecha(vigenciaMinima) : "—";

  return (
    <MarcoPaso paso="garantia" scrollRef={scroll} siguiente={{ texto: desde === "resumen" ? "Volver al resumen" : "Siguiente", onPress: siguiente }}>
      <Encabezado titulo={borrador.combo ? "Quién respalda\nla entrega" : "Póliza del premio"} bajada={borrador.combo ? "Es una de las cinco garantías de tu rifa." : "La póliza respalda que quien gane reciba su premio."} />

      <Bloque tono="menta" style={{ padding: 20, gap: 6 }}>
        <Texto nivel="pieFuerte" tono="verde">
          Debe cubrir al menos
        </Texto>
        <Texto nivel="display" tono="verde" adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 44, lineHeight: 48 }}>
          {formatearPesos(valorPremio)}
        </Texto>
        <Texto nivel="pieFuerte" tono="verde">
          El valor del premio, vigente hasta el {hasta}: cuatro meses después del sorteo.
        </Texto>
      </Bloque>

      <View onLayout={registrar("opcion")} style={{ gap: espacio[3] }}>
        <Texto nivel="h3">Elige una opción</Texto>
        <VistaConEtiqueta style={{ gap: espacio[3] }} accessibilityRole="radiogroup" accessibilityLabel="Elige una opción">
          <OpcionTipo
            icono="poliza"
            titulo="Cotizar con la aseguradora aliada"
            elegida={opcion === "aliada"}
            onPress={() => marcar("aliada")}
            puntos={["La pagas aquí, junto con los derechos y la comisión"]}
          />
          <OpcionTipo icono="subir" titulo="Subir una póliza propia" elegida={opcion === "propia"} onPress={() => marcar("propia")} puntos={["Si ya tienes una que cumple el requisito", "No pagas póliza en Clover"]} />
        </VistaConEtiqueta>
        {errores.opcion ? <ErrorCampo texto={errores.opcion} /> : null}
      </View>

      {opcion === "aliada" ? (
        cotizacion === "cotizando" ? (
          <Tarjeta>
            <View accessibilityLiveRegion="polite" style={{ gap: espacio[4] }}>
              <Texto nivel="pie" tono="secundario">
                Cotizando con la aseguradora aliada…
              </Texto>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ gap: 6 }}>
                  <Esqueleto ancho={96} alto={12} />
                  <Esqueleto ancho="80%" alto={16} />
                </View>
              ))}
            </View>
          </Tarjeta>
        ) : cotizacion === "error" ? (
          <Tarjeta style={{ gap: espacio[2] }}>
            <View accessibilityRole="alert" style={{ gap: espacio[2] }}>
              <Icono nombre="alerta" tamano={24} color={claro.alertaTexto} />
              <Texto nivel="h3">No pudimos cotizar</Texto>
              <Texto nivel="pie" tono="secundario">
                Intenta de nuevo o sube una póliza propia.
              </Texto>
            </View>
            <Boton texto="Intentar de nuevo" variante="secundario" compacto onPress={() => marcar("aliada")} style={{ alignSelf: "flex-start", marginTop: espacio[2] }} />
          </Tarjeta>
        ) : (
          <TarjetaDocumento icono="poliza" titulo="Aseguradora aliada" detalle="Póliza de cumplimiento para la entrega del premio">
            <View>
              <FilaDato etiqueta="Valor asegurado" valor={formatearPesos(valorPremio)} />
              <FilaDato etiqueta="Vigencia" valor={`Hasta el ${hasta}`} />
              <FilaDato etiqueta={`Prima, ${formatearPorcentaje(pct.valor)} del premio`} valor={formatearPesos(prima)} linea={false} />
            </View>
            <Texto nivel="rotulo" tono="secundario">
              La aseguradora la expide cuando confirmemos tu pago. La prima no se devuelve.
            </Texto>
            {elegida ? (
              <View style={{ gap: espacio[3] }} accessibilityLiveRegion="polite">
                <Punto texto="Elegiste esta póliza. La pagas en el último paso." icono="check-circulo" />
                <View style={{ flexDirection: "row", gap: espacio[5] }}>
                  <Enlace onPress={() => setCondiciones(true)}>Ver condiciones</Enlace>
                  <Enlace
                    onPress={() => {
                      cambiarF5({ cotizacionElegida: false });
                      cambiar({ poliza: undefined });
                    }}
                  >
                    Cambiar
                  </Enlace>
                </View>
              </View>
            ) : (
              <View style={{ gap: espacio[4] }}>
                <Boton texto="Elegir esta póliza" bloque onPress={elegirAliada} />
                <Enlace centrado onPress={() => setCondiciones(true)}>
                  Ver condiciones
                </Enlace>
              </View>
            )}
          </TarjetaDocumento>
        )
      ) : null}

      {opcion === "propia" ? (
        <>
          <View onLayout={registrar("pdf")}>
            <TarjetaDocumento icono="poliza" titulo="Tu póliza" detalle="El PDF que te dio la aseguradora">
              <Archivo
                archivo={pdf}
                textoAgregar="Subir PDF"
                etiquetaAgregar="Subir póliza en PDF"
                ayuda={textoArchivosPermitidos("poliza")}
                nombreAccesible="póliza"
                onAgregar={() => void subirPdf()}
                onCambiar={() => void subirPdf()}
                onCancelar={() => cambiarF5((d) => ({ cargas: { ...d.cargas, poliza: undefined } }))}
                error={errores.pdf ?? null}
              />
            </TarjetaDocumento>
          </View>
          <View onLayout={registrar("aseguradora")}>
            <Campo
              etiqueta="Aseguradora"
              placeholder="Como sale en la póliza"
              value={pp.aseguradora}
              onChangeText={(t) => {
                cambiarF5({ polizaPropia: { ...pp, aseguradora: t } });
                setErrores((e) => ({ ...e, aseguradora: undefined }));
              }}
              error={errores.aseguradora}
            />
          </View>
          <View onLayout={registrar("numero")}>
            <Campo
              etiqueta="Número de póliza"
              placeholder="000000"
              value={pp.numero}
              onChangeText={(t) => {
                cambiarPropia({ numero: t });
                setErrores((e) => ({ ...e, numero: undefined }));
              }}
              ayuda={pp.numero ? `Se muestra como «Póliza N.º ${pp.numero}».` : undefined}
              error={errores.numero}
            />
          </View>
          <View onLayout={registrar("valor")}>
            <Campo
              etiqueta="Valor asegurado"
              prefijo="$"
              placeholder="0"
              keyboardType="number-pad"
              inputMode="numeric"
              value={valorTexto ?? (valorAsegurado ? agruparMiles(valorAsegurado) : "")}
              onChangeText={(t) => {
                const n = Number(t.replace(/\D/g, ""));
                setValorTexto(n ? agruparMiles(n) : "");
                cambiarPropia({ valor: n });
                setErrores((e) => ({ ...e, valor: undefined }));
              }}
              onBlur={() => {
                if (valorAsegurado && valorAsegurado < valorPremio) setErrores((e) => ({ ...e, valor: validarPropia().valor }));
              }}
              error={errores.valor}
            />
          </View>
          <View onLayout={registrar("vigencia")}>
            <CampoSeleccion etiqueta="Vigente hasta" valor={pp.vigenteHasta ? formatearFecha(pp.vigenteHasta) : null} vacio="Elige la fecha" error={errores.vigencia} onPress={() => setHojaFecha(true)} />
          </View>
          <Nota texto="Revisamos la póliza con la aseguradora antes de aprobar la rifa." />
        </>
      ) : null}

      <Hoja visible={hojaFecha} onCerrar={() => setHojaFecha(false)} titulo="Vigente hasta">
        <Calendario
          etiqueta="Vigente hasta"
          valor={pp.vigenteHasta ?? undefined}
          minimo={sumarDias(hoy, 1)}
          mesInicial={pp.vigenteHasta ?? vigenciaMinima ?? hoy}
          leyenda={false}
          alElegir={(f) => {
            cambiarPropia({ vigente: f });
            setErrores((e) => ({ ...e, vigencia: undefined }));
            setHojaFecha(false);
          }}
          style={{ padding: 0, maxWidth: undefined, boxShadow: "none" }}
        />
      </Hoja>

      <Hoja visible={condiciones} onCerrar={() => setCondiciones(false)} titulo="Condiciones de la póliza" accion={<Boton texto="Entendido" bloque onPress={() => setCondiciones(false)} />}>
        <View style={{ gap: espacio[3] }}>
          <Texto>Póliza de cumplimiento para la entrega del premio, expedida por la aseguradora aliada.</Texto>
          <Texto>
            Cubre {formatearPesos(valorPremio)} si el premio no se entrega al ganador, desde la expedición hasta el {hasta}.
          </Texto>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" }}>
            <Texto nivel="pie" tono="secundario">
              Prima de {formatearPorcentaje(pct.valor)} del valor del premio
            </Texto>
            <ChipOrigen origen={pct.origen} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[2], flexWrap: "wrap" }}>
            <Texto nivel="pie" tono="secundario">
              Vigencia de cuatro meses después del sorteo
            </Texto>
            <ChipOrigen origen="supuesto" />
          </View>
          <Texto nivel="pie" tono="secundario">
            Las condiciones definitivas las entrega la aseguradora.
          </Texto>
        </View>
      </Hoja>
    </MarcoPaso>
  );
}
