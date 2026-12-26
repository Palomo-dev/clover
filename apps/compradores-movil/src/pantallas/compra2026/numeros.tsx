/**
 * Elegir números cuando hay compra mínima o la rifa es un combo grande (tableros NumerosMinimo, NumerosMinimoDiez,
 * NumerosMinimoUltimos y NumerosCombo). La cuadrícula para elegir a mano sigue en C4.
 */
import { cantidad as contar, DURACION_RESERVA_MS, ErrorDatos, MAXIMO_NUMEROS, miles, numeroBoleto, pesos, type EstadoNumero, type Rifa } from "@clover/datos-compradores";
import { CantidadBoletos, CeldaNumero, Entrada, Icono as IconoBase, useReducirMovimiento } from "@clover/ui-movil";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useRepositorio } from "@/datos/repositorio";
import { Aviso, Boton, Desplazable, Dock, Enlace, Esqueleto, Etiqueta, LineaResponsable, Segmentado, Texto, useTema } from "@/locales";
import { color, espacio, esquina, sombra } from "@/tema";
import { useAvisoPropio } from "../cuenta/piezas";
import { compra } from "../f1/comun/compra";
import { vibrarLeve } from "../f1/comun/piezas";
import { teLlevas } from "./combo";
import { IconoLugar } from "./iconos";
import { CompraCerca } from "../control/enCompra";
import { DialogoConflicto, useReservar, type ConflictoReserva } from "./reservar";

export type ModoNumeros = "azar" | "mano";
const MINUTOS_RESERVA = Math.round(DURACION_RESERVA_MS / 60000);
const SIN_CONEXION = "Sin conexión. Los números pueden haber cambiado.";

export function ComoElegir({ modo, onCambio }: { modo: ModoNumeros; onCambio: (m: ModoNumeros) => void }) {
  return (
    <Segmentado
      etiqueta="Cómo eliges tus números"
      opciones={[
        { valor: "azar", texto: "Al azar" },
        { valor: "mano", texto: "Yo los elijo" },
      ]}
      valor={modo}
      onCambio={onCambio}
    />
  );
}

