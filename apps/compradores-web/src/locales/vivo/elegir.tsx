'use client';

/**
 * Elegir boleto sin salir del en vivo: una hoja sobre el video, que sigue sonando. La cuadrícula, la reserva, los límites y
 * el pago son los de siempre (`selector`, `useReservar`); aquí solo se acomodan en la hoja.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ErrorDatos, MAXIMO_NUMEROS, miles, pesos, validarNumeroBuscado, type BloqueNumeros, type FrenoDeCompra, type Numero, type RangoNumeros, type Rifa } from '@clover/datos-compradores';
import { aLoSumo } from '@clover/tokens/red';
import { Aviso, Icono } from '@clover/ui-web';
import { obtenerRepositorio, useRepositorio } from '@/datos/proveedor';
import { CompraCerca, DialogoFreno } from '@/locales/control/en-compra';
import { minimoDe } from '@/locales/compra2026/minimo';
import { useReservar, type FalloReserva } from '@/locales/compra2026/reservar';
import { NoSeVendeAqui, PedirUbicacion } from '@/locales/compra2026/ubicacion-pago';
import { estadoVisible } from '@/locales/estados-numero';
import { useConteosEnVivo } from '@/locales/f1/comun';
import { memoria } from '@/locales/f1/memoria';
import { BloquesMil, ColumnaBloques, Cuadricula } from '@/locales/f1/selector';
import { Dialogo, EstadoErrorCarga } from '@/locales/kit';
import { pedirUbicacion } from '@/locales/registro/ubicacion';
import { AvisoVentasEnPausa } from '@/locales/ventas-pausa';

const CIEN = 100;
const MIL = 1000;
const TANDA = 20;
/** En una rifa muy movida los conteos llegan seguidos: se relee máximo cada tanto. */
const RELEER_MS = 2500;
const SIN_RED = 'Sin conexión. Los números pueden haber cambiado.';

/** El bloque de 1.000 (null: escogiéndolo) y, dentro, el de 100. */
type Lugar = { mil: number | null; cien: number };
const lugarDe = (n: number): Lugar => ({ mil: Math.floor(n / MIL), cien: Math.floor((n % MIL) / CIEN) });
const lista = (nums: string[]) => (nums.length <= 1 ? (nums[0] ?? '') : `${nums.slice(0, -1).join(', ')} y ${nums[nums.length - 1]}`);

/** Lo que quedó escogido y sigue libre, y por dónde empezar a mirar. */
async function empezar(rifa: Rifa): Promise<{ elegidos: string[]; lugar: Lugar }> {
  const repo = obtenerRepositorio();
  const pedidos = memoria.seleccion(rifa.id).slice(0, MAXIMO_NUMEROS);
  const elegidos: string[] = [];
  // De a diez: una compra puede traer hasta cien.
  for (let i = 0; i < pedidos.length; i += 10) {
    const grupo = await Promise.all(pedidos.slice(i, i + 10).map((n) => repo.buscarNumero(rifa.id, n).catch(() => null)));
    for (const n of grupo) if (n?.estado === 'disponible') elegidos.push(n.numero);
  }
  if (elegidos[0]) return { elegidos, lugar: lugarDe(Number(elegidos[0])) };
  const conLibres = (b: BloqueNumeros) => b.disponibles > 0;
  const primero = async (rango: RangoNumeros, tamano: number) => Number((await repo.bloques(rifa.id, rango, tamano)).find(conLibres)?.desde ?? rango.desde);
  const todo = { desde: 0, hasta: rifa.cantidadBoletos - 1 };
  const mil = rifa.cantidadBoletos > MIL ? await primero(todo, MIL) : 0;
  return { elegidos, lugar: lugarDe(await primero({ desde: mil, hasta: Math.min(todo.hasta, mil + MIL - 1) }, CIEN)) };
}

