'use client';

/**
 * R11 · Póliza. Mesas: R11-1440 (cotización de la aseguradora aliada, simulada) y R11-1440-propia
 * (sube su propia póliza con `subirArchivo('poliza')` y el borrador guarda su referencia en
 * `poliza.documentoRef`; el adelanto baja porque `simular` recibe `polizaPropia`).
 */
import { useEffect, useRef, useState } from 'react';
import { agruparMiles, aplicarPorcentaje, formatearFecha, formatearPesos, textoArchivosPermitidos, type BorradorRifa } from '@clover/datos-rifadores';
import { useRepositorio } from '@/datos/proveedor';
import { Icono } from '@/locales/icono';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { AvisoSimulado, ChipOrigen, ChipSupuesto, formatearMB, leerPesos, M, mensajeSubida, monoNumeros, Pct, revisarArchivo } from './comun';
import { useAsistente } from './contexto';
import { MESES_VIGENCIA_POLIZA, nuevaClave, vigenciaMinima } from './ejemplo';
import { SimuladorConCalculo } from './simulador';

function fechaDeTexto(t: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export function R11Poliza() {
  const a = useAsistente();
  const repo = useRepositorio();
  const variante = useVariante();
  const { borrador: b, locales: l, reglas } = a;
  const [error, setError] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [cotizando, setCotizando] = useState(false);
  const archivoRef = useRef<HTMLInputElement>(null);
  const aplicada = useRef(false);
  const valor = b.premio.valor ?? 0;
  const vigencia = b.fechaSorteo ? vigenciaMinima(b.fechaSorteo) : null;
  const prima = reglas ? aplicarPorcentaje(valor, reglas.porcentajes.poliza.valor) : 0;

  // Mesa «Póliza propia».
  useEffect(() => {
    if (variante !== 'propia' || aplicada.current || a.estado !== 'listo') return;
    aplicada.current = true;
    a.cambiar((x) => ({ ...x, poliza: { modo: 'propia', numero: x.poliza?.numero ?? '000000', valorAsegurado: x.premio.valor ?? 0, costo: 0, vigente: true } }));
  }, [variante, a]);

  const modo = b.poliza?.modo;
  const propia = l.polizaPropia;

  const elegirModo = (m: 'aliada' | 'propia') => {
    setError(null);
    if (m === 'aliada') {
      setCotizando(true);
      a.cambiarLocales((x) => ({ ...x, polizaElegida: false }));
      setTimeout(() => setCotizando(false), 400);
      a.cambiar((x) => ({ ...x, poliza: { modo: 'aliada', valorAsegurado: x.premio.valor ?? 0, costo: prima, vigente: true } }));
    } else {
      const documentoRef = propia.archivo?.subiendo ? undefined : propia.archivo?.referencia;
      a.cambiar((x) => ({
        ...x,
        poliza: { modo: 'propia', numero: propia.numero, valorAsegurado: x.poliza?.valorAsegurado ?? x.premio.valor ?? 0, costo: 0, vigente: true, ...(documentoRef ? { documentoRef } : {}) },
      }));
    }
  };

  const cambiarPoliza = (c: Partial<NonNullable<BorradorRifa['poliza']>>) =>
    a.cambiar((x) => (x.poliza ? { ...x, poliza: { ...x.poliza, ...c } } : x));

  /** Sube la póliza al elegirla; el borrador guarda la referencia solo si la subida sale bien. */
  const subir = (f: File) => {
    const e = revisarArchivo('poliza', f);
    if (e) return setErrores((x) => ({ ...x, archivo: e }));
    setErrores((x) => ({ ...x, archivo: '' }));
    const anterior = propia.archivo;
    const clave = nuevaClave();
    a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, archivo: { nombre: f.name, bytes: f.size, url: URL.createObjectURL(f), subiendo: true, clave } } }));
    repo.subirArchivo('poliza', f, f.name).then(
      (s) => {
        const l2 = a.cambiarLocales((x) =>
          x.polizaPropia.archivo?.clave === clave
            ? { ...x, polizaPropia: { ...x.polizaPropia, archivo: { ...x.polizaPropia.archivo, subiendo: false, referencia: s.referencia, ...(s.simulado ? { simulado: true } : {}) } } }
            : x,
        );
        if (l2.polizaPropia.archivo?.clave === clave) cambiarPoliza({ documentoRef: s.referencia });
      },
      (err: unknown) => {
        a.cambiarLocales((x) => (x.polizaPropia.archivo?.clave === clave ? { ...x, polizaPropia: { ...x.polizaPropia, archivo: anterior } } : x));
        setErrores((x) => ({ ...x, archivo: mensajeSubida(err) }));
      },
    );
  };

  const validar = () => {
    if (!modo) {
      setError('Elige cómo vas a asegurar el premio.');
      return false;
    }
    if (modo === 'aliada') {
      a.cambiarLocales((x) => ({ ...x, polizaElegida: true }));
      return true;
    }
    const e: Record<string, string> = {};
    if (!propia.archivo) e.archivo = 'Sube la póliza en PDF.';
    else if (propia.archivo.subiendo) e.archivo = 'Espera a que termine de subir la póliza.';
    if (!propia.aseguradora.trim()) e.aseguradora = 'Escribe el nombre de la aseguradora.';
    if (!propia.numero.trim()) e.numero = 'Escribe el número de póliza.';
    const cubre = b.poliza?.valorAsegurado ?? 0;
    if (cubre < valor) e.valor = `La póliza cubre ${formatearPesos(cubre)}. Debe cubrir al menos ${formatearPesos(valor)}, el valor del premio.`;
    const hasta = fechaDeTexto(propia.vigencia.includes('-') ? formatearFecha(propia.vigencia) : propia.vigencia);
    if (vigencia && (!hasta || hasta < vigencia)) e.vigencia = `La póliza vence el ${hasta ? formatearFecha(hasta) : propia.vigencia}. Debe estar vigente al menos hasta el ${formatearFecha(vigencia)}.`;
    setErrores(e);
    return Object.values(e).every((v) => !v);
  };

  const campoError = (k: string) =>
    errores[k] ? (
      <span className="cl-campo__error" id={`r11-${k}-error`}>
        <Icono nombre="alerta" tamano={16} />
        <span>{errores[k]}</span>
      </span>
    ) : null;
  const vigenciaTexto = propia.vigencia.includes('-') ? formatearFecha(propia.vigencia) : propia.vigencia;

  return (
    <AsistentePasos paso={5} validar={validar} simulador={reglas ? <SimuladorConCalculo borrador={b} reglas={reglas} /> : null}>
      <div className="w5-form">
        <div className="w5-encabezado">
          <h2>Póliza del premio</h2>
          <p>La póliza respalda que el ganador reciba su premio.</p>
        </div>
        <section className="w5-tarjeta w5-tarjeta--gris w5-reglas" aria-label="Requisito">
          <span className="cl-icono-caja" style={{ background: '#fff' }}>
            <Icono nombre="verificado" />
          </span>
          <div className="w5-pila-1">
            <p>
              Debe cubrir al menos el valor del premio: <M>{formatearPesos(valor)}</M>.
            </p>
            {vigencia ? (
              <p>
                Debe estar vigente hasta el <M>{formatearFecha(vigencia)}</M>, <M>{MESES_VIGENCIA_POLIZA}</M> meses después del sorteo. <ChipSupuesto />
              </p>
            ) : null}
          </div>
        </section>
        <div className="w5-opciones" role="radiogroup" aria-label="Cómo vas a asegurar el premio" {...(error ? { 'aria-describedby': 'r11-error' } : {})}>
          {(
            [
              ['aliada', 'Cotizar con la aseguradora aliada', 'La pagas aquí, junto con los derechos y la comisión.'],
              ['propia', 'Subir una póliza propia', 'Si ya tienes una que cumple el requisito.'],
            ] as const
          ).map(([m, t, d]) => (
            <button key={m} type="button" role="radio" aria-checked={modo === m} className={`w5-opcion${modo === m ? ' is-elegida' : ''}`} style={{ minHeight: 96 }} onClick={() => elegirModo(m)}>
              <span className="w5-radio" />
              <div className="w5-pila-1">
                <p className="w5-opcion__t">{t}</p>
                <p className="w5-opcion__d">{d}</p>
              </div>
            </button>
          ))}
        </div>
        {error ? (
          <span className="cl-campo__error" id="r11-error" role="alert">
            <Icono nombre="alerta" tamano={16} />
            <span>{error}</span>
          </span>
        ) : null}

        {modo === 'aliada' && reglas ? (
          cotizando ? (
            <section className="w5-tarjeta w5-tarjeta--tinta w5-pila-3" aria-label="Cotización" role="status">
              <p className="w5-gris">Cotizando con la aseguradora aliada…</p>
              <div className="cl-esqueleto" style={{ height: 120, borderRadius: 12, background: 'var(--cl-color-neutro-100)' }} />
            </section>
          ) : (
            <>
              <section className="w5-tarjeta w5-tarjeta--tinta w5-pila-3" aria-label="Cotización">
                <div className="w5-fila-sep">
                  <div>
                    <p className="cl-rotulo">Cotización</p>
                    <p className="w5-h4">Aseguradora aliada</p>
                  </div>
                  <span className="cl-icono-caja">
                    <Icono nombre="poliza" />
                  </span>
                </div>
                <dl className="w5-dl">
                  <div style={{ gridColumn: '1/-1' }}>
                    <dt>Tipo</dt>
                    <dd>Póliza de cumplimiento para la entrega del premio</dd>
                  </div>
                  <div>
                    <dt>Valor asegurado</dt>
                    <dd className="w5-dato">{formatearPesos(valor)}</dd>
                  </div>
                  <div>
                    <dt>
                      Vigencia <ChipSupuesto />
                    </dt>
                    <dd>Desde la expedición hasta el {vigencia ? <M>{formatearFecha(vigencia)}</M> : '—'}</dd>
                  </div>
                </dl>
                <hr className="w5-linea" />
                <div className="w5-des">
                  <span className="w5-des__et w5-fuerte">
                    Prima
                    <ChipOrigen origen={reglas.porcentajes.poliza.origen} />
                  </span>
                  <span className="w5-des__cifra" style={{ fontSize: 20, lineHeight: '25px' }}>
                    {formatearPesos(prima)}
                  </span>
                  <span className="w5-des__base">
                    <Pct p={reglas.porcentajes.poliza} /> del valor del premio
                  </span>
                </div>
                <p className="w5-pie w5-gris">La aseguradora la expide cuando confirmemos tu pago. La prima no se devuelve.</p>
                <p>
                  <a className="w5-enlace" href="#condiciones" onClick={(e) => e.preventDefault()}>
                    Ver condiciones de la póliza
                  </a>
                </p>
              </section>
              {l.polizaElegida ? (
                <div className="w5-fila-sep" style={{ padding: '4px 0' }}>
                  <p className="w5-estado" role="status">
                    <Icono nombre="verificado" tamano={20} className="w5-ico-verde" />
                    Elegiste esta póliza. La pagas en el resumen.
                  </p>
                  <button className="cl-btn cl-btn--texto" type="button" style={{ minHeight: 40 }} onClick={() => a.cambiarLocales((x) => ({ ...x, polizaElegida: false }))}>
                    Cambiar
                  </button>
                </div>
              ) : (
                <button className="cl-btn" type="button" style={{ alignSelf: 'flex-start' }} onClick={() => a.cambiarLocales((x) => ({ ...x, polizaElegida: true }))}>
                  Elegir esta póliza
                </button>
              )}
            </>
          )
        ) : null}

        {modo === 'propia' ? (
          <section className="w5-pila-4" aria-label="Póliza propia">
            <div className={`cl-campo${errores.archivo ? ' is-error' : ''}`}>
              <span className="cl-campo__etiqueta" id="r11-pdf">
                Póliza en PDF
              </span>
              <input
                ref={archivoRef}
                className="cl-oculto"
                type="file"
                accept="application/pdf,.pdf"
                aria-labelledby="r11-pdf"
                {...(errores.archivo ? { 'aria-invalid': true, 'aria-describedby': 'r11-archivo-error' } : {})}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) subir(f);
                  e.target.value = '';
                }}
              />
              {propia.archivo ? (
                <div className="w5-archivo">
                  <span className="cl-icono-caja">
                    <Icono nombre="poliza" />
                  </span>
                  <div className="w5-pila-1" style={{ minWidth: 0 }}>
                    <p className="w5-archivo__nombre">{propia.archivo.nombre}</p>
                    {propia.archivo.subiendo ? (
                      <p className="w5-pie w5-gris" role="status" aria-live="polite">
                        Subiendo…{propia.archivo.bytes > 0 ? <> · <M>{formatearMB(propia.archivo.bytes).replace(' MB', '')}</M> MB</> : null}
                      </p>
                    ) : propia.archivo.progreso !== undefined && propia.archivo.progreso < 100 ? (
                      <>
                        <p className="w5-pie w5-gris">
                          Subiendo… <M>{propia.archivo.progreso}</M>&nbsp;% · <M>{formatearMB(propia.archivo.bytes).replace(' MB', '')}</M> MB
                        </p>
                        <div className="cl-progreso cl-progreso--fina">
                          <div className="cl-progreso__barra" role="progressbar" aria-valuenow={propia.archivo.progreso} aria-valuemin={0} aria-valuemax={100} aria-label="Subiendo la póliza">
                            <span style={{ ['--valor' as string]: `${propia.archivo.progreso}%` }} />
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="w5-fila" style={{ gap: 8 }}>
                        {propia.archivo.bytes > 0 ? <span className="w5-pie w5-gris w5-mono">{formatearMB(propia.archivo.bytes)}</span> : null}
                        <span className="w5-coincide">
                          <Icono nombre="verificado" tamano={16} />
                          Lista
                        </span>
                      </p>
                    )}
                  </div>
                  <button
                    className="cl-btn cl-btn--texto"
                    type="button"
                    style={{ minHeight: 40 }}
                    onClick={() => {
                      a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, archivo: null } }));
                      cambiarPoliza({ documentoRef: undefined });
                    }}
                  >
                    {propia.archivo.subiendo || (propia.archivo.progreso !== undefined && propia.archivo.progreso < 100) ? 'Cancelar' : 'Quitar'}
                  </button>
                </div>
              ) : (
                <div className={`w5-soltar-grande${errores.archivo ? ' is-error' : ''}`} style={{ minHeight: 120 }}>
                  <p className="w5-h4" style={{ color: 'var(--cl-texto)' }}>
                    Arrastra el archivo aquí
                  </p>
                  <button className="cl-btn cl-btn--secundario" type="button" onClick={() => archivoRef.current?.click()}>
                    Elegir archivo
                  </button>
                </div>
              )}
              {campoError('archivo')}
              <span className="cl-campo__ayuda">{monoNumeros(textoArchivosPermitidos('poliza'))}</span>
              <AvisoSimulado simulado={propia.archivo?.simulado} />
            </div>
            <div className="w5-fila-campos w5-fila-campos--308">
              <div className={`cl-campo${errores.aseguradora ? ' is-error' : ''}`}>
                <label className="cl-campo__etiqueta" htmlFor="r11-aseguradora">
                  Aseguradora
                </label>
                <span className="cl-entrada">
                  <input
                    id="r11-aseguradora"
                    value={propia.aseguradora}
                    aria-invalid={!!errores.aseguradora}
                    onChange={(e) => a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, aseguradora: e.target.value } }))}
                  />
                </span>
                {campoError('aseguradora')}
              </div>
              <div className={`cl-campo${errores.numero ? ' is-error' : ''}`}>
                <label className="cl-campo__etiqueta" htmlFor="r11-numero">
                  Número de póliza
                </label>
                <span className="cl-entrada cl-entrada--mono">
                  <input
                    id="r11-numero"
                    value={propia.numero}
                    aria-invalid={!!errores.numero}
                    onChange={(e) => {
                      const numero = e.target.value;
                      a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, numero } }));
                      cambiarPoliza({ numero });
                    }}
                  />
                </span>
                {campoError('numero')}
              </div>
              <div className={`cl-campo${errores.valor ? ' is-error' : ''}`}>
                <label className="cl-campo__etiqueta" htmlFor="r11-valor">
                  Valor asegurado
                </label>
                <span className="cl-entrada cl-entrada--mono">
                  <span className="cl-entrada__prefijo">$</span>
                  <input
                    id="r11-valor"
                    inputMode="numeric"
                    value={b.poliza?.valorAsegurado ? agruparMiles(b.poliza.valorAsegurado) : ''}
                    aria-invalid={!!errores.valor}
                    onChange={(e) => cambiarPoliza({ valorAsegurado: leerPesos(e.target.value) ?? 0 })}
                  />
                </span>
                {campoError('valor')}
              </div>
              <div className={`cl-campo${errores.vigencia ? ' is-error' : ''}`}>
                <label className="cl-campo__etiqueta" htmlFor="r11-vigencia">
                  Vigente hasta
                </label>
                <span className="cl-entrada cl-entrada--mono">
                  <input
                    id="r11-vigencia"
                    value={vigenciaTexto}
                    placeholder="DD/MM/AAAA"
                    aria-invalid={!!errores.vigencia}
                    onChange={(e) => a.cambiarLocales((x) => ({ ...x, polizaPropia: { ...x.polizaPropia, vigencia: e.target.value } }))}
                  />
                  <Icono nombre="fecha" tamano={20} />
                </span>
                {campoError('vigencia')}
              </div>
            </div>
            <div className="w5-nota">
              <Icono nombre="info" tamano={20} />
              <p style={{ fontSize: 16, lineHeight: '24px' }}>Revisamos la póliza con la aseguradora antes de autorizar la rifa. No pagas póliza en Clover.</p>
            </div>
          </section>
        ) : null}
      </div>
    </AsistentePasos>
  );
}
