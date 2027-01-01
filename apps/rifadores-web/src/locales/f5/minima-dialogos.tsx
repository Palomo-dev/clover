'use client';

/** «¿Desde cuántos boletos?»: la fila de Números y precio, los diálogos para elegirla y la tarjeta de opciones. */
import { useState, type ReactNode } from 'react';
import { agruparMiles, formatearCantidad, formatearPesos } from '@clover/datos-rifadores';
import { Boton, Etiqueta, Icono } from '@clover/ui-web';
import { Dialogo, useCelular } from '@/locales/kit';
import { sinCortar } from './comun';
import { cuantosBoletos, errorMinimo, maximoMinimo, opcionesMinimo, porCompra, precioTopeMinima, SUGERIDO, tablaMinimos } from './minima';
import { ErrorTexto } from './piezas';

type Topes = { topeBoletos: number; topePesos: number };

/** Tarjeta de una opción con radio (gris; la elegida, blanca con borde negro). */
export function OpcionTarjeta({ grupo, titulo, detalle, sello, elegida, bloqueada, alElegir }: { grupo: string; titulo: string; detalle: string; sello?: string; elegida: boolean; bloqueada?: boolean; alElegir?: () => void }) {
  return (
    <label className={`rw-mi-opcion${elegida ? ' is-elegida' : ''}${bloqueada ? ' is-bloqueada' : ''}`}>
      <span className="rw-c-fila__texto">
        <b>
          {titulo}
          {sello ? <Etiqueta tono="activa">{sello}</Etiqueta> : null}
        </b>
        <small>{sinCortar(detalle)}</small>
      </span>
      {bloqueada ? <Icono nombre="candado" tamano={20} /> : null}
      <input type="radio" className={bloqueada ? 'cl-solo-lector' : 'rw-radio'} name={grupo} checked={elegida} disabled={bloqueada} onChange={() => alElegir?.()} onClick={() => elegida && alElegir?.()} />
    </label>
  );
}

/** La fila de «Compra mínima»: se toca para cambiarla. */
export function FilaMinima({ cantidad, precio, titulo, detalle, mal, alAbrir }: { cantidad: number; precio: number; titulo?: string; detalle?: string; mal?: string | null; alAbrir?: (() => void) | undefined }) {
  const puesta = cantidad > 1;
  const dentro: ReactNode = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre="boleto" />
      </span>
      <span className="rw-mi-fila__texto">
        <small>Compra mínima</small>
        <b>{titulo ?? (puesta ? `Desde ${cuantosBoletos(cantidad)}` : 'Sin mínimo')}</b>
        <small>{sinCortar(detalle ?? (puesta ? porCompra(cantidad, precio) : 'Se puede comprar 1 boleto'))}</small>
        {mal ? <ErrorTexto>{mal}</ErrorTexto> : null}
      </span>
      {alAbrir ? <Icono nombre="adelante" tamano={20} /> : null}
    </>
  );
  const clase = `rw-c-tarjeta rw-c-fila rw-mi-fila${puesta ? ' is-puesta' : ''}${mal ? ' is-mal' : ''}`;
  return alAbrir ? (
    <button type="button" className={clase} aria-haspopup="dialog" onClick={alAbrir}>
      {dentro}
    </button>
  ) : (
    <div className={clase}>{dentro}</div>
  );
}

