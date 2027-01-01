'use client';

/**
 * R11 · Póliza del premio: se cotiza con la aseguradora aliada (cotización simulada) o se sube una propia con
 * `subirArchivo('poliza')`, cuya referencia queda en `poliza.documentoRef`. El adelanto cambia solo: `simular` recibe
 * `polizaPropia`. En un combo la póliza cubre todos los premios; si es «Verificada por Clover», responde Clover
 * (`combo-garantia.tsx`). Estados: `propia`, `propia-error`, `sin-elegir`, `cotizando`, `cotizada`, `error-cotizar`.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { agruparMiles, aplicarPorcentaje, sumarDias, diasEntre, formatearFecha, formatearPesos, formatearPorcentaje, textoArchivosPermitidos, type BorradorRifa } from '@clover/datos-rifadores';
import { Boton, Etiqueta, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, Esqueleto, horaAhora, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { Calendario } from './calendario';
import { plazoDe } from './combo';
import { BloqueGarantia, FilasMonto, GarantiaDelCombo, TITULO_GARANTIA } from './combo-garantia';
import { ListaPremios } from './combo-piezas';
import { leerPesos, megas, mensajeSubida, revisarArchivo, sinCortar } from './comun';
import { useAsistente } from './contexto';
import { CargaPdf, TarjetaDocumento, type ArchivoConError } from './documento';
import { nuevaClave, vigenciaMinima } from './ejemplo';
import { BotonElegir, CampoForm, describe, Enlace, ErrorTexto, ListaOpciones, Nota, useFija, VistaPrevia } from './piezas';
import { OpcionTipo } from './r9-sorteo';

/** Hasta aquí responde Clover en una «Verificada»; por encima, una aseguradora. */
const TOPE_CLOVER = 50_000_000;

type Campo = 'archivo' | 'aseguradora' | 'numero' | 'valor' | 'vigencia';
type Cotizacion = 'cotizando' | 'lista' | 'error';

const OPCIONES = [
  { clave: 'aliada', titulo: 'Cotizar con la aseguradora aliada', detalle: 'La pagas aquí, con lo demás' },
  { clave: 'propia', titulo: 'Subir una póliza propia', detalle: 'Si ya tienes una que cumple' },
] as const;