/** Celdas en filas iguales; las que faltan para completar la última quedan vacías. */
function Rejilla({ columnas, children }: { columnas: number; children: ReactNode[] }) {
  const filas: ReactNode[][] = [];
  for (let i = 0; i < children.length; i += columnas) filas.push(children.slice(i, i + columnas));
  return (
    <View style={{ gap: 9 }}>
      {filas.map((fila, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 9 }}>
          {Array.from({ length: columnas }, (_, k) => (
            <View key={k} style={{ flex: 1 }}>
              {fila[k] ?? null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function TituloConAccion({ titulo, accion }: { titulo: string; accion?: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: espacio[2] }}>
      <Texto nivel="h2" accessibilityRole="header">
        {titulo}
      </Texto>
      {accion}
    </View>
  );
}

function SinRed({ texto = SIN_CONEXION, onReintentar }: { texto?: string; onReintentar: () => void }) {
  return (
    <Aviso tono="alerta">
      <View style={{ gap: espacio[2] }}>
        <Texto>{texto}</Texto>
        <Enlace onPress={onReintentar}>Reintentar</Enlace>
      </View>
    </Aviso>
  );
}

const detalleTotal = (n: number, rifa: Rifa) => (n === 1 ? "1 boleto" : `${n} boletos de ${pesos(rifa.precioBoleto, rifa.moneda)}`);
const nombreReservar = (n: number, rifa: Rifa) => `Reservar ${contar(n, "número")} por ${pesos(rifa.precioBoleto * n, rifa.moneda)} de ${rifa.nombre}`;

/* ---------- Al azar, con mínimo ---------- */

/** Cuántos boletos, y los que salieron al azar. */
export function AlAzarConMinimo({ rifa, minimo, libres, cantidadInicial, onModo }: { rifa: Rifa; minimo: number; libres: number; cantidadInicial?: number; onModo: (m: ModoNumeros) => void }) {
  const repo = useRepositorio();
  const reducir = useReducirMovimiento();
  const maximo = Math.min(libres, MAXIMO_NUMEROS);
  const [guardados] = useState(() => compra.seleccion(rifa.id));
  const [cuantos, setCuantos] = useState(() => Math.min(maximo, Math.max(minimo, cantidadInicial ?? guardados.length)));
  const [numeros, setNumeros] = useState<string[]>(guardados);
  const [fallo, setFallo] = useState<string | null>(null);
  const [conflicto, setConflicto] = useState<ConflictoReserva | null>(null);
  /* Los que otra persona reservó mientras tanto: no se vuelven a proponer. */
  const idos = useRef<string[]>([]);
  const aviso = useAvisoPropio();
  const visibles = numeros.slice(0, cuantos);
  const faltan = cuantos - visibles.length;

  const reserva = useReservar(rifa, {
    alReservar: () => setNumeros([]),
    alConflicto: (c) => {
      idos.current = [...idos.current, ...c.ocupados];
      setNumeros(c.quedan);
      setConflicto(c);
    },
    alAvisar: aviso.mostrar,
    alPerderConexion: () => setFallo(SIN_CONEXION),
  });

  /* Pide solo los que faltan; con un conflicto a la vista, espera lo que decida la persona. */
  useEffect(() => {
    if (faltan <= 0 || fallo || conflicto) return;
    let vigente = true;
    const base = numeros.slice(0, cuantos);
    repo.alAzar(rifa.id, faltan, [...base, ...idos.current]).then(
      (nuevos) => {
        if (!vigente) return;
        if (nuevos.length < faltan) setFallo("Ya no quedan tantos números libres.");
        if (nuevos.length > 0) setNumeros([...base, ...nuevos]);
      },
      () => vigente && setFallo(SIN_CONEXION),
    );
    return () => {
      vigente = false;
    };
  }, [faltan, cuantos, numeros, fallo, conflicto, repo, rifa.id]);

  useEffect(() => compra.guardarSeleccion(rifa.id, numeros.slice(0, cuantos)), [numeros, cuantos, rifa.id]);

  if (reserva.pantalla) return reserva.pantalla;
  const listo = faltan === 0;
  return (
    <>
      <Desplazable contentContainerStyle={{ gap: espacio[6], paddingTop: espacio[1] }}>
        <ComoElegir modo="azar" onCambio={onModo} />
        <CantidadBoletos
          cantidad={cuantos}
          alCambiar={(n) => {
            setFallo(null);
            setCuantos(n);
          }}
          minimo={minimo}
          maximo={maximo}
          atajos={[minimo, minimo * 2, minimo * 4]}
        />
        <View style={{ gap: espacio[3] }}>
          <TituloConAccion
            titulo="Tus números"
            accion={
              <Boton
                variante="suave"
                compacto
                icono="azar"
                etiqueta="Cambiar los números"
                onPress={() => {
                  vibrarLeve();
                  setFallo(null);
                  setNumeros([]);
                }}
              >
                Cambiar
              </Boton>
            }
          />
          {fallo ? <SinRed texto={fallo} onReintentar={() => setFallo(null)} /> : null}
          <View accessibilityLiveRegion="polite" accessibilityLabel="Números que te salieron">
            <Rejilla columnas={3}>
              {Array.from({ length: cuantos }, (_, i) =>
                visibles[i] ? <CeldaNumero key={visibles[i]} estatico reducir={reducir} numero={visibles[i]} estado="seleccionado" /> : <Esqueleto key={`falta-${i}`} alto={52} style={esquina.celda} />,
              )}
            </Rejilla>
          </View>
        </View>
        <LineaResponsable />
      </Desplazable>
      <Dock encima={<CompraCerca total={rifa.precioBoleto * cuantos} moneda={rifa.moneda} />} total={pesos(rifa.precioBoleto * cuantos, rifa.moneda)} detalle={detalleTotal(cuantos, rifa)}>
        <Boton variante="compra" iconoFinal="adelante" deshabilitado={!listo} cargando={reserva.reservando} onPress={() => void reserva.reservar(visibles)} etiqueta={nombreReservar(cuantos, rifa)}>
          {`Reservar ${cuantos}`}
        </Boton>
      </Dock>
      {aviso.nodo}
      {reserva.hoja}
      <DialogoConflicto
        conflicto={conflicto}
        minimo={minimo}
        onReservar={(quedan) => {
          setConflicto(null);
          setCuantos(quedan.length);
          void reserva.reservar(quedan);
        }}
        /* Al cerrar el diálogo se piden solos los que faltan. */
        onCompletar={() => setConflicto(null)}
        onCerrar={() => {
          setConflicto(null);
          onModo("mano");
        }}
      />
    </>
  );
}

/* ---------- Los últimos ---------- */

/** Quedan menos boletos que el mínimo: se venden sueltos. */
export function UltimosNumeros({ rifa, libres }: { rifa: Rifa; libres: number }) {
  const repo = useRepositorio();
  const tema = useTema();
  const reducir = useReducirMovimiento();
  const [numeros, setNumeros] = useState<string[] | null>(null);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [fallo, setFallo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [conflicto, setConflicto] = useState<ConflictoReserva | null>(null);
  const aviso = useAvisoPropio();
  useEffect(() => {
    let vigente = true;
    /* Pedir al azar tantos como quedan los trae todos. */
    repo.alAzar(rifa.id, libres).then(
      (n) => {
        if (!vigente) return;
        setNumeros([...n].sort());
        setElegidos((e) => e.filter((x) => n.includes(x)));
        setFallo(false);
      },
      () => vigente && setFallo(true),
    );
    return () => {
      vigente = false;
    };
  }, [repo, rifa.id, libres, vuelta]);

  const reserva = useReservar(rifa, {
    alReservar: () => setElegidos([]),
    alConflicto: (c) => {
      setElegidos(c.quedan);
      setConflicto(c);
      setVuelta((v) => v + 1);
    },
    alAvisar: aviso.mostrar,
    alPerderConexion: () => aviso.mostrar(SIN_CONEXION),
  });
  if (reserva.pantalla) return reserva.pantalla;

  const quedan = numeros?.length ?? libres;
  const n = elegidos.length;
  const minimo = rifa.compraMinima ?? 1;
  const opciones =
    quedan === 1 ? "Es el último." : quedan === 2 ? `Como son menos de ${minimo}, llévate los que quieras: 1 o los 2.` : `Como son menos de ${minimo}, llévate los que quieras: ${Array.from({ length: quedan - 1 }, (_, i) => i + 1).join(", ")} o los ${quedan}.`;
  return (
    <>
      <Desplazable contentContainerStyle={{ gap: espacio[6], paddingTop: espacio[1] }}>
        {quedan === 0 ? (
          <View style={[{ backgroundColor: color.energia, padding: 20, gap: espacio[1] }, esquina.bloque]}>
            <Texto nivel="h1" style={{ color: color.sobreEnergia }}>
              Se acabaron los boletos
            </Texto>
            <Texto style={{ color: color.sobreEnergia }}>Otras personas se llevaron los últimos.</Texto>
          </View>
        ) : (
          <>
            <View accessibilityLiveRegion="polite" style={[{ backgroundColor: color.energia, padding: 20, gap: espacio[1] }, esquina.bloque]}>
              <Texto nivel="h1" accessibilityRole="header" style={{ color: color.sobreEnergia }}>
                {quedan === 1 ? "Queda 1 boleto" : `Quedan ${quedan} boletos`}
              </Texto>
              <Texto style={{ color: color.sobreEnergia }}>{opciones}</Texto>
            </View>
            <View style={{ gap: espacio[3] }}>
              <Texto nivel="h2" accessibilityRole="header">
                Los últimos
              </Texto>
              {fallo && !numeros ? (
                <SinRed texto="No pudimos cargar los últimos números. Revisa tu conexión." onReintentar={() => setVuelta((v) => v + 1)} />
              ) : (
                (numeros ?? Array.from({ length: libres }, () => "")).map((x, i) => {
                  if (!x) return <Esqueleto key={i} alto={80} style={esquina.tarjeta} />;
                  const marcado = elegidos.includes(x);
                  return (
                    <Pressable
                      key={x}
                      onPress={() => {
                        vibrarLeve();
                        setElegidos((e) => (e.includes(x) ? e.filter((y) => y !== x) : [...e, x].sort()));
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: marcado }}
                      accessibilityLabel={`Boleto ${x}`}
                      style={({ pressed }) => [
                        { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 78, paddingHorizontal: 14, backgroundColor: tema.superficieElevada, borderWidth: 2, borderColor: marcado ? color.estructura : tema.superficieElevada, opacity: pressed ? 0.8 : 1 },
                        esquina.tarjeta,
                        marcado ? null : sombra.tarjeta,
                      ]}
                    >
                      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <CeldaNumero estatico reducir={reducir} numero={x} estado={marcado ? "seleccionado" : "libre"} ancho={100} />
                      </View>
                      <View style={[{ width: 26, height: 26, alignItems: "center", justifyContent: "center", backgroundColor: marcado ? color.estructura : color.lienzo, borderWidth: 2, borderColor: marcado ? color.estructura : tema.bordeCampo, borderRadius: 7, borderTopRightRadius: 0 }]}>
                        {marcado ? <IconoBase nombre="check" tamano={16} color={color.protagonista} /> : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        )}
        <LineaResponsable />
      </Desplazable>
      <Dock encima={<CompraCerca total={rifa.precioBoleto * n} moneda={rifa.moneda} />} total={pesos(rifa.precioBoleto * Math.max(1, n), rifa.moneda)} detalle={n === 0 ? "cada boleto" : detalleTotal(n, rifa)}>
        <Boton variante="compra" iconoFinal={n > 0 ? "adelante" : undefined} deshabilitado={n === 0} cargando={reserva.reservando} onPress={() => void reserva.reservar(elegidos)} etiqueta={n > 0 ? nombreReservar(n, rifa) : "Elige un boleto"}>
          {n > 0 ? `Reservar ${n}` : "Elige un boleto"}
        </Boton>
      </Dock>
      {aviso.nodo}
      {reserva.hoja}
      <DialogoConflicto
        conflicto={conflicto}
        minimo={1}
        onReservar={(q) => {
          setConflicto(null);
          void reserva.reservar(q);
        }}
        onCompletar={() => setConflicto(null)}
        onCerrar={() => setConflicto(null)}
      />
    </>
  );
}

/* ---------- El número de un combo ---------- */

const OTROS = 8;
const OCUPADO: Record<Exclude<EstadoNumero, "disponible">, string> = { reservado: "Está reservado", tuyo: "Ya es tuyo", vendido: "Ya se vendió" };

/** Un combo de miles de boletos: escribe el tuyo o deja que salga al azar. */
export function NumeroDeCombo({ rifa, libres, inicial, onVerTodos }: { rifa: Rifa; libres: number; inicial?: string; onVerTodos: () => void }) {
  const repo = useRepositorio();
  const reducir = useReducirMovimiento();
  const tema = useTema();
  const { id, cifras } = rifa;
  const [arranque] = useState(() => inicial ?? compra.seleccion(id)[0] ?? "");
  const [texto, setTexto] = useState(arranque);
  const [elegido, setElegido] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [otros, setOtros] = useState<string[] | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [fallo, setFallo] = useState(false);
  const [conflicto, setConflicto] = useState<ConflictoReserva | null>(null);
  const aviso = useAvisoPropio();
  const ultimo = useRef(arranque);

  useEffect(() => compra.guardarSeleccion(id, elegido ? [elegido] : []), [id, elegido]);

  const mirar = async (numero: string) => {
    try {
      const n = await repo.buscarNumero(id, numero);
      if (ultimo.current !== numero) return;
      if (n.estado === "disponible") return setElegido(n.numero);
      setOcupado(OCUPADO[n.estado]);
    } catch (e) {
      if (ultimo.current === numero) setOcupado(e instanceof ErrorDatos && e.codigo === "rango_invalido" ? "No está en esta rifa" : "No pudimos mirarlo");
    }
  };

  /* El número que venía elegido se vuelve a mirar: pudo venderse. */
  useEffect(() => {
    if (arranque.length === cifras) void Promise.resolve(arranque).then(mirar);
    // Solo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let vigente = true;
    repo.alAzar(id, Math.min(OTROS + 1, Math.max(1, libres))).then(
      (n) => {
        if (!vigente) return;
        setOtros(n);
        setFallo(false);
      },
      () => vigente && setFallo(true),
    );
    return () => {
      vigente = false;
    };
    // `libres` no: un cambio de conteos no baraja lo que la persona está mirando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, id, vuelta]);

  const escribir = (valor: string) => {
    const limpio = valor.replace(/\D/g, "").slice(0, cifras);
    setTexto(limpio);
    setOcupado(null);
    setElegido(null);
    ultimo.current = limpio;
    if (limpio.length === cifras) void mirar(limpio);
  };
  const poner = (n: string) => {
    vibrarLeve();
    ultimo.current = n;
    setTexto(n);
    setOcupado(null);
    setElegido(n);
  };
  const azar = async () => {
    try {
      const [n] = await repo.alAzar(id, 1, elegido ? [elegido] : []);
      if (n) poner(n);
      else aviso.mostrar("Ya no quedan números disponibles en esta rifa.");
    } catch {
      aviso.mostrar(SIN_CONEXION);
    }
  };

  const reserva = useReservar(rifa, {
    alReservar: () => {
      setElegido(null);
      setTexto("");
    },
    alConflicto: (c) => {
      setElegido(null);
      setOcupado(OCUPADO.reservado);
      setVuelta((v) => v + 1);
      setConflicto(c);
    },
    alAvisar: aviso.mostrar,
    alPerderConexion: () => aviso.mostrar(SIN_CONEXION),
  });
  if (reserva.pantalla) return reserva.pantalla;

  return (
    <>
      <Desplazable contentContainerStyle={{ gap: espacio[6], paddingTop: espacio[1] }} keyboardShouldPersistTaps="handled">
        <Entrada
          tipo="buscar"
          mono
          etiqueta={`Escribe tu número, de ${cifras} cifras`}
          marcador={`Ej.: ${numeroBoleto(427, cifras)}`}
          valor={texto}
          alCambiar={escribir}
          keyboardType="number-pad"
          maxLength={cifras}
          final={
            <View accessibilityLiveRegion="polite">
              {elegido && elegido === texto ? (
                <Etiqueta tono="exito" icono="check">
                  Está libre
                </Etiqueta>
              ) : ocupado ? (
                <Etiqueta tono="pendiente">{ocupado}</Etiqueta>
              ) : null}
            </View>
          }
        />
        {elegido ? (
          <View style={{ gap: espacio[3] }}>
            <TituloConAccion titulo="Tu número" />
            <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
              <CeldaNumero estatico reducir={reducir} numero={elegido} estado="seleccionado" ancho={105} />
              <Texto nivel="pie" tono="2" style={{ flex: 1 }}>{`Al continuar lo guardamos ${MINUTOS_RESERVA} minutos a tu nombre mientras pagas.`}</Texto>
            </View>
          </View>
        ) : null}
        <View style={{ gap: espacio[3] }}>
          <TituloConAccion titulo="Otros libres" accion={<Enlace onPress={() => setVuelta((v) => v + 1)}>Cambiar</Enlace>} />
          {fallo && !otros ? (
            <SinRed texto="No pudimos cargar los números. Revisa tu conexión." onReintentar={() => setVuelta((v) => v + 1)} />
          ) : (
            <Rejilla columnas={4}>
              {(otros?.filter((n) => n !== elegido).slice(0, OTROS) ?? Array.from({ length: OTROS }, () => "")).map((n, i) =>
                n ? <CeldaNumero key={n} reducir={reducir} numero={n} estado="libre" etiqueta={`Elegir el ${n}`} onPress={() => poner(n)} /> : <Esqueleto key={i} alto={52} style={esquina.celda} />,
              )}
            </Rejilla>
          )}
          <Boton bloque variante="secundario" icono="azar" onPress={() => void azar()}>
            Uno al azar
          </Boton>
          <View style={[{ flexDirection: "row", gap: espacio[3], padding: espacio[4], backgroundColor: color.energia }, esquina.chica]}>
            <IconoLugar nombre="corona" tamano={20} tinta={color.sobreEnergia} />
            <Texto nivel="pie" style={{ flex: 1, color: color.sobreEnergia }}>
              {teLlevas(rifa)}
            </Texto>
          </View>
        </View>
        <View style={{ gap: espacio[2] }}>
          <Texto nivel="pie" style={{ color: tema.textoSecundario }}>{`Hay ${miles(libres)} números libres, del ${numeroBoleto(0, cifras)} al ${numeroBoleto(rifa.cantidadBoletos - 1, cifras)}.`}</Texto>
          <Enlace onPress={onVerTodos}>Ver todos y llevar varios</Enlace>
        </View>
        <LineaResponsable />
      </Desplazable>
      <Dock encima={<CompraCerca total={elegido ? rifa.precioBoleto : 0} moneda={rifa.moneda} />} total={pesos(rifa.precioBoleto, rifa.moneda)} detalle="1 número">
        <Boton deshabilitado={!elegido} cargando={reserva.reservando} onPress={() => elegido && void reserva.reservar([elegido])} etiqueta={elegido ? `Continuar con el ${elegido} por ${pesos(rifa.precioBoleto, rifa.moneda)}` : "Continuar. Elige un número"}>
          Continuar
        </Boton>
      </Dock>
      {aviso.nodo}
      {reserva.hoja}
      <DialogoConflicto conflicto={conflicto} minimo={1} onReservar={() => setConflicto(null)} onCompletar={() => setConflicto(null)} onCerrar={() => setConflicto(null)} />
    </>
  );
}