function OtraCantidad({ inicial, precio, topes, alVolver, alUsar }: { inicial: string; precio: number; topes: Topes; alVolver: () => void; alUsar: (n: number) => void }) {
  const [texto, setTexto] = useState(inicial);
  const [tocado, setTocado] = useState(false);
  const celular = useCelular();
  const maximo = maximoMinimo(precio, topes);
  const n = Number(texto.replace(/\D/g, '')) || undefined;
  const error = errorMinimo(n, precio, topes);
  const pasa = !!n && n > maximo;
  const mostrar = error && (pasa || tocado) ? error : null;
  const usar = () => {
    if (pasa) alUsar(maximo);
    else if (error) setTocado(true);
    else if (n) alUsar(n);
  };
  return (
    <Dialogo
      key="otra"
      abierto
      alCerrar={alVolver}
      titulo="Otra cantidad"
      ancho={440}
      pie={
        <>
          {celular ? null : (
            <Boton variante="secundario" onClick={alVolver}>
              Volver
            </Boton>
          )}
          <Boton onClick={usar}>{pasa ? `Usar ${formatearCantidad(maximo)}, el máximo` : n && n > 1 ? `Usar ${cuantosBoletos(n)}` : 'Usar esta cantidad'}</Boton>
        </>
      }
    >
      <p>{maximo === 2 ? 'Para este boleto, el mínimo solo puede ser de 2 por compra.' : `Por cada compra, de 2 a ${cuantosBoletos(maximo)}.`}</p>
      <div className={`cl-campo rw-mi-otra${mostrar ? ' is-error' : ''}`}>
        <span className="rw-c-precio">
          <input
            id="mi-otra"
            aria-label="Cantidad de boletos por compra"
            inputMode="numeric"
            autoComplete="off"
            maxLength={5}
            {...(celular ? { placeholder: '0', autoFocus: true } : {})}
            value={texto}
            aria-invalid={!!mostrar}
            {...(mostrar ? { 'aria-describedby': 'mi-otra-error' } : {})}
            onChange={(e) => setTexto(agruparMiles(Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || 0).replace(/^0$/, ''))}
            onKeyDown={(e) => e.key === 'Enter' && usar()}
          />
          <span aria-hidden="true">{celular ? 'boletos por compra' : 'boletos'}</span>
        </span>
        <ErrorTexto id="mi-otra-error">{mostrar}</ErrorTexto>
      </div>
      {!error && n ? (
        <p className="rw-c-menta rw-mi-cuenta" aria-live="polite">
          <span>
            {sinCortar(`${cuantosBoletos(n)} × ${formatearPesos(precio)}`)}
            {celular ? <strong>Por compra</strong> : null}
          </span>
          <b>{sinCortar(formatearPesos(n * precio))}</b>
        </p>
      ) : null}
    </Dialogo>
  );
}

export function DialogoMinima({ precio, topes, cantidad, vista = 'elegir', escrito = '', alCerrar, alElegir }: { precio: number; topes: Topes; cantidad: number; vista?: 'elegir' | 'otra'; escrito?: string; alCerrar: () => void; alElegir: (n: number) => void }) {
  const maximo = maximoMinimo(precio, topes);
  const opciones = opcionesMinimo(maximo);
  const propia = cantidad > 1 && !opciones.includes(cantidad) && cantidad <= maximo;
  const [elegida, setElegida] = useState<number | 'otra'>(propia ? 'otra' : cantidad > 1 && cantidad <= maximo ? cantidad : opciones.includes(SUGERIDO) && cantidad > maximo ? SUGERIDO : 1);
  const [otra, setOtra] = useState(vista === 'otra');
  const celular = useCelular();

  if (maximo < 2) {
    return (
      <Dialogo abierto alCerrar={alCerrar} titulo="Aquí no hace falta" pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
        <p>{sinCortar(`Tu boleto cuesta ${formatearPesos(precio)}. La compra mínima es para boletos de ${formatearPesos(precioTopeMinima(topes))} o menos, porque nadie puede quedar obligado a pagar más de ${formatearPesos(topes.topePesos)}.`)}</p>
        <dl className="rw-r-filas rw-mi-tabla">
          {tablaMinimos(topes).map((f) => (
            <div key={f.precio}>
              <dt>{sinCortar(`Boleto de ${formatearPesos(f.precio)}`)}</dt>
              <dd>Hasta {formatearCantidad(f.hasta)}</dd>
            </div>
          ))}
        </dl>
      </Dialogo>
    );
  }
  if (otra) return <OtraCantidad inicial={escrito || (propia ? String(cantidad) : '')} precio={precio} topes={topes} alVolver={() => setOtra(false)} alUsar={alElegir} />;
  return (
    <Dialogo
      key="elegir"
      abierto
      alCerrar={alCerrar}
      titulo="¿Desde cuántos boletos?"
      pie={
        elegida === 'otra' ? (
          <Boton onClick={() => setOtra(true)}>{propia ? 'Cambiar la cantidad' : 'Escribir la cantidad'}</Boton>
        ) : (
          <Boton onClick={() => alElegir(elegida)}>{elegida > 1 ? `Usar ${cuantosBoletos(elegida)}` : 'Dejarla sin mínimo'}</Boton>
        )
      }
    >
      <p>Es por cada compra. Si no lo necesitas, déjalo sin mínimo.</p>
      <div className="rw-mi-opciones" role="radiogroup" aria-label="Compra mínima">
        <OpcionTarjeta grupo="minimo" titulo="Sin mínimo" detalle={`Desde ${formatearPesos(precio)}`} elegida={elegida === 1} alElegir={() => setElegida(1)} />
        {opciones.map((n) => (
          <OpcionTarjeta key={n} grupo="minimo" titulo={cuantosBoletos(n)} detalle={porCompra(n, precio)} {...(n === SUGERIDO ? { sello: 'Sugerido' } : {})} elegida={elegida === n} alElegir={() => setElegida(n)} />
        ))}
        <OpcionTarjeta grupo="minimo" titulo="Otra cantidad" detalle={propia ? `${cuantosBoletos(cantidad)} · ${porCompra(cantidad, precio)}` : `Hasta ${cuantosBoletos(maximo)}`} elegida={elegida === 'otra'} alElegir={() => {
          setElegida('otra');
          // En celular, como en la app, se pasa de una a escribirla.
          if (celular) setOtra(true);
        }} />
      </div>
      <p className="rw-c-pequeno">Entre más bajo, más personas pueden participar. Después de publicar lo puedes bajar o quitar, no subir.</p>
    </Dialogo>
  );
}