export function ElegirBoleto({ rifa, disponibles, ruta, legal, alCerrar }: { rifa: Rifa; disponibles: number; ruta: string; legal: string; alCerrar: () => void }) {
  const repo = useRepositorio();
  const { id, cantidadBoletos: cantidad } = rifa;
  const grande = cantidad > MIL;
  const minimo = minimoDe(rifa, disponibles);
  const reservar = useReservar(id, ruta);

  const [lugar, setLugar] = useState<Lugar | null>(null);
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [leido, setLeido] = useState<{ clave: string; bloques: BloqueNumeros[]; celdas: Numero[] } | null>(null);
  const [error, setError] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const [tandas, setTandas] = useState(1);
  const [foco, setFoco] = useState(0);
  const [enfocar, setEnfocar] = useState(0);
  const [resaltado, setResaltado] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'info' | 'error'; texto: string } | null>(null);
  const [reservando, setReservando] = useState(false);
  const [freno, setFreno] = useState<FrenoDeCompra | null>(null);
  const [fallo, setFallo] = useState<Extract<FalloReserva, { tipo: 'pausa' | 'lugar' }> | null>(null);
  const [ubicacion, setUbicacion] = useState<'confirma' | 'no' | null>(null);

  useEffect(() => {
    if (lugar) return;
    let vigente = true;
    empezar(rifa).then(
      (r) => {
        if (!vigente) return;
        setElegidos(r.elegidos);
        setLugar(r.lugar);
      },
      () => vigente && setError(true),
    );
    return () => {
      vigente = false;
    };
    // Solo al abrir y al reintentar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, vuelta]);

  // Los conteos en vivo dicen cuándo volver a mirar lo que está en pantalla.
  const [relectura] = useState(() => aLoSumo(() => setVuelta((v) => v + 1), RELEER_MS));
  useEffect(() => relectura.parar, [relectura]);
  useConteosEnVivo(repo, id, true, relectura.pedir);

  const rangos = useMemo(() => {
    if (!lugar) return null;
    const todo = { desde: 0, hasta: cantidad - 1 };
    if (lugar.mil === null) return { bloques: todo, celdas: null };
    const bloques = { desde: lugar.mil * MIL, hasta: Math.min(todo.hasta, (lugar.mil + 1) * MIL - 1) };
    const desde = Math.min(bloques.desde + lugar.cien * CIEN, bloques.hasta);
    return { bloques, celdas: { desde, hasta: Math.min(bloques.hasta, desde + CIEN - 1) } };
  }, [lugar, cantidad]);
  const clave = rangos && JSON.stringify(rangos);

  const elegidosAhora = useRef(elegidos);
  const reservandoAhora = useRef(false);
  const claveLeida = useRef<string | null>(null);
  useEffect(() => {
    elegidosAhora.current = elegidos;
    if (lugar) memoria.guardarSeleccion(id, elegidos);
  }, [elegidos, id, lugar]);

  useEffect(() => {
    if (!rangos || !clave) return;
    let vigente = true;
    Promise.all([repo.bloques(id, rangos.bloques, rangos.celdas ? CIEN : MIL), rangos.celdas ? repo.numeros(id, rangos.celdas) : []]).then(
      ([bloques, celdas]) => {
        if (!vigente) return;
        claveLeida.current = clave;
        setLeido({ clave, bloques, celdas });
        setError(false);
        setAviso((a) => (a?.texto === SIN_RED ? null : a));
        // Mientras se reserva, los míos ya salen reservados: no son de otra persona.
        if (reservandoAhora.current) return;
        const perdidos = elegidosAhora.current.filter((n) => celdas.some((c) => c.numero === n && c.estado !== 'disponible'));
        if (perdidos.length === 0) return;
        setElegidos((e) => e.filter((n) => !perdidos.includes(n)));
        setAviso({ tipo: 'info', texto: textoTomados(perdidos) });
      },
      () => {
        if (!vigente) return;
        if (claveLeida.current === clave) setAviso({ tipo: 'error', texto: SIN_RED });
        else setError(true);
      },
    );
    return () => {
      vigente = false;
    };
  }, [clave, rangos, repo, id, vuelta]);

  const alDia = leido && leido.clave === clave ? leido : null;
  const escogeMil = grande && lugar?.mil === null;

  const irA = (numero: string) => {
    setLugar(lugarDe(Number(numero)));
    setFoco(Number(numero) % CIEN);
    setResaltado(numero);
  };
  const cambiarBloque = (paso: 1 | -1) => {
    const inicio = (rangos?.celdas?.desde ?? 0) + paso * CIEN;
    if (inicio < 0 || inicio >= cantidad) return;
    setLugar(lugarDe(inicio));
    setFoco(0);
  };

  const elegir = (n: Numero) => {
    setAviso(null);
    if (elegidos.includes(n.numero)) return setElegidos(elegidos.filter((x) => x !== n.numero));
    const estado = estadoVisible(n);
    if (n.reservaId) return setAviso({ tipo: 'info', texto: `El ${n.numero} está guardado para ti. Falta pagarlo.` });
    if (estado === 'tuyo') return setAviso({ tipo: 'info', texto: `El ${n.numero} ya es tuyo.` });
    if (estado === 'reservado') return setAviso({ tipo: 'info', texto: `El ${n.numero} está reservado. Si no se paga a tiempo, vuelve a estar disponible.` });
    if (estado !== 'disponible') return setAviso({ tipo: 'info', texto: `El ${n.numero} ya se vendió.` });
    if (elegidos.length >= MAXIMO_NUMEROS) return setAviso({ tipo: 'info', texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.` });
    setElegidos([...elegidos, n.numero].sort());
  };

  const buscar = async () => {
    const mal = validarNumeroBuscado(texto, cantidad, rifa.cifras);
    if (mal) return setErrorBusqueda(mal);
    try {
      const n = await repo.buscarNumero(id, texto);
      irA(n.numero);
      setTexto('');
      if (!elegidos.includes(n.numero)) elegir(n);
    } catch (e) {
      setErrorBusqueda(e instanceof ErrorDatos ? e.message : 'Escribe un número.');
    }
  };

  const completar = async () => {
    try {
      const nuevos = await repo.alAzar(id, minimo - elegidos.length, elegidos);
      setElegidos([...elegidos, ...nuevos].sort());
      if (nuevos[0]) irA(nuevos[0]);
      setAviso({ tipo: 'info', texto: `Te elegimos el ${lista(nuevos)}.` });
    } catch {
      setAviso({ tipo: 'error', texto: SIN_RED });
    }
  };

  const seguir = async (numeros: string[]) => {
    setReservando(true);
    reservandoAhora.current = true;
    setAviso(null);
    const f = await reservar(numeros);
    // Si quedó, la página del pago ya se está abriendo: el botón sigue ocupado.
    if (!f) return;
    setReservando(false);
    reservandoAhora.current = false;
    if (f.tipo === 'freno') setFreno(f.freno);
    else if (f.tipo === 'pausa' || f.tipo === 'lugar') setFallo(f);
    else if (f.tipo === 'ubicacion') setUbicacion('confirma');
    else if (f.tipo === 'tomados') {
      setElegidos(f.libres);
      setAviso({ tipo: 'info', texto: textoTomados(f.ocupados) });
      setVuelta((v) => v + 1);
    } else setAviso({ tipo: 'error', texto: f.tipo === 'conexion' ? SIN_RED : f.texto });
  };

  const darUbicacion = async () => {
    setReservando(true);
    const { ubicacion: punto } = await pedirUbicacion();
    setReservando(false);
    if (!punto) return setUbicacion('no');
    setUbicacion(null);
    void seguir(elegidos);
  };

  const n = elegidos.length;
  const total = n * rifa.precioBoleto;
  const faltan = minimo - n;
  const aparte = ubicacion !== null || fallo?.tipo === 'lugar';
  const pie = aparte ? undefined : (
    <>
      <CompraCerca total={total} {...(rifa.moneda ? { moneda: rifa.moneda } : {})} />
      <div className="cv-elige__pie">
        <p aria-live="polite">
          <span>{n === 0 && minimo > 1 ? `Desde ${minimo} boletos` : `${n} ${n === 1 ? 'boleto' : 'boletos'}`}</span>
          <b>{pesos(total, rifa.moneda)}</b>
        </p>
        {faltan > 0 && minimo > 1 ? (
          <button type="button" className="cl-btn" onClick={() => void completar()}>
            <Icono nombre="azar" tamano={20} />
            {n === 0 ? `Dame ${minimo} al azar` : 'Completar al azar'}
          </button>
        ) : (
          <button type="button" className="cl-btn cl-btn--compra" disabled={n === 0 || reservando || fallo?.tipo === 'pausa'} onClick={() => void seguir(elegidos)}>
            {reservando ? 'Reservando…' : 'Seguir al pago'}
          </button>
        )}
      </div>
      <p className="cv-legal">{legal}</p>
    </>
  );

  return (
    <>
      <Dialogo abierto alCerrar={alCerrar} titulo="Elige tu boleto" className="cv-hoja cv-elige" pie={pie}>
        {ubicacion ? (
          <PedirUbicacion paso={{ tipo: ubicacion }} lugar={rifa.lugar} pidiendo={reservando} alUsar={() => void darUbicacion()} alDejar={() => setUbicacion(null)} />
        ) : fallo?.tipo === 'lugar' ? (
          <NoSeVendeAqui lugares={fallo.lugares} rifaId={id} />
        ) : (
          <>
            <p className="cv-elige__rifa">
              <span translate="no">{rifa.nombre}</span>
              {' · '}
              <span>{`${miles(disponibles)} disponibles`}</span>
            </p>
            <form
              className={`cl-campo${errorBusqueda ? ' is-error' : ''}`}
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                void buscar();
              }}
            >
              <label className="cl-entrada cl-entrada--buscar">
                <Icono nombre="buscar" tamano={20} />
                <input
                  type="text"
                  inputMode="numeric"
                  enterKeyHint="search"
                  maxLength={rifa.cifras}
                  placeholder="Busca un número"
                  aria-label="Busca un número"
                  aria-describedby={errorBusqueda ? 'cv-error-busqueda' : undefined}
                  aria-invalid={errorBusqueda ? true : undefined}
                  value={texto}
                  onChange={(e) => {
                    setTexto(e.target.value.replace(/\D/g, ''));
                    setErrorBusqueda(null);
                  }}
                />
              </label>
              {errorBusqueda && (
                <p className="cl-campo__error" id="cv-error-busqueda" role="alert">
                  <Icono nombre="alerta" tamano={16} />
                  {errorBusqueda}
                </p>
              )}
            </form>
            {fallo?.tipo === 'pausa' && <AvisoVentasEnPausa pausa={fallo.pausa} />}
            {aviso && <Aviso tono={aviso.tipo === 'error' ? 'alerta' : 'info'}>{aviso.texto}</Aviso>}
            {error ? (
              <EstadoErrorCarga
                nivel={2}
                titulo="No pudimos cargar los números"
                alReintentar={() => {
                  setError(false);
                  setVuelta((v) => v + 1);
                }}
              />
            ) : escogeMil ? (
              <>
                <BloquesMil bloques={alDia?.bloques ?? null} cuantos={tandas * TANDA} alElegir={(mil) => setLugar({ mil, cien: 0 })} />
                {(alDia?.bloques.length ?? 0) > tandas * TANDA && (
                  <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setTandas((x) => x + 1)}>
                    Ver más bloques
                  </button>
                )}
              </>
            ) : (
              <>
                {cantidad > CIEN && (
                  <ColumnaBloques
                    bloques={alDia?.bloques ?? leido?.bloques ?? null}
                    activo={lugar?.cien ?? 0}
                    titulo="Bloques"
                    alElegir={(cien) => {
                      if (lugar) setLugar({ ...lugar, cien });
                      setFoco(0);
                      setEnfocar((x) => x + 1);
                    }}
                  />
                )}
                {grande && (
                  <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto cv-elige__bloque" onClick={() => setLugar({ mil: null, cien: 0 })}>
                    Cambiar de bloque
                  </button>
                )}
                {alDia ? (
                  <Cuadricula
                    celdas={alDia.celdas}
                    elegidos={elegidos}
                    columnas={4}
                    foco={Math.min(foco, alDia.celdas.length - 1)}
                    alFoco={setFoco}
                    alElegir={elegir}
                    alCambiarBloque={cambiarBloque}
                    resaltado={resaltado}
                    etiqueta="Números"
                    enfocar={enfocar}
                  />
                ) : (
                  <div className="cw-num__grilla" role="status" aria-label="Cargando los números">
                    {[0, 1, 2].map((f) => (
                      <div key={f} aria-hidden="true">
                        {[0, 1, 2, 3].map((c) => (
                          <span key={c} className="cl-esqueleto cl-numero" />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Dialogo>
      {freno && (
        <DialogoFreno
          freno={freno}
          rifa={rifa}
          llevando={reservando}
          alCerrar={() => setFreno(null)}
          {...(freno.tipo === 'limite' && freno.alcanzan >= minimo
            ? {
                alLlevar: (cuantos: number) => {
                  const caben = elegidos.slice(0, cuantos);
                  setFreno(null);
                  setElegidos(caben);
                  void seguir(caben);
                },
              }
            : {})}
        />
      )}
    </>
  );
}

function textoTomados(nums: string[]): string {
  return nums.length === 1 ? `Alguien reservó el ${nums[0]} antes que tú. Lo quitamos de tu selección.` : `Alguien reservó el ${lista(nums)} antes que tú. Los quitamos de tu selección.`;
}
