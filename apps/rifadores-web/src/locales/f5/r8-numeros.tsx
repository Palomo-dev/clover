'use client';

/**
 * R8 · Números y precio. La cantidad sale del catálogo `obtenerReglas().tamanos` (los «por validar», solo en ensayo).
 * Estados: `incumple`, `calculo-todo`, `calculo-60`; compra mínima: `minimo-numeros`, `minimo-puesto`, `minimo-elegir`,
 * `minimo-otra`, `minimo-tope`, `minimo-no-aplica`.
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { agruparMiles, formatearCantidad, formatearPesos, formatearPorcentaje, NOTA_POR_VALIDAR, tamanosDisponibles, type TamanoRifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useRouter } from 'next/navigation';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { leerPesos, sinCortar } from './comun';
import { ayudaCantidad, ayudaPrecio, errorCantidad } from './cuentas';
import { useAsistente } from './contexto';
import { Enlace, ErrorTexto, VistaPrevia } from './piezas';
import { errorMinimo, maximoMinimo, precioTopeMinima, topesDe } from './minima';
import { arreglosCombo, topesCombo } from './combo';
import { useCelular } from '@/locales/kit';
import { ListaPremios, MosaicoCombo } from './combo-piezas';
import { DialogoMinima, FilaMinima } from './minima-dialogos';
import { cuentasDe, LateralCuentas, TarjetaRegla } from './simulador';

const RUTA_VALOR = '/crear/premio?sigue=1&foco=valor';
/** Lo que tardan en asentarse las cuentas después de la última tecla. */
const PAUSA_MS = 350;

