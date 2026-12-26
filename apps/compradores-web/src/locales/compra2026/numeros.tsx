'use client';

/**
 * Elegir números cuando hay compra mínima o la rifa es un combo grande (tableros NumerosMinimo, NumerosMinimoDiez,
 * NumerosMinimoListo, NumerosMinimoUltimos y NumerosCombo). La página `/rifas/[rifa]/numeros` lleva el estado.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAXIMO_NUMEROS, fecha, hora, miles, nombreLoteria, numeroBoleto, pesos, type Rifa } from '@clover/datos-compradores';
import { CantidadBoletos, Etiqueta, Icono, NumerosElegidos, Segmentado } from '@clover/ui-web';
import { FotoRifa } from '@/locales/kit';
import { useRepositorio } from '@/datos/proveedor';
import { estadoVisible } from '@/locales/estados-numero';
import { cuantosPremios } from './combo';
import { IconoLugar } from './iconos';

export type ModoNumeros = 'azar' | 'mano';

export function ComoElegir({ modo, alCambiar }: { modo: ModoNumeros; alCambiar: (m: ModoNumeros) => void }) {
  return (
    <Segmentado
      className="cw-modo"
      etiqueta="Cómo eliges tus números"
      opciones={[
        { clave: 'azar', etiqueta: 'Al azar' },
        { clave: 'mano', etiqueta: 'Yo los elijo' },
      ]}
      activa={modo}
      alCambiar={alCambiar}
    />
  );
}

/** Cuántos boletos, y los que salieron al azar. */
export function AzarConMinimo({
  cantidad,
  minimo,
  libres,
  numeros,
  alCambiarCantidad,
  alCambiarNumeros,
}: {
  cantidad: number;
  minimo: number;
  libres: number;
  numeros: string[];
  alCambiarCantidad: (n: number) => void;
  alCambiarNumeros: () => void;
}) {
  return (
    <>
      <div className="cw-cuantos cw-tarjeta">
        <CantidadBoletos cantidad={cantidad} alCambiar={alCambiarCantidad} minimo={minimo} maximo={Math.min(libres, MAXIMO_NUMEROS)} atajos={[minimo, minimo * 2, minimo * 4]} />
      </div>
      <div className="cw-cuantos__titulo">
        <h2 className="cw-num__h2">Tus números</h2>
        <button type="button" className="cl-btn cl-btn--suave cl-btn--compacto" onClick={alCambiarNumeros}>
          <Icono nombre="azar" tamano={20} />
          Cambiar
        </button>
      </div>
      <ul className="cw-cuantos__numeros" aria-live="polite" aria-label="Números que te salieron">
        {Array.from({ length: cantidad }, (_, i) => (
          <li key={numeros[i] ?? `falta-${i}`}>{numeros[i] ? <span className="cl-numero is-seleccionado">{numeros[i]}</span> : <span className="cl-esqueleto cl-numero" />}</li>
        ))}
      </ul>
    </>
  );
}

/** A mano: los que llevas y cuántos faltan para el mínimo. */
export function LlevasDe({ numeros, minimo, alQuitar, alPorQue }: { numeros: string[]; minimo: number; alQuitar: (n: string) => void; alPorQue: () => void }) {
  return (
    <div className="cw-llevas">
      <NumerosElegidos numeros={numeros} minimo={minimo} alQuitar={alQuitar} />
      <button type="button" className="cl-enlace cw-llevas__porque" onClick={alPorQue}>
        Por qué {minimo}
      </button>
    </div>
  );
}