function fechaDeTexto(t: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export function R11Poliza() {
  const { borrador, reglas, estado } = useAsistente();
  // Hasta que el borrador llegue no se sabe si es un combo, y de eso depende si el paso existe.
  if (estado !== 'listo') return <AsistentePasos paso={6} titulo={TITULO_GARANTIA} lateral={null}>{null}</AsistentePasos>;
  return borrador.combo && reglas?.porcentajes.sinPagoPrevio ? <GarantiaDelCombo /> : <PolizaDelPremio />;
}

function PolizaDelPremio() {
  const a = useAsistente();
  const repo = useRepositorio();
  const variante = useVariante();
  const celular = useCelular();
  const { borrador: b, locales: l, reglas } = a;
  const router = useRouter();
  // Una «Verificada por Clover» no lleva póliza: este paso no existe en su camino.
  const sinPoliza = !!reglas?.porcentajes.sinPagoPrevio;
  useEffect(() => {
    if (sinPoliza) router.replace('/crear/resumen');
  }, [sinPoliza, router]);
  const [error, setError] = useState<string | null>(null);
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({});
  /** `?estado=propia-error` muestra el error del valor hasta que se cambie. */
  const [valorTocado, setValorTocado] = useState(false);
  const [cotizacion, setCotizacion] = useState<Cotizacion>(variante === 'cotizando' ? 'cotizando' : variante === 'error-cotizar' ? 'error' : 'lista');
  const [condiciones, setCondiciones] = useState(false);
  const [mes, setMes] = useState<string | null>(null);
  const cerrarMes = useFija(() => setMes(null));
  const cerrarCondiciones = useFija(() => setCondiciones(false));
  const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(reloj.current), []);

  const valor = b.premio.valor ?? 0;
  const vigencia = b.fechaSorteo ? vigenciaMinima(b.fechaSorteo) : null;
  const pPoliza = reglas?.porcentajes.poliza.valor ?? 0;
  const prima = aplicarPorcentaje(valor, pPoliza);
  const errorValor = errores.valor ?? (variante === 'propia-error' && !valorTocado ? textoCubre(25_000_000, valor, celular) : undefined);
  const modo = b.poliza?.modo;
  const propia = l.polizaPropia;
  const archivo = propia.archivo as ArchivoConError | null;

  // Los estados del tablero, sobre el borrador que haya.
  const sembrada = useRef(false);
  useEffect(() => {
    if (sembrada.current || a.estado !== 'listo' || !variante) return;
    sembrada.current = true;
    if (variante === 'propia' || variante === 'propia-error') {
      const mal = variante === 'propia-error';
      a.cambiar((x) => ({ ...x, poliza: { modo: 'propia', numero: x.poliza?.numero ?? '0000000', valorAsegurado: mal ? 25_000_000 : (x.premio.valor ?? 0), costo: 0, vigente: true } }));
      if (mal) {
        a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, archivo: { nombre: 'poliza-moto.pdf', bytes: megas(0.6) } } }));
      }
    } else if (variante === 'sin-elegir') {
      a.cambiar((x) => ({ ...x, poliza: undefined }));
    } else if (variante !== 'cotizando') {
      a.cambiarLocales((x) => ({ ...x, polizaElegida: false }));
    }
  }, [variante, a]);

  const cotizar = () => {
    setCotizacion('cotizando');
    clearTimeout(reloj.current);
    reloj.current = setTimeout(() => setCotizacion('lista'), 400);
  };

  const elegirModo = (m: string) => {
    setError(null);
    if (m === modo) return;
    if (m === 'aliada') {
      a.cambiarLocales((x) => ({ ...x, polizaElegida: false }));
      cotizar();
      a.cambiar((x) => ({ ...x, poliza: { modo: 'aliada', valorAsegurado: x.premio.valor ?? 0, costo: prima, vigente: true } }));
    } else {
      const documentoRef = archivo?.subiendo ? undefined : archivo?.referencia;
      a.cambiar((x) => ({
        ...x,
        poliza: { modo: 'propia', numero: propia.numero, valorAsegurado: x.poliza?.valorAsegurado ?? x.premio.valor ?? 0, costo: 0, vigente: true, ...(documentoRef ? { documentoRef } : {}) },
      }));
    }
  };

  const cambiarPoliza = (c: Partial<NonNullable<BorradorRifa['poliza']>>) => a.cambiar((x) => (x.poliza ? { ...x, poliza: { ...x.poliza, ...c } } : x));
  const cambiarPropia = (c: Partial<typeof propia>) => a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, ...c } }));
  const limpiar = (k: Campo) => setErrores((e) => Object.fromEntries(Object.entries(e).filter(([c]) => c !== k)));

  /** Sube la póliza al elegirla; el borrador guarda la referencia solo si la subida sale bien. */
  const subir = (f: File) => {
    const e = revisarArchivo('poliza', f);
    if (e) return setErrores((x) => ({ ...x, archivo: e }));
    limpiar('archivo');
    const anterior = archivo;
    const clave = nuevaClave();
    cambiarPropia({ archivo: { nombre: f.name, bytes: f.size, url: URL.createObjectURL(f), subiendo: true, clave } });
    const siVigente = (fn: (x: NonNullable<typeof propia.archivo>) => typeof propia.archivo) => {
      let vigente = false;
      a.cambiarLocales((x) => {
        const actual = x.polizaPropia.archivo;
        if (actual?.clave !== clave) return x;
        vigente = true;
        return { ...x, polizaPropia: { ...x.polizaPropia, archivo: fn(actual) } };
      });
      return vigente;
    };
    repo.subirArchivo('poliza', f, f.name).then(
      (s) => {
        if (siVigente((x) => ({ ...x, subiendo: false, referencia: s.referencia, subida: horaAhora(), ...(s.simulado ? { simulado: true } : {}) }))) cambiarPoliza({ documentoRef: s.referencia });
      },
      (err: unknown) => {
        if (siVigente(() => anterior)) setErrores((x) => ({ ...x, archivo: mensajeSubida(err) }));
      },
    );
  };

  const quitar = () => {
    cambiarPropia({ archivo: null });
    cambiarPoliza({ documentoRef: undefined });
  };

  const validar = () => {
    if (!modo) {
      setError('Elige cómo vas a asegurar el premio.');
      return false;
    }
    if (modo === 'aliada') {
      if (cotizacion !== 'lista') {
        if (celular) setError('Elige cómo vas a asegurar el premio.');
        return false;
      }
      a.cambiarLocales((x) => ({ ...x, polizaElegida: true }));
      return true;
    }
    const e: Partial<Record<Campo, string>> = {};
    if (!archivo) e.archivo = 'Sube la póliza en PDF.';
    else if (archivo.subiendo) e.archivo = 'Espera a que termine de subir la póliza.';
    if (!propia.aseguradora.trim()) e.aseguradora = 'Escribe el nombre de la aseguradora.';
    if (!propia.numero.trim()) e.numero = 'Escribe el número de póliza.';
    const cubre = b.poliza?.valorAsegurado ?? 0;
    if (cubre < valor) e.valor = textoCubre(cubre, valor, celular);
    const hasta = fechaDeTexto(vigenciaTexto);
    if (vigencia && !hasta) e.vigencia = celular ? `Elige hasta cuándo está vigente. Debe ser al menos hasta el ${formatearFecha(vigencia)}.` : 'Escribe hasta cuándo está vigente: DD/MM/AAAA.';
    else if (vigencia && hasta && hasta < vigencia) e.vigencia = `La póliza vence el ${formatearFecha(hasta)}. Debe estar vigente al menos hasta el ${formatearFecha(vigencia)}.`;
    setErrores(e);
    const primero = (['archivo', 'aseguradora', 'numero', 'valor', 'vigencia'] as const).find((k) => e[k]);
    if (primero) document.getElementById(`r11-${primero}`)?.focus();
    return !primero;
  };

  const vigenciaTexto = propia.vigencia.includes('-') ? formatearFecha(propia.vigencia) : propia.vigencia;
  const manana = sumarDias(a.hoy || new Date().toISOString().slice(0, 10), 1);
  const combo = b.combo;
  const nPremios = combo?.premios.length ?? 0;
  // Lo que dura la póliza después de la última entrega: las viviendas tardan más.
  const despues = combo && vigencia && b.fechaSorteo ? diasEntre(b.fechaSorteo, vigencia) - Math.max(0, ...combo.premios.map(plazoDe)) : 0;
  const cotizada = modo === 'aliada' && cotizacion === 'lista';
  const elegida = cotizada && l.polizaElegida;

  return (
    <AsistentePasos
      paso={6}
      titulo={combo ? TITULO_GARANTIA : 'Póliza del premio'}
      apoyo={combo ? 'Es una de las cinco garantías de tu rifa.' : celular ? 'La póliza respalda que quien gane reciba su premio.' : 'Respalda que el ganador reciba su premio.'}
      validar={validar}
      lateral={celular ? null : combo ? <ListaPremios titulo="Lo que cubre" premios={combo.premios} /> : <VistaPrevia hasta="sorteo" borrador={b} />}
      etiquetaLateral={combo ? 'Lo que cubre' : 'Así la verán quienes te compran'}
      {...(celular
        ? {}
        : cotizada && !elegida
        ? { accion: { texto: 'Elegir esta póliza', alPresionar: () => a.cambiarLocales((x) => ({ ...x, polizaElegida: true })) } }
        : combo && !modo
          ? { accion: { texto: 'Elegir esta póliza', alPresionar: () => { elegirModo('aliada'); a.cambiarLocales((x) => ({ ...x, polizaElegida: true })); } } }
        : !modo || (modo === 'aliada' && !cotizada)
          ? { accion: { texto: 'Siguiente', variante: 'suave' as const, alPresionar: validar, deshabilitada: !!modo } }
          : {})}
      capas={celular ? (
        <>
          <Dialogo abierto={condiciones} alCerrar={cerrarCondiciones} titulo="Condiciones de la póliza" pie={<Boton onClick={cerrarCondiciones}>Entendido</Boton>}>
            <div className="rw-c-condiciones">
              <p>Póliza de cumplimiento para la entrega del premio, expedida por la aseguradora aliada.</p>
              <p>{sinCortar(`Cubre ${formatearPesos(valor)} si el premio no se entrega al ganador, desde la expedición hasta el ${vigencia ? formatearFecha(vigencia) : '—'}.`)}</p>
              <p>
                {sinCortar(`Prima de ${formatearPorcentaje(pPoliza)} del valor del premio`)} <Etiqueta tono={reglas?.porcentajes.poliza.origen === 'ley' ? 'exito' : 'pendiente'}>{reglas?.porcentajes.poliza.origen === 'ley' ? 'Regla legal' : 'Supuesto'}</Etiqueta>
              </p>
              <p>
                Vigencia de cuatro meses después del sorteo <Etiqueta tono="pendiente">Supuesto</Etiqueta>
              </p>
              <p>Las condiciones definitivas las entrega la aseguradora.</p>
            </div>
          </Dialogo>
          {mes ? (
            <Dialogo abierto alCerrar={cerrarMes} titulo="Vigente hasta">
              <Calendario
                simple
                etiqueta="Vigente hasta"
                mes={mes}
                alCambiarMes={setMes}
                mesMinimo={manana.slice(0, 7)}
                validas={new Set(Array.from({ length: 31 }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`).filter((f) => f >= manana))}
                elegida={fechaDeTexto(vigenciaTexto) ?? undefined}
                alElegir={(f) => {
                  limpiar('vigencia');
                  cambiarPropia({ vigencia: formatearFecha(f) });
                  setMes(null);
                }}
                alNoValida={() => undefined}
              />
            </Dialogo>
          ) : null}
        </>
      ) : (
        <Dialogo abierto={condiciones} alCerrar={cerrarCondiciones} titulo="Condiciones de la póliza" pie={<Boton onClick={cerrarCondiciones}>Entendido</Boton>}>
          <dl className="rw-c-reglamento">
            <div>
              <dt>Qué cubre</dt>
              <dd>{sinCortar(combo ? `Los ${nPremios} premios, ${formatearPesos(valor)}, uno por uno, si alguno no se entrega.` : `El valor del premio, ${formatearPesos(valor)}, si no se le entrega al ganador.`)}</dd>
            </div>
            <div>
              <dt>Desde y hasta cuándo</dt>
              <dd>
                {vigencia && b.fechaSorteo
                  ? `Desde que se expide hasta el ${formatearFecha(vigencia)}, ${diasEntre(b.fechaSorteo, vigencia)} días después del sorteo.`
                  : 'Desde que se expide. La fecha final sale de la fecha del sorteo.'}
              </dd>
            </div>
            <div>
              <dt>Quién la expide</dt>
              <dd>La aseguradora aliada, cuando confirmemos tu pago. El nombre se define en el contrato. La prima no se devuelve.</dd>
            </div>
            <div>
              <dt>Qué no cubre</dt>
              <dd>Los gastos de tu empresa ni los boletos sin vender.</dd>
            </div>
          </dl>
        </Dialogo>
      )}
    >
      {combo && !celular ? (
        <>
          <BloqueGarantia tono="menta" icono="poliza" titulo={valor > TOPE_CLOVER ? `Tu combo vale más de ${formatearPesos(TOPE_CLOVER)}` : `Una aseguradora responde por los ${nPremios} premios`}>
            {valor > TOPE_CLOVER ? `Hasta ese valor responde Clover. Para el tuyo hace falta la póliza de una aseguradora, que cubra los ${nPremios} premios.` : 'Si alguno no se entrega a tiempo, lo cubre la póliza.'}
          </BloqueGarantia>
          {modo === 'propia' || (modo === 'aliada' && cotizacion !== 'lista') ? null : (
            <FilasMonto
              etiqueta="La póliza"
              filas={[
                { concepto: 'Cubre', valor: formatearPesos(valor), detalle: `Los ${nPremios} premios, uno por uno` },
                { concepto: 'Cuesta', valor: formatearPesos(prima), detalle: `${formatearPorcentaje(pPoliza)} · se paga una sola vez` },
                ...(vigencia ? [{ concepto: 'Hasta', valor: formatearFecha(vigencia), detalle: despues > 0 ? `${despues} días después de la última entrega` : 'Cuatro meses después del sorteo' }] : []),
              ]}
            />
          )}
          <div className="rw-c-cotizacion__enlaces">
            {modo === 'propia' ? (
              <Enlace onClick={() => elegirModo('aliada')}>Cotizar con la aseguradora aliada</Enlace>
            ) : (
              <>
                <Enlace onClick={() => elegirModo('propia')}>Ya tengo una póliza</Enlace>
                <Enlace onClick={() => setCondiciones(true)}>Ver las condiciones</Enlace>
                {elegida ? <Enlace onClick={() => a.cambiarLocales((x) => ({ ...x, polizaElegida: false }))}>No usar esta póliza</Enlace> : null}
              </>
            )}
          </div>
        </>
      ) : null}
      {combo && !celular ? null : <section className="rw-c-menta rw-c-pagas rw-c-cubrir" aria-label="Lo que debe cubrir">
        <p>Debe cubrir al menos</p>
        <strong>{sinCortar(formatearPesos(valor))}</strong>
        <p>{vigencia ? `El valor del premio, vigente hasta el ${formatearFecha(vigencia)}: cuatro meses después del sorteo.` : 'El valor del premio, vigente hasta cuatro meses después del sorteo.'}</p>
      </section>}
      {celular ? (
        <div className="rw-c-formas-poliza">
          <h2 className="rw-c-rotulo" id="r11-titulo">
            Elige una opción
          </h2>
          <div className="rw-c-tipos" role="radiogroup" aria-labelledby="r11-titulo" {...(error ? { 'aria-describedby': 'r11-error' } : {})}>
            <OpcionTipo id="r11-aliada" icono="poliza" titulo="Cotizar con la aseguradora aliada" elegida={modo === 'aliada'} apagada={false} puntos={['La pagas aquí, junto con los derechos y la comisión']} alElegir={() => elegirModo('aliada')} />
            <OpcionTipo id="r11-propia" icono="subir" titulo="Subir una póliza propia" elegida={modo === 'propia'} apagada={false} puntos={['Si ya tienes una que cumple el requisito', 'No pagas póliza en Clover']} alElegir={() => elegirModo('propia')} />
          </div>
          <ErrorTexto id="r11-error">{error}</ErrorTexto>
        </div>
      ) : combo ? null : <div className="rw-c-formas-poliza">
        <h2 className="rw-c-rotulo">Elige una opción</h2>
        <div className="rw-c-tarjeta rw-c-tarjeta--lista" {...(error ? { 'aria-describedby': 'r11-error' } : {})}>
          <ListaOpciones etiqueta="Cómo vas a asegurar el premio" opciones={OPCIONES.map((o) => ({ ...o, figura: <Icono nombre={o.clave === 'aliada' ? 'poliza' : 'subir'} /> }))} elegida={modo ?? null} alElegir={elegirModo} />
        </div>
        <ErrorTexto id="r11-error">{error}</ErrorTexto>
      </div>}

      {modo === 'aliada' && reglas ? (
        cotizacion === 'cotizando' && celular ? (
          <section className="rw-c-tarjeta rw-c-cotizando" aria-label="Cotización" role="status">
            <p>Cotizando con la aseguradora aliada…</p>
            {[0, 1, 2].map((i) => (
              <div key={i}>
                <Esqueleto ancho={96} alto={12} />
                <Esqueleto ancho="80%" alto={16} />
              </div>
            ))}
          </section>
        ) : cotizacion === 'cotizando' ? (
          <section className="rw-c-tarjeta rw-c-cotizando" aria-label="Cotización" role="status">
            <h2>Cotizando con la aseguradora…</h2>
            <Esqueleto forma="bloque" ancho="70%" alto={40} />
            <Esqueleto forma="bloque" ancho="100%" alto={14} />
            <Esqueleto forma="bloque" ancho="84%" alto={14} />
          </section>
        ) : cotizacion === 'error' ? (
          <section className="rw-c-tarjeta rw-c-aviso rw-c-aviso--neutro" role="alert">
            <Icono nombre={celular ? 'alerta' : 'sin-red'} />
            <h2>{celular ? 'No pudimos cotizar' : 'No pudimos cotizar en este momento'}</h2>
            <p>Intenta de nuevo o sube una póliza propia.</p>
            <Boton compacto {...(celular ? { variante: 'secundario' as const } : {})} onClick={cotizar}>
              Intentar de nuevo
            </Boton>
          </section>
        ) : celular ? (
          <TarjetaDocumento icono="poliza" titulo="Aseguradora aliada" detalle="Póliza de cumplimiento para la entrega del premio">
            <dl className="rw-c-datos">
              {[
                ['Valor asegurado', formatearPesos(valor)],
                ['Vigencia', `Hasta el ${vigencia ? formatearFecha(vigencia) : '—'}`],
                [`Prima, ${formatearPorcentaje(pPoliza)} del premio`, formatearPesos(prima)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{sinCortar(k ?? '')}</dt>
                  <dd>{sinCortar(v ?? '')}</dd>
                </div>
              ))}
            </dl>
            <p className="rw-c-carga__ayuda">La aseguradora la expide cuando confirmemos tu pago. La prima no se devuelve.</p>
            {elegida ? (
              <>
                <p className="rw-c-punto" role="status">
                  <Icono nombre="check-circulo" tamano={20} />
                  Elegiste esta póliza. La pagas en el último paso.
                </p>
                <div className="rw-c-cotizacion__enlaces">
                  <Enlace onClick={() => setCondiciones(true)}>Ver condiciones</Enlace>
                  <Enlace onClick={() => a.cambiarLocales((x) => ({ ...x, polizaElegida: false }))}>Cambiar</Enlace>
                </div>
              </>
            ) : (
              <div className="rw-c-elige-poliza">
                <Boton onClick={() => a.cambiarLocales((x) => ({ ...x, polizaElegida: true }))}>Elegir esta póliza</Boton>
                <Enlace onClick={() => setCondiciones(true)}>Ver condiciones</Enlace>
              </div>
            )}
          </TarjetaDocumento>
        ) : combo ? null : (
          <section className="rw-c-cotizacion" aria-label="Cotización">
            <div className="rw-c-menta rw-c-pagas">
              <p>
                {elegida ? 'Póliza elegida' : 'Prima'} · {sinCortar(formatearPorcentaje(pPoliza))} del premio
              </p>
              <strong>{sinCortar(formatearPesos(prima))}</strong>
              <p role="status">{elegida ? 'La pagas al enviar la rifa' : 'Un solo pago'}</p>
            </div>
            <dl className="rw-c-tarjeta rw-c-tarjeta--lista rw-r-filas">
              <div>
                <dt>Valor asegurado</dt>
                <dd>{sinCortar(formatearPesos(valor))}</dd>
              </div>
              <div>
                <dt>
                  Cubre
                  <small>Desde que se expide</small>
                </dt>
                <dd>{vigencia ? `Hasta el ${formatearFecha(vigencia)}` : 'Según la fecha del sorteo'}</dd>
              </div>
              <div>
                <dt>
                  Aseguradora
                  <small>Por definir en el contrato</small>
                </dt>
                <dd>La aliada de Clover</dd>
              </div>
            </dl>
            <div className="rw-c-cotizacion__enlaces">
              <Enlace onClick={() => setCondiciones(true)}>Ver las condiciones</Enlace>
              {elegida ? <Enlace onClick={() => a.cambiarLocales((x) => ({ ...x, polizaElegida: false }))}>No usar esta póliza</Enlace> : null}
            </div>
          </section>
        )
      ) : null}

      {modo === 'propia' ? (
        <section className="rw-c-propia" aria-label="Póliza propia">
          {celular ? (
            <TarjetaDocumento icono="poliza" titulo="Tu póliza" detalle="El PDF que te dio la aseguradora">
              <CargaPdf id="r11-archivo" nombre="póliza en PDF" archivo={archivo} textoAgregar="Subir PDF" error={errores.archivo} alElegir={subir} alCancelar={quitar} />
            </TarjetaDocumento>
          ) : <div>
            <CargaPdf id="r11-archivo" nombre="póliza en PDF" archivo={archivo} textoAgregar="Subir la póliza en PDF" error={errores.archivo} alElegir={subir} alCancelar={quitar} />
            {!archivo ? <p className="cl-campo__ayuda">{sinCortar(textoArchivosPermitidos('poliza'))}</p> : null}
          </div>}
          <CampoForm id="r11-aseguradora" etiqueta="Aseguradora" error={errores.aseguradora}>
            <span className="cl-entrada">
              <input
                id="r11-aseguradora"
                value={propia.aseguradora}
                {...(celular ? { placeholder: 'Como sale en la póliza' } : {})}
                {...describe('r11-aseguradora', errores.aseguradora)}
                onChange={(e) => {
                  limpiar('aseguradora');
                  cambiarPropia({ aseguradora: e.target.value });
                }}
              />
            </span>
          </CampoForm>
          <CampoForm id="r11-numero" etiqueta="Número de póliza" error={errores.numero} {...(celular && propia.numero ? { ayuda: `Se muestra como «Póliza N.º ${propia.numero}».` } : {})}>
            <span className="cl-entrada">
              <input
                id="r11-numero"
                value={propia.numero}
                {...(celular ? { placeholder: '000000' } : {})}
                {...describe('r11-numero', errores.numero, celular && !!propia.numero)}
                onChange={(e) => {
                  const numero = e.target.value;
                  limpiar('numero');
                  cambiarPropia({ numero });
                  cambiarPoliza({ numero });
                }}
              />
            </span>
          </CampoForm>
          <CampoForm id="r11-valor" etiqueta="Valor asegurado" error={errorValor} {...(celular ? {} : { ayuda: `Al menos ${formatearPesos(valor)}` })}>
            <span className="cl-entrada">
              <span aria-hidden="true">$</span>
              <input
                id="r11-valor"
                inputMode="numeric"
                value={b.poliza?.valorAsegurado ? agruparMiles(b.poliza.valorAsegurado) : ''}
                {...describe('r11-valor', errorValor, !celular)}
                onChange={(e) => {
                  limpiar('valor');
                  setValorTocado(true);
                  cambiarPoliza({ valorAsegurado: leerPesos(e.target.value) ?? 0 });
                }}
              />
            </span>
          </CampoForm>
          {celular ? (
            <CampoForm id="r11-vigencia" etiqueta="Vigente hasta" error={errores.vigencia}>
              <BotonElegir id="r11-vigencia" valor={vigenciaTexto || null} marcador="Elige la fecha" error={errores.vigencia} alAbrir={() => setMes((fechaDeTexto(vigenciaTexto) ?? vigencia ?? manana).slice(0, 7))} />
            </CampoForm>
          ) : <CampoForm id="r11-vigencia" etiqueta="Vigente hasta" error={errores.vigencia} ayuda={vigencia ? `Al menos hasta el ${formatearFecha(vigencia)}` : 'Cuatro meses después del sorteo'}>
            <span className="cl-entrada">
              <input
                id="r11-vigencia"
                inputMode="numeric"
                value={vigenciaTexto}
                placeholder="DD/MM/AAAA"
                {...describe('r11-vigencia', errores.vigencia, true)}
                onChange={(e) => {
                  limpiar('vigencia');
                  cambiarPropia({ vigencia: e.target.value });
                }}
              />
              <Icono nombre="fecha" tamano={20} />
            </span>
          </CampoForm>}
          {celular ? <Nota>Revisamos la póliza con la aseguradora antes de aprobar la rifa.</Nota> : <p className="rw-c-pequeno">La confirmamos con la aseguradora antes de pedir la autorización. No pagas póliza en Clover.</p>}
        </section>
      ) : null}
    </AsistentePasos>
  );
}

function textoCubre(cubre: number, valor: number, celular: boolean): string {
  return `${celular ? 'La póliza cubre' : 'Cubre'} ${formatearPesos(cubre)}. Debe cubrir al menos ${formatearPesos(valor)}, el valor del premio.`;
}