function SelectorCantidad({ opciones, elegida, ensayo, alElegir }: { opciones: TamanoRifa[]; elegida?: number | undefined; ensayo: boolean; alElegir: (n: number) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const porValidar = opciones.find((t) => t.estado === 'por validar');
  const indice = Math.max(
    0,
    opciones.findIndex((t) => t.boletos === elegida),
  );
  const tecla = (e: KeyboardEvent, i: number) => {
    const paso = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const j = (i + paso + opciones.length) % opciones.length;
    const t = opciones[j];
    if (t) {
      alElegir(t.boletos);
      refs.current[j]?.focus();
    }
  };
  return (
    <>
      <div className="rw-c-cantidades" role="radiogroup" aria-labelledby="r8-cantidad-et">
        {opciones.map((t, i) => (
          <button
            key={t.boletos}
            ref={(n) => {
              refs.current[i] = n;
            }}
            type="button"
            role="radio"
            aria-checked={t.boletos === elegida}
            tabIndex={i === indice ? 0 : -1}
            {...(t.estado === 'por validar' ? { 'aria-describedby': 'r8-nota-validar' } : {})}
            onClick={() => alElegir(t.boletos)}
            onKeyDown={(e) => tecla(e, i)}
          >
            {formatearCantidad(t.boletos)}
          </button>
        ))}
      </div>
      {porValidar && ensayo ? (
        <p className="cl-campo__ayuda" id="r8-nota-validar">
          {formatearCantidad(porValidar.boletos)}: {NOTA_POR_VALIDAR}
        </p>
      ) : null}
    </>
  );
}

export function R8Numeros() {
  const a = useAsistente();
  const router = useRouter();
  const variante = useVariante();
  const { borrador: b, reglas } = a;
  const celular = useCelular();
  const [precioTexto, setPrecioTexto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** El límite se dice como error de la cantidad si fue lo último que se cambió. */
  const [ultimo, setUltimo] = useState<'precio' | 'cantidad'>('precio');
  const [calculando, setCalculando] = useState(false);
  const pausa = useRef<ReturnType<typeof setTimeout> | null>(null);
  const aplicada = useRef(false);
  const [minimaAbierta, setMinimaAbierta] = useState(/^minimo-(elegir|otra|tope|no-aplica)$/.test(variante));
  const inicial = variante === 'calculo-todo' ? 'todo' : variante === 'calculo-60' ? 'parcial' : null;

  useEffect(() => () => {
    if (pausa.current) clearTimeout(pausa.current);
  }, []);
  const recalcular = () => {
    setCalculando(true);
    if (pausa.current) clearTimeout(pausa.current);
    pausa.current = setTimeout(() => setCalculando(false), PAUSA_MS);
  };

  // `?estado=incumple`: un precio que se pasa del máximo.
  useEffect(() => {
    if (aplicada.current || a.estado !== 'listo') return;
    aplicada.current = true;
    if (variante === 'incumple') a.cambiar((x) => ({ ...x, precio: 120_000 }));
    // Los tableros de compra mínima: 10.000 boletos de $ 5.000 y, en «no aplica», el boleto de $ 80.000.
    if (/^minimo-/.test(variante) && variante !== 'minimo-no-aplica') a.cambiar((x) => ({ ...x, boletos: 10_000, precio: 5_000, ...(variante === 'minimo-numeros' ? {} : { compraMinima: { cantidad: 5 } }) }));
  }, [variante, a]);

  const opciones = reglas ? tamanosDisponibles(reglas.tamanos, a.ensayo) : [];
  const tamano = reglas?.tamanos.find((t) => t.boletos === b.boletos);
  const valor = b.premio.valor ?? 0;
  const combo = b.combo;
  const que = combo ? 'combo' : 'premio';
  const c = reglas ? cuentasDe(b, reglas) : null;
  const incumple = !!c?.listas && !c.cumple;
  const conCuentas = !!c?.listas && !!b.boletos;
  const textoCampo = precioTexto ?? (b.precio ? agruparMiles(b.precio) : '');
  const errorDeCantidad = incumple && ultimo === 'cantidad' && reglas && b.boletos ? errorCantidad(valor, b.boletos, reglas.porcentajes, que) : null;
  // En celular el error va siempre bajo el precio, como en la app.
  const mensaje = incumple ? (errorDeCantidad ? (celular ? errorDeCantidad : null) : c.errorPrecio) : error;
  const topes = topesDe(reglas);
  const minimo = b.compraMinima?.cantidad ?? 1;
  const conMinima = maximoMinimo(b.precio, topes) >= 2;
  // Con un boleto caro el mínimo ya no aplica: se quita al seguir. Si aplica pero se pasa, hay que elegir otro.
  const errorMinima = minimo > 1 && b.precio && conMinima ? errorMinimo(minimo, b.precio, topes) : null;
  const arreglos = combo && incumple && reglas && b.boletos && b.precio ? arreglosCombo({ suma: valor, premios: combo.premios.length, maximo: topesCombo(reglas, combo).maximo, boletos: b.boletos, precio: b.precio, minimoPct: reglas.porcentajes.premioMinimo.valor, tamanos: opciones.map((t) => ({ boletos: t.boletos, texto: formatearCantidad(t.boletos) })) }) : [];
  const enfocarPrecio = () => document.getElementById('r8-precio')?.focus();

  const errorDePrecio = (): string | null => {
    if (b.precio) return b.precio % 100 === 0 ? null : 'Escribe un precio mayor que cero, en múltiplos de $ 100.';
    return textoCampo.trim() ? 'Escribe un precio mayor que cero, en múltiplos de $ 100.' : 'Escribe el precio del boleto.';
  };
  const validar = () => {
    if (!b.boletos) {
      setError('Elige la cantidad de boletos.');
      return false;
    }
    const e = errorDePrecio();
    if (e) {
      setError(e);
      enfocarPrecio();
      return false;
    }
    if (!valor) {
      router.push(combo ? '/crear/premio?sigue=1' : RUTA_VALOR);
      return false;
    }
    if (incumple) return false;
    if (errorMinima) {
      setMinimaAbierta(true);
      return false;
    }
    if (minimo > 1 && !conMinima) a.cambiar((x) => ({ ...x, compraMinima: { cantidad: 1 } }));
    return true;
  };

  return (
    <AsistentePasos
      paso={2}
      titulo="Números y precio"
      apoyo={combo && reglas ? sinCortar(`La regla del ${formatearPorcentaje(reglas.porcentajes.premioMinimo.valor)} se cumple con la suma del combo.`) : 'Las cuentas cambian al instante.'}
      {...(combo ? { alAtras: () => void a.guardar().then(() => router.push('/crear/gastos')) } : {})}
      validar={validar}
      {...(incumple
        ? { monto: { valor: c.falta, apoyo: 'Te falta para seguir' }, accion: { texto: 'Ajustar', variante: 'principal' as const, alPresionar: enfocarPrecio } }
        : conCuentas
          ? { monto: { valor: calculando ? 'Calculando…' : reglas?.porcentajes.sinPagoPrevio ? c.todo.teQuedan : c.adelanto, apoyo: reglas?.porcentajes.sinPagoPrevio ? 'Te quedan si vendes todo' : 'Pagas ahora' } }
          : {})}
      etiquetaLateral={conCuentas ? 'Tus cuentas' : 'Vista previa'}
      capas={
        minimaAbierta && b.precio ? (
          <DialogoMinima
            key={minimo}
            precio={b.precio}
            topes={topes}
            cantidad={minimo}
            {...(variante === 'minimo-otra' ? { vista: 'otra' as const, escrito: '15' } : variante === 'minimo-tope' ? { vista: 'otra' as const, escrito: '40' } : {})}
            alCerrar={() => setMinimaAbierta(false)}
            alElegir={(n) => {
              a.cambiar((x) => ({ ...x, compraMinima: { cantidad: n } }));
              setMinimaAbierta(false);
            }}
          />
        ) : null
      }
      lateral={celular && combo && incumple ? null : combo && incumple ? <ListaPremios titulo="Lo que lleva hoy" premios={combo.premios} /> : conCuentas && reglas ? <LateralCuentas c={c} reglas={reglas} calculando={calculando} inicial={inicial} previa={minimo > 1 && conMinima ? <VistaPrevia hasta="numeros" borrador={b} /> : null} /> : <VistaPrevia hasta="numeros" borrador={b} />}
    >
      {celular && combo ? (
        <div className="rw-co-suman">
          <MosaicoCombo premios={combo.premios} className="rw-co-suman__mosaico" />
          <p>
            {combo.premios.length === 1 ? 'El premio vale' : `Los ${combo.premios.length} premios suman`}
            <b>{sinCortar(formatearPesos(combo.suma))}</b>
          </p>
          <Enlace href="/crear/premio?sigue=1" etiqueta="Cambiar los premios">
            Cambiar
          </Enlace>
        </div>
      ) : null}
      <div className="cl-campo">
        <h2 className="rw-c-rotulo" id="r8-cantidad-et">
          Cantidad de boletos
        </h2>
        <SelectorCantidad
          opciones={opciones}
          elegida={b.boletos}
          ensayo={a.ensayo}
          alElegir={(n) => {
            setUltimo('cantidad');
            recalcular();
            a.cambiar((x) => ({ ...x, boletos: n }));
          }}
        />
        <ErrorTexto>{celular ? null : errorDeCantidad}</ErrorTexto>
        {tamano ? <p className="cl-campo__ayuda">{ayudaCantidad(tamano)}</p> : null}
      </div>
      <div className={`cl-campo${mensaje ? ' is-error' : ''}`}>
        <label className="rw-c-rotulo" htmlFor="r8-precio">
          Precio del boleto
        </label>
        <span className="rw-c-precio">
          <span aria-hidden="true">$</span>
          <input
            id="r8-precio"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={textoCampo}
            aria-invalid={!!mensaje}
            aria-describedby={mensaje ? 'r8-precio-error' : 'r8-precio-ayuda'}
            onChange={(e) => {
              const v = leerPesos(e.target.value);
              setError(null);
              setUltimo('precio');
              recalcular();
              setPrecioTexto(v === undefined ? '' : agruparMiles(v));
              a.cambiar((x) => ({ ...x, precio: v && v > 0 ? v : undefined }));
            }}
            onBlur={() => {
              const e = precioTexto ? errorDePrecio() : null;
              if (e) setError(e);
              else setPrecioTexto(null);
            }}
          />
        </span>
        {mensaje ? (
          <ErrorTexto id="r8-precio-error">{mensaje}</ErrorTexto>
        ) : reglas ? (
          <p className="cl-campo__ayuda" id="r8-precio-ayuda">
            {sinCortar(ayudaPrecio(valor || undefined, b.boletos ?? 0, reglas.porcentajes, que))}
          </p>
        ) : null}
      </div>
      {valor ? (
        <>
          {combo ? null : (
            <p className="rw-c-tu-premio">
              <span>
                Tu premio: <b>{sinCortar(formatearPesos(valor))}</b>
              </span>
              <Enlace href={RUTA_VALOR} etiqueta="Cambiar el valor del premio">
                Cambiar
              </Enlace>
            </p>
          )}
          {conCuentas && reglas ? (
            <>
              <TarjetaRegla c={c} reglas={reglas} valorPremio={valor} calculando={calculando} combo={!!combo} />
              {arreglos.length ? (
                <section className="rw-co-arreglos">
                  <h2 className="rw-co-titulo">Cómo lo arreglas</h2>
                  <div className="rw-c-tarjeta rw-r-lista">
                    {arreglos.map((x) => (
                      <button
                        key={x.clave}
                        type="button"
                        onClick={() => {
                          if (x.clave === 'premio') return void a.guardar().then(() => router.push('/crear/premio?sigue=1&estado=agregar'));
                          recalcular();
                          setPrecioTexto(null);
                          a.cambiar((y) => ({ ...y, ...(x.clave === 'precio' ? { precio: x.valor } : { boletos: x.valor }) }));
                        }}
                      >
                        <span className="cl-icono-caja">
                          <Icono nombre={x.clave === 'precio' ? 'etiqueta' : x.clave === 'premio' ? 'mas' : 'boleto'} />
                        </span>
                        <span className="rw-c-fila__texto">
                          <b>{sinCortar(x.titulo)}</b>
                          <small>{sinCortar(x.detalle)}</small>
                        </span>
                        <Icono nombre="adelante" tamano={20} />
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}
              {incumple || !b.precio ? null : (
                <>
                  <FilaMinima cantidad={conMinima ? minimo : 1} precio={b.precio} {...(conMinima ? {} : { detalle: `Se activa con boletos de hasta ${formatearPesos(precioTopeMinima(topes))}` })} mal={errorMinima} alAbrir={() => setMinimaAbierta(true)} />
                  {conMinima && minimo > 1 && !errorMinima ? <Enlace href="/crear/vista-minima">Ver cómo lo ve el comprador</Enlace> : null}
                </>
              )}
            </>
          ) : (
            <section className="rw-c-menta rw-c-pide">
              <h2>Escribe el precio para ver tus cuentas</h2>
              <p>Te decimos cuánto pagas ahora y cuánto te queda.</p>
            </section>
          )}
        </>
      ) : (
        <section className="rw-c-menta rw-c-pide">
          <h2>Escribe el valor de tu premio para ver tus cuentas</h2>
          <Boton comoEnlace={Link} href={RUTA_VALOR} compacto>
            Ir al premio
          </Boton>
        </section>
      )}
    </AsistentePasos>
  );
}