/** Quedan menos boletos que el mínimo: se venden sueltos. */
export function UltimosNumeros({ rifa, libres, elegidos, alAlternar, vuelta }: { rifa: Rifa; libres: number; elegidos: string[]; alAlternar: (n: string) => void; /** Cambia cuando cambia la disponibilidad. */ vuelta: number }) {
  const repo = useRepositorio();
  const [numeros, setNumeros] = useState<string[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const id = rifa.id;
  useEffect(() => {
    let vigente = true;
    // Pedir al azar tantos como quedan los trae todos.
    repo.alAzar(id, libres).then(
      (n) => {
        if (!vigente) return;
        setNumeros([...n].sort());
        setFallo(false);
      },
      () => vigente && setFallo(true),
    );
    return () => {
      vigente = false;
    };
  }, [repo, id, libres, vuelta]);
  const opciones = libres === 1 ? 'Es el último.' : `Como son menos de ${rifa.compraMinima ?? 1}, llévate los que quieras: ${Array.from({ length: libres - 1 }, (_, i) => i + 1).join(', ')} o los ${libres}.`;
  return (
    <>
      <div className="cw-ultimos__cabeza cl-bloque cl-bloque--menta">
        <h1>{libres === 1 ? 'Queda 1 boleto' : `Quedan ${libres} boletos`}</h1>
        <p>{opciones}</p>
      </div>
      {fallo && !numeros ? (
        <p className="cw-num__apoyo" role="alert">
          No pudimos cargar los últimos números. Revisa tu conexión.
        </p>
      ) : (
        <ul className="cw-ultimos" aria-label="Los últimos">
          {(numeros ?? Array.from({ length: libres }, () => '')).map((n, i) => (
            <li key={n || i}>
              {n ? (
                <label className="cw-ultimos__uno cl-casilla">
                  <input type="checkbox" checked={elegidos.includes(n)} onChange={() => alAlternar(n)} />
                  <span className={`cl-numero ${elegidos.includes(n) ? 'is-seleccionado' : 'is-libre'}`}>{n}</span>
                </label>
              ) : (
                <span className="cl-esqueleto cw-ultimos__uno" />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const OTROS = 15;

/** Un combo de miles de boletos: escribe el tuyo o deja que salga al azar. */
export function NumeroDeCombo({ rifa, elegido, libres, alElegir, alVerTodos }: { rifa: Rifa; elegido: string | undefined; libres: number; alElegir: (n: string | null) => void; alVerTodos: () => void }) {
  const repo = useRepositorio();
  const [texto, setTexto] = useState(elegido ?? '');
  const [ocupado, setOcupado] = useState<{ numero: string; texto: string } | null>(null);
  const [otros, setOtros] = useState<string[] | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [fallo, setFallo] = useState(false);
  const { id, cifras } = rifa;
  const ultimo = useRef('');

  useEffect(() => {
    let vigente = true;
    repo.alAzar(id, Math.min(OTROS, Math.max(1, libres))).then(
      (n) => {
        if (vigente) {
          setOtros(n);
          setFallo(false);
        }
      },
      () => vigente && setFallo(true),
    );
    return () => {
      vigente = false;
    };
    // `libres` no: un cambio de conteos no debe barajar lo que la persona está mirando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, id, vuelta]);

  const escribir = async (valor: string) => {
    const limpio = valor.replace(/\D/g, '').slice(0, cifras);
    setTexto(limpio);
    setOcupado(null);
    ultimo.current = limpio;
    if (limpio.length < cifras) return alElegir(null);
    try {
      const n = await repo.buscarNumero(id, limpio);
      if (ultimo.current !== limpio) return;
      const visible = estadoVisible(n);
      if (visible === 'disponible') return alElegir(n.numero);
      alElegir(null);
      setOcupado({ numero: n.numero, texto: visible === 'reservado' ? 'Está reservado' : visible === 'tuyo' ? 'Ya es tuyo' : 'Ya se vendió' });
    } catch {
      if (ultimo.current === limpio) setOcupado({ numero: limpio, texto: 'No pudimos mirarlo' });
    }
  };
  const poner = (n: string) => {
    ultimo.current = n;
    setTexto(n);
    setOcupado(null);
    alElegir(n);
  };
  const azar = async () => {
    try {
      const [n] = await repo.alAzar(id, 1, elegido ? [elegido] : []);
      if (n) poner(n);
    } catch {
      setOcupado({ numero: '', texto: 'Sin conexión' });
    }
  };

  return (
    <>
      <div className="cw-uncombo__caja">
        <label className="cw-uncombo__buscar">
          <Icono nombre="buscar" />
          <span className="cl-oculto">Escribe tu número, de {cifras} cifras</span>
          <input type="text" inputMode="numeric" autoComplete="off" placeholder={`Ej.: ${numeroBoleto(427, cifras)}`} maxLength={cifras} value={texto} onChange={(e) => void escribir(e.target.value)} />
        </label>
        <span role="status" className="cw-uncombo__estado">
          {elegido && elegido === texto ? (
            <Etiqueta tono="exito" icono="check">
              Está libre
            </Etiqueta>
          ) : (
            ocupado && <Etiqueta tono="pendiente">{ocupado.texto}</Etiqueta>
          )}
        </span>
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => void azar()}>
          <Icono nombre="azar" tamano={20} />
          Uno al azar
        </button>
      </div>
      {elegido && (
        <div className="cw-uncombo__tuyo cw-solo-celular">
          <h2 className="cw-num__h2">Tu número</h2>
          <p>
            <span className="cl-numero is-seleccionado">{elegido}</span>
            <span>Al continuar lo guardamos a tu nombre mientras pagas.</span>
          </p>
        </div>
      )}
      <div className="cw-cuantos__titulo">
        <h2 className="cw-num__h2">Otros libres</h2>
        <button type="button" className="cl-enlace" onClick={() => setVuelta((v) => v + 1)}>
          Cambiar
        </button>
      </div>
      {fallo && !otros ? (
        <p className="cw-num__apoyo" role="alert">
          No pudimos cargar los números. Revisa tu conexión.
        </p>
      ) : (
        <div className="cw-uncombo__otros">
          {otros
            ? otros.map((n) => (
                <button key={n} type="button" className={`cl-numero ${n === elegido ? 'is-seleccionado' : 'is-libre'}`} aria-pressed={n === elegido} onClick={() => poner(n)}>
                  {n}
                </button>
              ))
            : Array.from({ length: OTROS }, (_, i) => <span key={i} className="cl-esqueleto cl-numero" />)}
        </div>
      )}
      <p className="cw-num__apoyo cw-uncombo__nota">
        Hay {miles(libres)} números libres, del {numeroBoleto(0, cifras)} al {numeroBoleto(rifa.cantidadBoletos - 1, cifras)}. Escribe el tuyo o deja que salga al azar.{' '}
        <button type="button" className="cl-enlace" onClick={alVerTodos}>
          Ver todos y llevar varios
        </button>
      </p>
      <p className="cw-uncombo__si-sale cw-solo-celular">
        <IconoLugar nombre="corona" />
        Si sale, te llevas los {cuantosPremios(rifa)} premios.
      </p>
    </>
  );
}

/** El bloque negro del combo: qué rifa es, tu número y el total. Sirve al elegir y al pagar. */
export function ResumenDeCombo({ rifa, numeros, children }: { rifa: Rifa; numeros: string[]; children?: ReactNode }) {
  const n = numeros.length;
  return (
    <div className="cw-res-combo cl-bloque cl-bloque--negro">
      <div className="cw-res-combo__rifa">
        <span className="cw-res-combo__foto">
          <FotoRifa rifa={rifa} chica />
        </span>
        <p>
          <b>Combo de {cuantosPremios(rifa)} premios</b>
          <small>
            {fecha(rifa.fechaSorteo)} · {hora(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria).replace(/^Lotería de(l)? /, '')}
          </small>
        </p>
      </div>
      <div className="cw-res-combo__fila">
        <span className="cw-res-combo__numeros">
          {numeros.slice(0, 6).map((x) => (
            <span key={x} className="cl-numero is-ganador">
              {x}
            </span>
          ))}
          {n > 6 && <small>y {n - 6} más</small>}
          {n === 0 && <small>Elige tu número</small>}
        </span>
        <p>
          <small>{n === 0 ? 'Boleto' : `Total por ${n} ${n === 1 ? 'boleto' : 'boletos'}`}</small>
          <b>{pesos(rifa.precioBoleto * Math.max(1, n))}</b>
        </p>
      </div>
      {children}
    </div>
  );
}