/** Con la rifa en venta solo baja: elegir a cuánto y confirmar. */
export function DialogoBajarMinima({ precio, cantidad, vista = 'elegir', a: aInicial = 2, alCerrar, alBajar }: { precio: number; cantidad: number; vista?: 'elegir' | 'confirmar'; a?: number; alCerrar: () => void; alBajar: (n: number) => Promise<string | null> }) {
  const bajos = [2, 5, 10].filter((n) => n < cantidad);
  const [a, setA] = useState(vista === 'confirmar' ? aInicial : (bajos[0] ?? 1));
  const [confirmar, setConfirmar] = useState(vista === 'confirmar');
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const siguiente = [5, 10, 20, 50].find((n) => n > cantidad);

  if (confirmar)
    return (
      <Dialogo
        key="confirmar"
        abierto
        alCerrar={alCerrar}
        titulo={a > 1 ? `¿Bajar a ${cuantosBoletos(a)}?` : '¿Quitar el mínimo?'}
        ancho={440}
        pie={
          <>
            <Boton variante="secundario" onClick={alCerrar} deshabilitado={ocupado}>
              Dejar en {formatearCantidad(cantidad)}
            </Boton>
            <Boton
              cargando={ocupado}
              onClick={async () => {
                setOcupado(true);
                setFallo(await alBajar(a));
                setOcupado(false);
              }}
            >
              {a > 1 ? `Sí, bajar a ${formatearCantidad(a)}` : 'Sí, quitarlo'}
            </Boton>
          </>
        }
      >
        <p>{sinCortar(a > 1 ? `Quienes compren desde ahora llevarán ${formatearCantidad(a)} o más. Después no podrás volver a ${formatearCantidad(cantidad)}.` : `Cualquiera podrá comprar 1 boleto por ${formatearPesos(precio)}. Después no podrás volver a ponerlo.`)}</p>
        {fallo ? (
          <p className="rw-al-error" role="alert">
            <Icono nombre="alerta" tamano={20} />
            {fallo}
          </p>
        ) : null}
      </Dialogo>
    );
  return (
    <Dialogo
      key="elegir"
      abierto
      alCerrar={alCerrar}
      titulo="Cambiar el mínimo"
      pie={
        a === cantidad ? (
          <Boton onClick={alCerrar}>Dejarlo como está</Boton>
        ) : (
          <Boton onClick={() => setConfirmar(true)}>{a > 1 ? `Bajar a ${cuantosBoletos(a)}` : 'Quitar el mínimo'}</Boton>
        )
      }
    >
      <p>Con la rifa en venta solo puede bajar. Lo que ya se vendió queda igual.</p>
      <div className="rw-mi-opciones" role="radiogroup" aria-label="Compra mínima">
        <OpcionTarjeta grupo="bajar" titulo="Quitar el mínimo" detalle="Se puede comprar 1 boleto" elegida={a === 1} alElegir={() => setA(1)} />
        {bajos.map((n) => (
          <OpcionTarjeta key={n} grupo="bajar" titulo={cuantosBoletos(n)} detalle={porCompra(n, precio)} elegida={a === n} alElegir={() => setA(n)} />
        ))}
        <OpcionTarjeta grupo="bajar" titulo={`${cuantosBoletos(cantidad)}, como está`} detalle={porCompra(cantidad, precio)} elegida={a === cantidad} alElegir={() => setA(cantidad)} />
        {siguiente ? <OpcionTarjeta grupo="bajar" titulo={cuantosBoletos(siguiente)} detalle="No se puede subir después de publicar" elegida={false} bloqueada /> : null}
      </div>
    </Dialogo>
  );
}
