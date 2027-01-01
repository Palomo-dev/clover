'use client';

/**
 * C7 · Tu boleto, recién comprado (tablero Boleto): el boleto a nombre de quien compró y qué sigue. Lee los boletos que salieron del pago; si se entra directo, los de la reserva o,
 * para revisar, un boleto por su id (`/compra/b-0427/boleto?medio=pse`).
 */
import { useDescargar } from '@/datos/documentos';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { MEDIOS_PAGO, faltan, fecha, nombreLoteria, pesos, type BoletoConRifa, type MedioPago } from '@clover/datos-compradores';
import { BotonIcono, Icono, InsigniaVerificado } from '@clover/ui-web';
import { Marco, Pagina } from '@/locales';
import { AvisoFlotante, Dialogo, EstadoCentrado, Esqueleto } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { BoletoCompradoCelular, BoletoCompradoEspera } from '@/locales/f1/boleto-comprado-celular';
import { useCompartir } from '@/locales/f1/capas';
import { useMedia } from '@/locales/f1/comun';
import { BoletoTalon, descargarBoleto } from '@/locales/f2/boleto';
import { HuellaBoleto } from '@/locales/huella';
import { enlaceAbrible } from '@/locales/sorteo/comun';
import { useSellos } from '@/locales/sorteo/sello';
import { CLAVES, memoria, useGuardado, type PagoRecordado } from '@/locales/f1/memoria';
import { PremiosDelCombo, cuantosPremios, esCombo } from '@/locales/compra2026/combo';
import { QrEnlace } from '@/locales/compra2026/qr';

function lista(nums: string[]): string {
  return nums.length <= 1 ? (nums[0] ?? '') : `${nums.slice(0, -1).join(', ')} y ${nums[nums.length - 1]}`;
}

type Permiso = 'oculto' | 'preguntar' | 'negado';

/** Permiso de notificaciones del navegador como estado externo («servidor» al pintar en el servidor). */
function usePermisoNotificaciones(): NotificationPermission | 'servidor' | 'sin-soporte' {
  return useSyncExternalStore(
    () => () => undefined,
    () => (typeof Notification === 'undefined' ? 'sin-soporte' : Notification.permission),
    () => 'servidor',
  );
}

