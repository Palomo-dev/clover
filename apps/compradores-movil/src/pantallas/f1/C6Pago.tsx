/**
 * C6 · Resumen y pago. Temporizador de la reserva, resumen de compra, medio de pago (hoja «Elige cómo pagar»)
 * y los campos del medio en una hoja propia (el número de la tarjeta nunca llega a Clover). Aprobado → C7; rechazado o
 * reserva vencida → C8. Cerrar la pasarela no cancela nada: los números siguen reservados y se puede elegir otro medio.
 */
import { cantidad, ErrorDatos, esCombo, frenoDe, lugaresDeError, MEDIOS_PAGO, nivelDe, nombreLugar, pesos, pideUbicacion, reservaPorVencer, segundosRestantes, temporizador, type CamposCobro, type FormularioCobro, type FrenoDeCompra, type LugaresDeError, type MedioPago, type Municipio, type ResultadoPago, type Ubicacion } from "@clover/datos-compradores";
import { FRASE_SIN_AUTORIZACION, GrupoOpciones, Opcion } from "@clover/ui-movil";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, View, type ScrollView } from "react-native";
import { VistaConEtiqueta } from "@clover/ui-movil";
import { FormularioCobroPasarela, FormularioCodigo, tituloCobro, usePasoCodigo } from "@/adaptadores/cobro";
import { FormularioPasarela, ROTULO_PASARELA } from "@/adaptadores/pasarela";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useControl } from "@/estado/control";
import {
  Aviso,
  Boton,
  Cabecera,
  CajaIcono,
  Casilla,
  Desplazable,
  Dialogo,
  Dock,
  ErrorCarga,
  Esqueleto,
  Hoja,
  Icono,
  LineaResponsable,
  Logo,
  Pantalla,
  Seccion,
  Tarjeta,
  Texto,
  TituloGrande,
  useAtrasAndroid,
  type NombreIcono,
} from "@/locales";
import { volverAtras } from "@/navegacion/volver";
import { usePermiso } from "@/permisos/permisos";
import { color, espacio, margen } from "@/tema";
import { autorizacionDe } from "../comun/rifa";
import { ReservaVence, ResumenPago, ResumenPagoCombo, TarjetaUbicacion } from "../compra2026/pago";
import { PantallaUbicacion, ubicacionConLimite, useConfirmarLugar, type PasoUbicacion } from "../compra2026/ubicacion";
import { PagoTope } from "../control/enCompra";
import { compra } from "./comun/compra";
import { SimboloGirando, useReloj } from "./comun/piezas";
import { Traducida } from "@/idiomas";

const ICONO_MEDIO: Record<MedioPago, NombreIcono> = { pse: "banco", tarjeta: "tarjeta", nequi: "celular", daviplata: "celular" };
const DESCRIPCION: Record<MedioPago, string> = {
  pse: "Débito desde tu cuenta",
  tarjeta: "Débito o crédito",
  nequi: "Apruebas en la app de Nequi",
  daviplata: "Te llega un código por mensaje de texto",
};
const ORDEN_MEDIOS: MedioPago[] = ["nequi", "daviplata", "pse", "tarjeta"];
/** Si la pasarela tarda más que esto en responder, se muestra «Estamos confirmando tu pago». */
const ESPERA_PROCESO_MS = 1500;
/** Con los datos en la hoja se espera más: si la tarjeta está mal escrita, se corrige ahí mismo. En Nequi ya llegó el aviso. */
const ESPERA_COBRO_MS = 6000;
/** En Daviplata la hoja sigue abierta: después se escribe el código ahí mismo. */
const ESPERA_CODIGO_MS = 20_000;
const FALTA_DECLARAR = "Confírmalo para pagar.";

export default function C6Pago() {
  return (
    <Traducida>
      <Contenido />
    </Traducida>
  );
}

