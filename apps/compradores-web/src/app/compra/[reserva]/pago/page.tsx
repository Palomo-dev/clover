'use client';

/**
 * C6 · Resumen y pago (diseno/cweb/f1/C6-1440*.html y C6-390.html).
 * Revisión: `?demo=ensayo` muestra la banda y el aviso de ensayo; `?pasarela=1` abre la pasarela;
 * `?medio=tarjeta` elige ese medio.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MEDIOS_PAGO, pesos, type MedioPago } from '@clover/datos-compradores';
import { Dialogo, Icono } from '@/locales';
import { useConsulta, useDemo } from '@/datos/consulta';
import { ensayo, useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso, AvisoFlotante, SimboloGirando } from '@/locales/f1/comun';
import { CabezaResumen, FilasResumen, MarcoCompraF1, ResponsableBloque, TemporizadorCompleto, TitularBoleto, useSegundos } from '@/locales/f1/compra';
import { CLAVES, memoria, useGuardado } from '@/locales/f1/memoria';
import { Pasarela, type ResultadoPasarela } from '@/locales/f1/pasarela';
import { useCompra } from '@/locales/f1/usarCompra';

const MEDIOS: { id: MedioPago; descripcion: string }[] = [
  { id: 'pse', descripcion: 'Débito desde tu cuenta bancaria' },
  { id: 'tarjeta', descripcion: 'Pagas con los datos de tu tarjeta' },
  { id: 'nequi', descripcion: 'Apruebas el pago en la app de Nequi' },
  { id: 'daviplata', descripcion: 'Apruebas el pago en la app de Daviplata' },
];

function FilasMedio({ medio, alElegir, nombre }: { medio: MedioPago | null; alElegir: (m: MedioPago) => void; nombre: string }) {
  return (
    <div className="cw-f1-medios" role="radiogroup" aria-label="Medio de pago">
      {MEDIOS.map((m) => (
        <label key={m.id} className={`cw-f1-medio${medio === m.id ? ' is-elegido' : ''}`}>
          <input className="cw-f1-radio" type="radio" name={nombre} checked={medio === m.id} onChange={() => alElegir(m.id)} />
          <span>
            <b>{MEDIOS_PAGO[m.id]}</b>
            <small>{m.descripcion}</small>
          </span>
        </label>
      ))}
    </div>
  );
}

export default function PaginaPago() {
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const repo = useRepositorio();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const compra = useCompra();
  const [medioUsuario, setMedio] = useState<MedioPago | null>(null);
  const [hoja, setHoja] = useState(false);
  const [pasarela, setPasarela] = useState(params.get('pasarela') === '1');
  const [procesando, setProcesando] = useState(false);
  const [errorPasarela, setErrorPasarela] = useState(false);
  const avisoGuardado = useGuardado<string>('session', CLAVES.aviso);
  const [avisoCerrado, setAvisoCerrado] = useState(false);
  const aviso = avisoCerrado ? null : avisoGuardado;
  const medioGuardado = useGuardado<MedioPago>('local', CLAVES.medio);
  const historial = useConsulta(async (r) => (comprador ? (await r.boletos()).length : 0), [comprador]);
  const verEnsayo = ensayo || demo === 'ensayo';

  const reserva = compra.estado === 'listo' ? compra.reserva : null;
  const irAVencida = useCallback(() => {
    if (!procesando) router.replace(`/compra/${compra.idReserva}/fallido?motivo=vencida`);
  }, [router, compra.idReserva, procesando]);
  const seg = useSegundos(procesando ? undefined : reserva?.vence, irAVencida);

  // Medio: el elegido aquí, el de la URL, el último usado o, si ya compró antes, PSE.
  const medioPedido = params.get('medio') as MedioPago | null;
  const medio: MedioPago | null =
    medioUsuario ??
    (medioPedido && medioPedido in MEDIOS_PAGO ? medioPedido : null) ??
    medioGuardado ??
    (historial.estado === 'listo' && historial.datos > 0 ? 'pse' : null);

  const reservandoNueva = useRef(false);
  // Sin sesión, al ingreso. Con `nueva`, se reserva al entrar y la dirección pasa a ser la de la reserva.
  useEffect(() => {
    if (cargandoSesion || compra.estado !== 'listo') return;
    if (!comprador) {
      const q = compra.reserva ? '' : `?rifa=${compra.rifa.id}&numeros=${compra.numeros.join(',')}`;
      router.replace(`/compra/${compra.idReserva}/ingreso${q}`);
      return;
    }
    if (!compra.reserva && !reservandoNueva.current) {
      reservandoNueva.current = true;
      repo
        .reservar(compra.rifa.id, compra.numeros)
        .then((r) => {
          memoria.guardarCompra(r.id, { rifaId: compra.rifa.id, numeros: r.numeros, origen: compra.origen });
          const resto = new URLSearchParams(params.toString());
          resto.delete('rifa');
          resto.delete('numeros');
          const q = resto.toString();
          router.replace(`/compra/${r.id}/pago${q ? `?${q}` : ''}`);
        })
        .catch(() => router.replace(`/rifas/${compra.rifa.id}/numeros?numeros=${compra.numeros.join(',')}`));
    }
  }, [cargandoSesion, comprador, compra, repo, router, params]);

  useEffect(() => {
    if (compra.estado === 'error' && compra.codigo === 'reserva_vencida') router.replace(`/compra/${compra.idReserva}/fallido?motivo=vencida`);
  }, [compra, router]);

  const cerrarAviso = useCallback(() => {
    setAvisoCerrado(true);
    memoria.borrarAviso();
  }, []);

  const elegir = (m: MedioPago) => {
    setMedio(m);
    memoria.guardarMedio(m);
    setHoja(false);
  };

  const resultado = async (r: ResultadoPasarela) => {
    if (!reserva || !medio) return;
    setPasarela(false);
    setProcesando(true);
    try {
      // «Simular pago rechazado» (ensayo): la pasarela simulada rechaza este pago.
      const pago = await repo.pagar(reserva.id, medio, r === 'rechazar' ? { simularRechazo: true } : undefined);
      if (pago.estado === 'aprobado') {
        memoria.guardarPago(reserva.id, {
          boletos: pago.boletos.map((b) => b.id),
          medio,
          fecha: new Date().toISOString(),
          referencia: pago.referencia,
        });
        router.replace(`/compra/${reserva.id}/boleto`);
      } else if (pago.estado === 'rechazado') {
        // Rechazado: no hay cobro y los números se liberan (comp/f1.md, decisión 14).
        memoria.guardarPago(reserva.id, { boletos: [], medio, fecha: new Date().toISOString(), referencia: pago.referencia });
        await repo.liberarReserva(reserva.id).catch(() => undefined);
        router.replace(`/compra/${reserva.id}/fallido?motivo=pago`);
      } else router.replace(`/compra/${reserva.id}/fallido?motivo=vencida`);
    } catch {
      setProcesando(false);
      setErrorPasarela(true);
    }
  };

  const total = compra.estado === 'listo' ? compra.rifa.precioBoleto * compra.numeros.length : 0;
  const pagar = (
    <>
      {!medio && (
        <p className="cl-pie cl-texto-2 cw-f1-m16" id="c6-sin-medio">
          Elige un medio de pago para continuar.
        </p>
      )}
      {errorPasarela && (
        <Aviso tipo="error" className="cw-f1-m16">
          No pudimos abrir la pasarela de pagos. Inténtalo de nuevo.
        </Aviso>
      )}
      <p className="cl-pie cl-texto-2 cw-f1-m16">
        Al pagar aceptas el{' '}
        <a className="cl-enlace" href="/perfil/cuenta#terminos" target="_blank" rel="noreferrer">
          reglamento
        </a>{' '}
        de esta rifa.
      </p>
      <button
        className={`cl-btn cl-btn--bloque cw-f1-m8 cw-f1-btn-52${medio ? ' cl-btn--compra' : ''}`}
        type="button"
        aria-disabled={!medio || !reserva}
        aria-describedby={!medio ? 'c6-sin-medio' : undefined}
        onClick={() => {
          if (!reserva) return;
          if (!medio) return setHoja(true);
          setErrorPasarela(false);
          setPasarela(true);
        }}
      >
        Pagar {pesos(total)}
      </button>
      <ResponsableBloque />
    </>
  );

  const medioMovil = (
    <div className="cw-f1-solo-movil cw-f1-col">
      <button type="button" className={`cw-f1-medio cw-f1-medio--fila${medio ? ' is-elegido' : ''}`} onClick={() => setHoja(true)} aria-haspopup="dialog">
        {medio ? (
          <>
            <span>
              <b>{MEDIOS_PAGO[medio]}</b>
              <small>{MEDIOS.find((m) => m.id === medio)?.descripcion}</small>
            </span>
            <span className="cl-btn cl-btn--texto cw-f1-btn-corto">Cambiar</span>
          </>
        ) : (
          <>
            <span>
              <b>Elige un medio de pago</b>
            </span>
            <Icono nombre="adelante" />
          </>
        )}
      </button>
    </div>
  );

  return (
    <MarcoCompraF1
      paso={3}
      reserva={reserva ?? undefined}
      seg={procesando ? null : seg}
      bandaEnsayo={verEnsayo}
      celular={{
        titulo: 'Resumen y pago',
        atras: compra.estado === 'listo' ? `/rifas/${compra.rifa.id}/numeros` : undefined,
      }}
    >
      <div className={`cw-pagina cw-f1-c6${procesando ? ' is-procesando' : ''}`}>
        <div className="cw-contenedor cw-reticula">
          <section className="cw-c8 cw-f1-col cw-f1-c6-principal">
            {procesando ? (
              <div className="cw-f1-form cw-f1-col cw-f1-procesando" role="status">
                <SimboloGirando />
                <h1 className="cl-h3 cw-f1-m16">Estamos confirmando tu pago</h1>
                <p className="cl-cuerpo cw-f1-m8">
                  Puede tardar unos minutos. Tus números siguen reservados mientras tanto. Si cierras esta pantalla, te avisamos y el boleto aparece en Boletos.
                </p>
              </div>
            ) : (
              <div className="cw-f1-form cw-f1-col">
                <h1 className="cl-h2 cw-solo-escritorio">Resumen y pago</h1>
                {verEnsayo && (
                  <Aviso className="cw-f1-m24">Estás en ensayo. Usa los datos de prueba de la pasarela: no se cobra nada.</Aviso>
                )}
                <h2 className="cl-h3 cw-f1-m24">Medio de pago</h2>
                <div className="cw-f1-m16 cw-solo-escritorio">
                  <FilasMedio medio={medio} alElegir={elegir} nombre="medio" />
                </div>
                <div className="cw-f1-m16 cw-f1-solo-movil">{medioMovil}</div>
                <p className="cw-f1-nota cw-f1-m16">
                  <Icono nombre="candado" />
                  <span>El pago lo procesa la pasarela de pagos. Clover no ve los datos de tu tarjeta ni de tu cuenta.</span>
                </p>
              </div>
            )}
          </section>

          {!procesando && (
            <aside className="cw-c4 cw-fija cw-f1-resumen cw-f1-c6-resumen" aria-label="Resumen de compra">
              {compra.estado === 'listo' ? (
                <>
                  {typeof seg === 'number' && <TemporizadorCompleto seg={seg} />}
                  <div className="cw-f1-c6-tarjeta">
                    <CabezaResumen rifa={compra.rifa} rifador={compra.rifador} />
                    <FilasResumen rifa={compra.rifa} numeros={compra.numeros} className="cw-f1-m16" />
                    <TitularBoleto comprador={comprador} className="cw-f1-m8" />
                  </div>
                  <div className="cw-f1-c6-pagar">{pagar}</div>
                </>
              ) : compra.estado === 'error' ? (
                <Aviso tipo="error">No encontramos tu reserva. Vuelve a elegir tus números.</Aviso>
              ) : (
                <div aria-busy="true" className="cw-f1-col" style={{ gap: 12 }}>
                  <span className="cl-oculto" role="status">
                    Cargando
                  </span>
                  <span className="cl-esqueleto" style={{ height: 150 }} />
                  <span className="cl-esqueleto" style={{ height: 260 }} />
                </div>
              )}
            </aside>
          )}
        </div>
      </div>

      {compra.estado === 'listo' && medio && (
        <Pasarela
          abierto={pasarela}
          medio={medio}
          total={total}
          concepto={`${compra.numeros.length === 1 ? 'Boleto' : 'Boletos'} ${compra.numeros.join(', ')} · ${compra.rifa.nombre}`}
          alResultado={(r) => void resultado(r)}
          alCancelar={() => setPasarela(false)}
        />
      )}
      <Dialogo abierto={hoja} alCerrar={() => setHoja(false)} titulo="Elige cómo pagar">
        <FilasMedio medio={medio} alElegir={elegir} nombre="medio-hoja" />
      </Dialogo>
      <AvisoFlotante
        texto={aviso}
        tipo="exito"
        alCerrar={cerrarAviso}
      />
    </MarcoCompraF1>
  );
}