export default function PaginaBoleto() {
  const { reserva: id } = useParams<{ reserva: string }>();
  const params = useSearchParams();
  const { comprador } = useSesion();
  const { modo } = useRepositorio();
  const { descargar } = useDescargar();
  const [cual, setCual] = useState(0);
  const [qr, setQr] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [permisoUsuario, setPermiso] = useState<Permiso | null>(null);
  const movil = useMedia('(max-width: 767px)');
  const pago = useGuardado<PagoRecordado>('session', CLAVES.pago(id));
  const respondido = useGuardado<boolean>('local', CLAVES.notificaciones);
  const permisoNavegador = usePermisoNotificaciones();

  const consulta = useConsulta(async (r): Promise<BoletoConRifa[]> => {
    const recordado = memoria.pago(id);
    if (recordado) {
      const todos = await r.boletos();
      const mios = todos.filter((b) => recordado.boletos.includes(b.boleto.id));
      if (mios.length) return mios;
    }
    try {
      const reserva = await r.reserva(id);
      const todos = await r.boletos();
      const mios = todos.filter((b) => b.rifa.id === reserva.rifaId && reserva.numeros.includes(b.boleto.numero));
      if (mios.length) return mios;
    } catch {
      /* sin reserva: se prueba como id de boleto */
    }
    return [await r.boleto(id)];
  }, [id]);

  // Permiso previo: solo si el navegador no tiene las notificaciones activas y no se respondió antes.
  const permisoInicial: Permiso =
    consulta.estado !== 'listo' || respondido || permisoNavegador === 'granted' || permisoNavegador === 'servidor'
      ? 'oculto'
      : permisoNavegador === 'denied'
        ? 'negado'
        : 'preguntar';
  const permiso = permisoUsuario ?? permisoInicial;

  const comprados = consulta.estado === 'listo' ? consulta.datos : [];
  // En celular, del número más bajo al más alto, como en la app.
  const boletos = movil ? [...comprados].sort((a, b) => a.boleto.numero.localeCompare(b.boleto.numero)) : comprados;
  const primero = boletos[0];
  const actual = boletos[cual] ?? primero;
  const numeros = boletos.map((b) => b.boleto.numero);
  const medioQ = params.get('medio') as MedioPago | null;
  const medio = pago?.medio ?? (medioQ && medioQ in MEDIOS_PAGO ? medioQ : null);
  const total = boletos.reduce((s, b) => s + b.boleto.valor, 0);
  // TC1 · Sello público de cada boleto (recién comprado suele estar «sellando»). Con sello, su huella reemplaza a la de A-09.
  const sellos = useSellos(boletos.map((b) => b.boleto.id), consulta.estado === 'listo');

  const { compartir, dialogo } = useCompartir({
    titulo: 'Compartir tu boleto',
    texto: primero
      ? `Tengo el boleto ${lista(numeros)} de la rifa ${primero.rifa.nombre}. Sorteo: ${fecha(primero.rifa.fechaSorteo)}, ${nombreLoteria(primero.rifa.loteria)}.`
      : '',
    ruta: primero ? `/verificar?codigo=${encodeURIComponent(primero.boleto.codigoCorto ?? primero.boleto.codigo)}` : '/verificar',
  });

  const guardarImagen = async (solo?: BoletoConRifa) => {
    const cuales = solo ? [solo] : boletos;
    for (const b of cuales) await descargarBoleto(b.boleto, b.rifa, b.rifador);
    setAviso(cuales.length === 1 ? 'Guardamos la imagen de tu boleto.' : 'Guardamos las imágenes de tus boletos.');
  };
  // Con el PDF del boleto ya publicado, se descarga. Mientras no exista, el navegador imprime o guarda como PDF todos los de la compra.
  const guardarPdf = async (solo?: BoletoConRifa) => {
    const cuales = solo ? [solo] : boletos;
    if (modo === 'api') {
      // Todos los de la compra en un solo PDF; sin la referencia del pago, uno por uno.
      const rutas = pago?.referencia && !solo
        ? [`/pagos/${encodeURIComponent(pago.referencia)}/boletos.pdf`]
        : cuales.map((b) => `/boletos/${encodeURIComponent(b.boleto.id)}/comprobante.pdf`);
      for (const ruta of rutas) {
        const error = await descargar(ruta);
        if (error) return setAviso(error);
      }
      return setAviso(cuales.length === 1 ? 'Guardamos el PDF de tu boleto.' : 'Guardamos el PDF de tus boletos.');
    }
    const archivos = cuales.map((b) => sellos?.[b.boleto.id]?.enlacePdf);
    if (!archivos.length || !archivos.every(enlaceAbrible)) return window.print();
    for (const url of archivos) {
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = '';
      enlace.click();
    }
  };
  const codigoDe = (b: BoletoConRifa) => b.boleto.codigoCorto ?? b.boleto.codigo;
  const copiar = async (codigo: string) => {
    try {
      await navigator.clipboard.writeText(codigo);
      setAviso('Copiamos el código.');
    } catch {
      setAviso('No pudimos copiar el código. Selecciónalo y cópialo a mano.');
    }
  };
  const ahoraNo = () => {
    memoria.marcarNotificaciones();
    setPermiso('oculto');
  };

  const activar = async () => {
    if (typeof Notification === 'undefined') return setPermiso('negado');
    const r = await Notification.requestPermission();
    if (r === 'granted') {
      memoria.marcarNotificaciones();
      setPermiso('oculto');
    } else setPermiso('negado');
  };

  if (movil) {
    if (consulta.estado === 'cargando') return <BoletoCompradoEspera />;
    if (consulta.estado === 'error' || !primero) return <BoletoCompradoEspera fallo />;
    return (
      <BoletoCompradoCelular
        boletos={boletos}
        cual={cual}
        alElegir={setCual}
        medio={medio}
        pagado={pago?.fecha ?? primero.boleto.compradoEn}
        correo={comprador?.correo}
        todosEnPdf={modo !== 'api' || Boolean(pago?.referencia)}
        avisos={permiso}
        avisosActivos={permisoNavegador === 'granted'}
        alActivarAvisos={() => void activar()}
        alAhoraNo={ahoraNo}
        alCompartir={compartir}
        alCopiar={(codigo) => void copiar(codigo)}
        alGuardarImagen={(b) => void guardarImagen(b)}
        alGuardarPdf={(b) => void guardarPdf(b)}
      >
        {dialogo}
        {aviso && <AvisoFlotante texto={aviso} icono="check-circulo" alCerrar={() => setAviso(null)} />}
      </BoletoCompradoCelular>
    );
  }

  let contenido: React.ReactNode;
  if (consulta.estado === 'cargando') {
    contenido = (
      <div className="cw-jugando">
        <div className="cw-jugando__boleto" role="status">
          <Esqueleto alto={330} />
          <p className="cw-com__apoyo">Generando tu boleto…</p>
        </div>
      </div>
    );
  } else if (consulta.estado === 'error' || !primero || !actual) {
    contenido = (
      <div role="alert">
        <EstadoCentrado
          tono="exito"
          nivel={1}
          icono="check"
          titulo="Compra confirmada"
          texto="Tu pago se aprobó, pero no pudimos mostrar el boleto. Ya está a tu nombre y lo encuentras en Boletos."
          acciones={
            <Link className="cl-btn" href="/boletos">
              Ir a Boletos
            </Link>
          }
        />
      </div>
    );
  } else {
    const r = primero.rifa;
    const n = boletos.length;
    const antes = new Date(r.fechaSorteo) > new Date();
    const premios = esCombo(r) ? cuantosPremios(r) : 0;
    contenido = (
      <div className="cw-jugando">
        <div className="cw-jugando__boleto">
          {boletos.map((b, i) => (
            <div key={b.boleto.id} className={b === actual ? undefined : 'cw-jugando__otro'}>
              <BoletoTalon
                boleto={b.boleto}
                rifa={b.rifa}
                rifador={b.rifador}
                sello={sellos?.[b.boleto.id]?.estado ?? null}
                alAbrirQr={() => {
                  setCual(i);
                  setQr(true);
                }}
                alCopiar={() => void copiar(codigoDe(b))}
              />
            </div>
          ))}
          <div className="cw-jugando__cual">
            <p aria-live="polite">
              {n > 1 ? `Boleto ${cual + 1} de ${n}` : 'Tu boleto'} · {actual.boleto.titular} · <span className="cw-sin-corte">{pesos(actual.boleto.valor, actual.boleto.moneda)}</span>
            </p>
            {n === 2 && (
              <div>
                <BotonIcono icono="atras" etiqueta="Boleto anterior" variante="relleno" deshabilitado={cual === 0} onClick={() => setCual(cual - 1)} />
                <BotonIcono icono="adelante" etiqueta="Boleto siguiente" variante="relleno" deshabilitado={cual === n - 1} onClick={() => setCual(cual + 1)} />
              </div>
            )}
          </div>
          {n > 2 && (
            <section className="cw-otros" aria-labelledby="otros-t">
              <h2 id="otros-t">Los otros {n - 1}</h2>
              <ul>
                {boletos.map(
                  (b, i) =>
                    i !== cual && (
                      <li key={b.boleto.id}>
                        <button type="button" className="cl-numero is-mio" aria-label={`Ver el boleto ${b.boleto.numero}`} onClick={() => setCual(i)}>
                          {b.boleto.numero}
                        </button>
                      </li>
                    ),
                )}
              </ul>
            </section>
          )}
          {premios > 0 && (
            <section className="cw-otros" aria-labelledby="llevas-t">
              <h2 id="llevas-t">Lo que te llevas si sale</h2>
              <PremiosDelCombo rifa={r} />
            </section>
          )}
          {sellos && !sellos[actual.boleto.id] && <HuellaBoleto hash={actual.boleto.hashBoleto} />}
          {permiso !== 'oculto' && (
            <section className="cw-tarjeta cw-activar" aria-labelledby="perm-t">
              <span className="cl-icono-caja">
                <Icono nombre="notificaciones" />
              </span>
              <div>
                <h2 id="perm-t">{permiso === 'preguntar' ? '¿Te avisamos el resultado?' : 'Permite las notificaciones en tu navegador'}</h2>
                <p>
                  {permiso === 'preguntar'
                    ? 'También cuando se acerque el sorteo y si hay novedades de tus rifas.'
                    : 'Actívalas en los ajustes del navegador y vuelve a intentarlo.'}
                </p>
              </div>
              <div>
                <button className="cl-btn cl-btn--compacto" type="button" onClick={() => void activar()}>
                  {permiso === 'preguntar' ? 'Activar avisos' : 'Intentar de nuevo'}
                </button>
                <button className="cl-btn cl-btn--texto cl-btn--compacto" type="button" onClick={ahoraNo}>
                  Ahora no
                </button>
              </div>
            </section>
          )}
        </div>

        <div className="cw-jugando__lado">
          <InsigniaVerificado tamano={40} decorativo className="cw-jugando__sello" />
          <h1>{premios > 0 ? `Ya juegas por los ${premios}` : n > 1 ? `Ya juegas con ${n}` : 'Ya estás jugando'}</h1>
          <p>
            {n === 1 ? 'Tu boleto quedó a tu nombre.' : 'Tus boletos quedaron a tu nombre.'} {antes ? `Faltan ${faltan(new Date(), r.fechaSorteo)}.` : ''}
          </p>
          <div>
            <button className="cl-btn" type="button" onClick={compartir}>
              <Icono nombre="compartir" tamano={20} />
              Compartir
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void guardarPdf()}>
              <Icono nombre="descargar" tamano={20} />
              {n === 1 ? 'Descargar en PDF' : `Descargar los ${n} en PDF`}
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void guardarImagen()}>
              Guardar la imagen
            </button>
            <Link className="cl-btn cl-btn--secundario" href="/boletos">
              Mis boletos
            </Link>
          </div>
          <small>
            {`Pagaste ${pesos(total, primero.boleto.moneda)}${medio ? ` con ${MEDIOS_PAGO[medio]}` : ''} el ${fecha(pago?.fecha ?? primero.boleto.compradoEn)}.${comprador ? ` Te enviamos el comprobante a ${comprador.correo}.` : ''}`}
          </small>
        </div>
      </div>
    );
  }

  return (
    <Marco activa="boletos" pie celular={{ titulo: 'Tu boleto', atras: '/boletos' }}>
      <Pagina>{contenido}</Pagina>
      {actual && (
        <Dialogo abierto={qr} alCerrar={() => setQr(false)} titulo={`Boleto ${actual.boleto.numero}`} className="cw-dialogo--460">
          <div className="cw-qr-grande">
            <div>
              <QrEnlace enlace={`https://goclover.app/v/${codigoDe(actual)}`} etiqueta={`Código QR del boleto ${actual.boleto.numero}`} />
            </div>
            <b>{codigoDe(actual)}</b>
            <p>Cualquiera puede escanearlo para comprobar tu boleto.</p>
          </div>
        </Dialogo>
      )}
      {dialogo}
      {aviso && <AvisoFlotante texto={aviso} icono="check-circulo" alCerrar={() => setAviso(null)} />}
    </Marco>
  );
}