function Contenido() {
  const { reserva: reservaId } = useLocalSearchParams<{ reserva: string }>();
  const repo = useRepositorio();
  const ahora = useReloj();
  const carga = useCarga(
    async (r) => {
      const reserva = await r.reserva(reservaId);
      const [{ rifa, rifador }, sesion] = await Promise.all([r.rifa(reserva.rifaId), r.sesion()]);
      /* Se recuerda el último medio usado; si ya compró antes y no hay recuerdo, PSE. */
      const anterior = compra.medio() ?? ((await r.boletos().catch(() => [])).length > 0 ? "pse" : null);
      /* La norma pide el registro antes de la primera compra. En el ejemplo la cuenta ya compró. */
      const registro = r.modo === "api" ? await r.estadoRegistro().catch(() => null) : null;
      /* Cobra una pasarela de verdad: aquí mismo si da su formulario, o en su página. */
      const externo = await r.pagoExterno();
      return { reserva, rifa, rifador, sesion, anterior, externo, faltaRegistro: registro !== null && (!registro.completo || registro.requiereConfirmacion) };
    },
    [reservaId],
  );

  const [medioElegido, setMedio] = useState<MedioPago | null>(null);
  const medio = medioElegido ?? (carga.estado === "listo" ? carga.datos.anterior : null);
  const [hojaMedios, setHojaMedios] = useState(false);
  const [pasarela, setPasarela] = useState(false);
  const [salir, setSalir] = useState(false);
  const [borrador, setBorrador] = useState<MedioPago | null>(null);
  const [pagando, setPagando] = useState(false);
  const [enProceso, setEnProceso] = useState(false);
  const { recargar: recargarControl } = useControl();
  const [freno, setFreno] = useState<FrenoDeCompra | null>(null);
  const [errorPasarela, setErrorPasarela] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<FormularioCobro | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [errorCobro, setErrorCobro] = useState<string | null>(null);
  const permiso = usePermiso("ubicacion");
  const lugar = useConfirmarLugar();
  const [municipio, setMunicipio] = useState<Municipio | null>(null);
  const [pasoUbicacion, setPasoUbicacion] = useState<PasoUbicacion | null>(null);
  /* La ubicación que ya se confirmó en esta compra: es la que va con el pago. */
  const ubicacion = useRef<Ubicacion | null>(null);
  const [declara, setDeclara] = useState(false);
  const [faltaDeclarar, setFaltaDeclarar] = useState(false);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);
  const altoCasilla = useRef(0);
  const anunciado = useRef(false);
  const saliendo = useRef(false);

  const irAFallo = (motivo: "pago" | "vencida", referencia?: string) => {
    if (saliendo.current) return;
    saliendo.current = true;
    setPasarela(false);
    router.replace(`/compra/${reservaId}/fallo?motivo=${motivo}${referencia ? `&referencia=${encodeURIComponent(referencia)}` : ""}`);
  };

  /* La reserva ya venció al llegar. */
  useEffect(() => {
    if (carga.estado === "error" && carga.error instanceof ErrorDatos && carga.error.codigo === "reserva_vencida") irAFallo("vencida");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carga.estado]);

  /* Primero el registro: así nadie llega hasta la pasarela para devolverse. */
  const irARegistro = () => {
    if (saliendo.current) return;
    saliendo.current = true;
    setPasarela(false);
    router.replace(`/compra/${reservaId}/registro`);
  };
  const faltaRegistro = carga.estado === "listo" && carga.datos.faltaRegistro;
  useEffect(() => {
    if (faltaRegistro) irARegistro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faltaRegistro]);

  const lugarRifa = carga.estado === "listo" ? carga.datos.rifa.lugar : undefined;
  const local = lugarRifa !== undefined && lugarRifa.tipo !== "pais";
  /* En una rifa de un lugar, y solo si ya dio el permiso, se dice dónde está. */
  useEffect(() => {
    if (!local || permiso.estado !== "concedido") return;
    let vigente = true;
    ubicacionConLimite(10_000)
      .then((u) => (u ? repo.municipioPorUbicacion(u) : null))
      .then((m) => vigente && setMunicipio(m))
      /* Sin este dato la tarjeta dice que la ubicación está lista; al pagar se vuelve a mirar. */
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [local, permiso.estado, repo]);

  const segundos = carga.estado === "listo" ? segundosRestantes(carga.datos.reserva.vence, ahora) : null;

  /* Se acaba el tiempo (salvo con el pago en proceso: la reserva queda sostenida mientras la pasarela responde). */
  useEffect(() => {
    if (segundos === null) return;
    if (segundos === 0 && !enProceso && !pagando && !freno && pasoUbicacion?.tipo !== "fuera") irAFallo("vencida");
    if (segundos > 0 && reservaPorVencer(segundos) && !anunciado.current) {
      anunciado.current = true;
      AccessibilityInfo.announceForAccessibility("Queda menos de un minuto. Termina el pago ahora. Si el tiempo se acaba, tus números se liberan.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segundos, enProceso, pagando, pasoUbicacion, freno]);

  /* Atrás de Android: con la pasarela abierta la cierra; sin ella, pregunta si sale de la compra. */
  useAtrasAndroid(() => {
    if (pagando) return true;
    if (freno) {
      router.navigate(`/rifa/${carga.estado === "listo" ? carga.datos.rifa.id : ""}`);
      return true;
    }
    if (pasoUbicacion) {
      if (pasoUbicacion.tipo === "fuera") router.navigate(`/rifa/${carga.estado === "listo" ? carga.datos.rifa.id : ""}`);
      else setPasoUbicacion(null);
      return true;
    }
    if (pasarela) setPasarela(false);
    else setSalir(true);
    return true;
  });

  /** Salir libera los números enseguida: otras personas ya pueden elegirlos. */
  const salirDeLaCompra = async () => {
    setSalir(false);
    saliendo.current = true;
    await repo.liberarReserva(reservaId).catch(() => undefined);
    compra.setEnCurso(null);
    volverAtras();
  };

  /** La rifa no se vende donde está la persona: se sueltan los números y no se cobra. */
  const soltarPorLugar = async (lugares: LugaresDeError) => {
    setPasoUbicacion({ tipo: "fuera", lugares });
    compra.setEnCurso(null);
    await repo.liberarReserva(reservaId).catch(() => undefined);
  };

  /** Mira dónde está antes de abrir la pasarela. Pide el permiso: solo se llama desde un botón que lo dice. */
  const mirarLugar = async (): Promise<boolean> => {
    const r = await lugar.confirmar(lugarRifa);
    if (!r.sigue) {
      if (r.paso.tipo === "fuera") await soltarPorLugar(r.paso.lugares);
      else setPasoUbicacion(r.paso);
      return false;
    }
    ubicacion.current = r.ubicacion ?? null;
    setPasoUbicacion(null);
    return true;
  };

  const terminar = (resultado: Exclude<ResultadoPago, { estado: "codigo" }>, conMedio: MedioPago) => {
    if (resultado.estado === "aprobado") {
      compra.registrarPago(reservaId, conMedio, new Date().toISOString(), resultado.referencia);
      saliendo.current = true;
      setPasarela(false);
      void recargarControl();
      router.replace(`/compra/${reservaId}/boleto`);
    } else if (resultado.estado === "rechazado") irAFallo("pago", resultado.referencia);
    else irAFallo("vencida");
  };

  const codigo = usePasoCodigo(reservaId, {
    esperaMs: ESPERA_COBRO_MS,
    alEsperar: () => {
      setPasarela(false);
      setEnProceso(true);
    },
    alVolver: () => {
      if (saliendo.current) return;
      setEnProceso(false);
      setPasarela(true);
    },
    alTerminar: (resultado) => {
      if (!saliendo.current) terminar(resultado, "daviplata");
    },
  });

  const pagar = async ({ rechaza, cobro }: { rechaza?: boolean; cobro?: CamposCobro }) => {
    if (!medio || carga.estado !== "listo") return;
    setPagando(true);
    setErrorPasarela(null);
    setErrorCobro(null);
    const espera = setTimeout(
      () => {
        setPasarela(false);
        setEnProceso(true);
      },
      !cobro || medio === "nequi" ? ESPERA_PROCESO_MS : medio === "daviplata" ? ESPERA_CODIGO_MS : ESPERA_COBRO_MS,
    );
    try {
      /* La ubicación va solo si ya dio el permiso; en una rifa de un lugar es la que se acaba de confirmar. */
      const donde = ubicacion.current ?? (permiso.estado === "concedido" ? await ubicacionConLimite(3000) : null);
      const resultado = await repo.pagar(reservaId, medio, { ...(donde ? { ubicacion: donde } : {}), ...(rechaza ? { simularRechazo: true } : {}), ...(cobro && formulario ? { cobro: { formulario, campos: cobro } } : {}) });
      clearTimeout(espera);
      /* Volvió a intentar y ya respondió el otro intento. */
      if (saliendo.current) return;
      compra.setMedio(medio);
      if (resultado.estado === "codigo") {
        setEnProceso(false);
        setPasarela(true);
        codigo.abrir();
      } else terminar(resultado, medio);
    } catch (e) {
      clearTimeout(espera);
      if (saliendo.current) return;
      if (cobro && e instanceof ErrorDatos && e.codigo === "datos_invalidos") {
        /* Se corrige en la misma hoja; si ya se había cerrado, vuelve a abrirse con lo escrito perdido. */
        setEnProceso(false);
        setPasarela(true);
        setErrorCobro(e.message);
        return;
      }
      setPasarela(false);
      setEnProceso(false);
      const lugares = lugaresDeError(e);
      const porControl = frenoDe(e);
      if (porControl) {
        /* No se cobró: los números quedan libres y se dice por qué. */
        setFreno(porControl);
        compra.setEnCurso(null);
        await repo.liberarReserva(reservaId).catch(() => undefined);
        void recargarControl();
      } else if (lugares) await soltarPorLugar(lugares);
      else if (pideUbicacion(e)) setPasoUbicacion({ tipo: permiso.estado === "negado" || permiso.estado === "bloqueado" ? "no" : "confirma" });
      else if (e instanceof ErrorDatos && e.codigo === "reserva_vencida") irAFallo("vencida");
      else if (e instanceof ErrorDatos && (e.codigo === "registro_incompleto" || e.codigo === "registro_por_actualizar")) irARegistro();
      /* Ventas en pausa…: se dice la razón. */ else if (e instanceof ErrorDatos && e.codigo !== "sin_conexion" && e.message) setErrorPasarela(e.message);
      else setErrorPasarela("No pudimos abrir la pasarela de pagos. Inténtalo de nuevo.");
    } finally {
      setPagando(false);
    }
  };

  const externo = carga.estado === "listo" && carga.datos.externo;
  const pasarAPagar = async () => {
    /* Cerró la hoja con un código sin escribir: se empieza de nuevo. */
    codigo.cerrar();
    if (!externo || !medio) return setPasarela(true);
    setPidiendo(true);
    const f = await repo.formularioPago(reservaId, medio).catch(() => null);
    setPidiendo(false);
    if (saliendo.current) return;
    setFormulario(f);
    setErrorCobro(null);
    if (f) setPasarela(true);
    else void pagar({});
  };

  const abrirPago = async () => {
    setErrorPasarela(null);
    if (combo && !declara) {
      /* «Pagar» está fijo abajo y la casilla puede estar fuera de la pantalla: se lleva a la persona hasta ella. */
      setFaltaDeclarar(true);
      lista.current?.scrollTo({ y: Math.max(0, altoCasilla.current - espacio[6]), animated: true });
      AccessibilityInfo.announceForAccessibility(FALTA_DECLARAR);
      return;
    }
    if (local) {
      if (permiso.estado !== "concedido") return setPasoUbicacion({ tipo: permiso.estado === "bloqueado" ? "no" : "confirma" });
      if (!(await mirarLugar())) return;
    }
    await pasarAPagar();
  };

  const ocupado = pagando || Boolean(codigo.paso?.ocupado);

  if (enProceso && formulario && medio === "nequi") {
    /* Lámina «PagoConfirmando»: la pantalla va en Trébol porque la acción está en la otra app. */
    return (
      <Pantalla testID="c6" style={{ backgroundColor: color.protagonista }}>
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: margen, gap: espacio[3] }} accessibilityLiveRegion="polite">
          <View style={{ transform: [{ rotate: "12deg" }], alignSelf: "flex-start" }}>
            <Logo nombre="simbolo_mono_negro" ancho={104} />
          </View>
          <Texto nivel="h1" style={{ fontSize: 44, lineHeight: 46 }}>
            Aprueba el pago en Nequi
          </Texto>
          <Texto>{`Abre la app y acepta ${carga.estado === "listo" ? pesos(carga.datos.reserva.total, carga.datos.reserva.moneda) : "el pago"}. Apenas confirme, te mostramos tu boleto.`}</Texto>
        </View>
        <Texto nivel="pieFuerte" style={{ paddingHorizontal: margen, paddingBottom: espacio[6] }}>
          {`No cierres esta pantalla. Tus números siguen guardados${segundos ? `: ${temporizador(segundos)}` : "."}`}
        </Texto>
      </Pantalla>
    );
  }

  if (enProceso) {
    return (
      <Pantalla testID="c6">
        <View style={{ flex: 1, justifyContent: "center", paddingHorizontal: margen, gap: espacio[5] }} accessibilityLiveRegion="polite">
          <SimboloGirando tamano={72} />
          <TituloGrande detalle="Puede tardar unos minutos. Apenas confirme, te mostramos tu boleto.">Estamos confirmando tu pago</TituloGrande>
          <Texto nivel="pie" tono="2">
            Tus números siguen reservados. Si cierras esta pantalla, te avisamos y el boleto aparece en Boletos.
          </Texto>
          {externo && !formulario ? (
            <Boton
              variante="secundario"
              onPress={() => {
                setEnProceso(false);
                setPagando(false);
              }}
            >
              Volver a intentar
            </Boton>
          ) : null}
        </View>
      </Pantalla>
    );
  }

  const datos = carga.estado === "listo" ? carga.datos : null;
  const combo = datos !== null && esCombo(datos.rifa);
  const total = datos ? pesos(datos.reserva.total, datos.reserva.moneda) : "";
  const abrirMedios = () => {
    setBorrador(medio);
    setHojaMedios(true);
  };

  if (freno && datos) return <PagoTope freno={freno} total={datos.reserva.total} rifaId={datos.rifa.id} />;
  if (pasoUbicacion && datos)
    return (
      <PantallaUbicacion
        paso={pasoUbicacion}
        lugar={lugarRifa}
        rifaId={datos.rifa.id}
        segundos={segundos}
        mirando={lugar.mirando}
        onUsar={() => void mirarLugar().then((sigue) => sigue && medio && void pasarAPagar())}
        onCerrar={() => setPasoUbicacion(null)}
      />
    );

  return (
    <Pantalla sinZonaInferior testID="c6">
      <Cabecera titulo={combo ? "Revisa y paga" : "Resumen y pago"} onAtras={() => (datos ? setSalir(true) : volverAtras())} />
      {carga.estado === "error" ? (
        <ErrorCarga onReintentar={carga.reintentar} />
      ) : !datos || segundos === null || faltaRegistro ? (
        <VistaConEtiqueta style={{ padding: margen, gap: espacio[4] }} accessible accessibilityRole="progressbar" accessibilityLabel="Cargando tu reserva">
          <Esqueleto alto={56} />
          <Esqueleto alto={220} />
          <Esqueleto alto={76} />
        </VistaConEtiqueta>
      ) : (
        <>
          <Desplazable ref={lista} contentContainerStyle={{ gap: espacio[4] }}>
            <ReservaVence segundos={segundos} cuantos={datos.reserva.numeros.length} />
            {combo ? <ResumenPagoCombo rifa={datos.rifa} rifador={datos.rifador.nombre} reserva={datos.reserva} /> : <ResumenPago rifa={datos.rifa} reserva={datos.reserva} />}
            {datos.sesion ? (
              <Texto nivel="pie" tono="2">{`A nombre de ${datos.sesion.nombre} ${datos.sesion.apellido} · C.C. *${datos.sesion.documentoTerminaEn}`}</Texto>
            ) : null}

            <Seccion titulo={combo ? "Medio de pago" : "¿Cómo pagas?"} style={{ marginTop: espacio[4] }}>
              <FilaMedio medio={medio} onPress={abrirMedios} />
              <View style={{ flexDirection: "row", gap: espacio[2] }}>
                <Icono nombre="candado" tamano={16} />
                <Texto nivel="datoPie" tono="2" style={{ flex: 1 }}>
                  El pago lo procesa la pasarela. Clover no ve los datos de tu tarjeta ni de tu cuenta.
                </Texto>
              </View>
            </Seccion>

            {local ? <TarjetaUbicacion permiso={permiso.estado} lugar={lugarRifa} municipio={municipio} mirando={lugar.mirando} onUsar={() => void mirarLugar()} /> : null}
            {combo ? (
              <View onLayout={(ev) => (altoCasilla.current = ev.nativeEvent.layout.y)}>
                <Casilla
                  marcada={declara}
                  onCambio={(v) => {
                    setDeclara(v);
                    setFaltaDeclarar(false);
                  }}
                  error={faltaDeclarar ? FALTA_DECLARAR : undefined}
                >
                  {`Estoy en ${lugarRifa ? nombreLugar(lugarRifa) : "Colombia"} y tengo más de 18 años.`}
                </Casilla>
              </View>
            ) : null}
            {errorPasarela ? <Aviso tono="alerta">{errorPasarela}</Aviso> : null}
            {nivelDe(datos.rifa) === "verificada" ? <Aviso icono="verificado">{`Verificada por Clover. ${FRASE_SIN_AUTORIZACION}`}</Aviso> : <Aviso icono="autorizacion">{["5 garantías · Autorizada", autorizacionDe(datos.rifa)].filter(Boolean).join(", ")}</Aviso>}
            <Texto nivel="pie" tono="2" alineacion="center" onPress={() => router.push(`/rifa/${datos.rifa.id}`)}>
              Al pagar aceptas el{" "}
              <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
                reglamento
              </Texto>{" "}
              de esta rifa.
            </Texto>
            <LineaResponsable />
          </Desplazable>

          <Dock total={combo && medio ? total : undefined} detalle={combo ? cantidad(datos.reserva.numeros.length, "boleto") : undefined}>
            {medio ? (
              <Boton variante="compra" bloque={!combo} cargando={lugar.mirando || pidiendo} onPress={() => void abrirPago()} dato={combo ? undefined : total} etiqueta={`Pagar ${total}`}>
                Pagar
              </Boton>
            ) : (
              <Boton onPress={abrirMedios}>Elige cómo pagar</Boton>
            )}
          </Dock>
        </>
      )}

      <Hoja
        visible={hojaMedios}
        onCerrar={() => setHojaMedios(false)}
        titulo="¿Cómo pagas?"
        acciones={
          <Boton
            bloque
            deshabilitado={!borrador}
            onPress={() => {
              if (!borrador) return;
              setMedio(borrador);
              compra.setMedio(borrador);
              setHojaMedios(false);
            }}
          >
            {borrador ? `Usar ${MEDIOS_PAGO[borrador]}` : "Elige uno"}
          </Boton>
        }
      >
        <GrupoOpciones etiqueta="Medio de pago">
          {ORDEN_MEDIOS.map((m) => (
            <Opcion key={m} seleccionada={borrador === m} alElegir={() => setBorrador(m)} descripcion={DESCRIPCION[m]}>
              {MEDIOS_PAGO[m]}
            </Opcion>
          ))}
        </GrupoOpciones>
      </Hoja>

      <Hoja
        visible={pasarela}
        onCerrar={() => {
          if (!ocupado) setPasarela(false);
        }}
        titulo={codigo.paso ? "Escribe el código" : formulario && medio ? tituloCobro(medio) : ROTULO_PASARELA}
        bloqueada={ocupado}
      >
        {codigo.paso ? (
          <FormularioCodigo paso={codigo.paso} total={total} />
        ) : medio && formulario ? (
          <FormularioCobroPasarela key={medio} formulario={formulario} medio={medio} total={total} pagando={pagando} error={errorCobro} onCobrar={(cobro) => void pagar({ cobro })} onCancelar={() => setPasarela(false)} />
        ) : medio ? (
          <FormularioPasarela medio={medio} total={total} pagando={pagando} onPagar={(rechaza) => void pagar({ rechaza })} />
        ) : null}
      </Hoja>

      <Dialogo
        visible={salir}
        titulo="¿Salir de la compra?"
        texto="Tus números se liberan y otras personas podrán elegirlos."
        confirmar={{ texto: "Seguir comprando", onPress: () => setSalir(false) }}
        cancelar={{ texto: "Salir", onPress: () => void salirDeLaCompra() }}
      />
    </Pantalla>
  );
}

/** El medio elegido con «Cambiar»; sin medio, invita a elegirlo. */
function FilaMedio({ medio, onPress }: { medio: MedioPago | null; onPress: () => void }) {
  return (
    <Tarjeta onPress={onPress} etiqueta={medio ? `Medio de pago: ${MEDIOS_PAGO[medio]}. Cambiar` : "Elige un medio de pago"}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <CajaIcono icono={medio ? ICONO_MEDIO[medio] : "tarjeta"} />
        <View style={{ flex: 1 }}>
          <Texto nivel="cuerpoFuerte">{medio ? MEDIOS_PAGO[medio] : "Elige un medio de pago"}</Texto>
          {medio ? (
            <Texto nivel="pie" tono="2">
              {DESCRIPCION[medio]}
            </Texto>
          ) : null}
        </View>
        {medio ? (
          <Texto nivel="pieFuerte" tono="verde" style={{ textDecorationLine: "underline" }}>
            Cambiar
          </Texto>
        ) : (
          <Icono nombre="adelante" tamano={20} />
        )}
      </View>
    </Tarjeta>
  );
}
