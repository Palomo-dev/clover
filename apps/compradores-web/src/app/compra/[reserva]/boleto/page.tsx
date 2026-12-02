'use client';

/**
 * C7 · Boleto (diseno/cweb/f1/C7-1440.html y C7-390.html). Confirmación mesurada y el boleto a nombre
 * de quien compró. Lee los boletos que salieron del pago; si se entra directo, los de la reserva o,
 * para revisar, un boleto por su id (`/compra/b-0427/boleto?medio=pse`).
 */
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Fragment, useState, useSyncExternalStore } from 'react';
import { MEDIOS_PAGO, fecha, nombreLoteria, pesos, type BoletoConRifa, type MedioPago } from '@clover/datos-compradores';
import { Icono, Marco } from '@/locales';
import { useConsulta, useDemo } from '@/datos/consulta';
import { ensayo, useSesion } from '@/datos/proveedor';
import { AvisoFlotante, SimboloGirando, useMedia } from '@/locales/f1/comun';
import { MenuContextual, useCompartir } from '@/locales/f1/capas';
import { BoletoDigital, boletoPng, descargar } from '@/locales/f1/boleto';
import { HuellaBoleto } from '@/locales/huella';
import { EstadoTalon, FranjaSello, useSellos } from '@/locales/sorteo/sello';
import { CLAVES, memoria, useGuardado, type PagoRecordado } from '@/locales/f1/memoria';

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
  const demo = useDemo();
  const { comprador } = useSesion();
  const horizontal = useMedia('(min-width: 900px)', true);
  const verEnsayo = ensayo || demo === 'ensayo';
  const [aviso, setAviso] = useState<string | null>(null);
  const [permisoUsuario, setPermiso] = useState<Permiso | null>(null);
  const [invitacion, setInvitacion] = useState(true);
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

  const boletos = consulta.estado === 'listo' ? consulta.datos : [];
  const primero = boletos[0];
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

  const guardar = async (como: string) => {
    if (!primero) return;
    if (como === 'pdf' || como === 'todos') {
      window.print();
    } else {
      for (const b of boletos) {
        const png = await boletoPng(b.boleto, b.rifa, verEnsayo);
        if (png) descargar(png, `boleto-${b.boleto.numero}.png`);
      }
    }
    setAviso('Guardamos tu boleto.');
  };

  const activar = async () => {
    if (typeof Notification === 'undefined') return setPermiso('negado');
    const r = await Notification.requestPermission();
    if (r === 'granted') {
      memoria.marcarNotificaciones();
      setPermiso('oculto');
    } else setPermiso('negado');
  };

  let contenido: React.ReactNode;
  if (consulta.estado === 'cargando') {
    contenido = (
      <div className="cw-f1-col cw-f1-c7-cargando" role="status">
        <SimboloGirando />
        <p className="cl-cuerpo cw-f1-m16">Generando tu boleto…</p>
        <div className={`cw-f1-boleto-esq${horizontal ? '' : ' is-vertical'} cw-f1-m24`} aria-hidden="true">
          <span />
          <span />
        </div>
      </div>
    );
  } else if (consulta.estado === 'error' || !primero) {
    contenido = (
      <>
        <span className="cl-icono-caja cl-icono-caja--verde">
          <Icono nombre="verificado" />
        </span>
        <h1 className="cl-h2 cw-f1-m16 cw-f1-c7-titulo">Compra confirmada</h1>
        <div className="cl-estado cw-f1-m24" role="alert">
          <span className="cl-icono-caja">
            <Icono nombre="alerta" />
          </span>
          <p className="cl-cuerpo">Tu pago se aprobó, pero no pudimos mostrar el boleto. Ya está a tu nombre y lo encuentras en Boletos.</p>
          <Link className="cl-btn cl-btn--principal" href="/boletos">
            Ir a Boletos
          </Link>
        </div>
      </>
    );
  } else {
    const r = primero.rifa;
    contenido = (
      <>
        <span className="cl-icono-caja cl-icono-caja--verde">
          <Icono nombre="verificado" />
        </span>
        <h1 className="cl-h2 cw-f1-m16 cw-f1-c7-titulo">{verEnsayo ? 'Compra de ensayo confirmada' : 'Compra confirmada'}</h1>
        <p className="cl-cuerpo cw-f1-m8">
          {boletos.length === 1
            ? `Tu boleto ${numeros[0]} ya está a tu nombre.`
            : `Tus ${boletos.length} boletos ya están a tu nombre: ${lista(numeros)}.`}{' '}
          El sorteo es el {fecha(r.fechaSorteo)} con la {nombreLoteria(r.loteria)}.
        </p>
        <p className="cl-pie cl-texto-2 cw-f1-m4">
          {verEnsayo
            ? 'No se hizo ningún cobro.'
            : `Pagaste ${pesos(total)}${medio ? ` con ${MEDIOS_PAGO[medio]}` : ''} el ${fecha(pago?.fecha ?? primero.boleto.compradoEn)}.${comprador ? ` Te enviamos el comprobante a ${comprador.correo}.` : ''}`}
        </p>
        <div className="cw-f1-col cw-f1-boletos" style={{ marginTop: horizontal ? 40 : 24 }}>
          {boletos.map((b) => {
            const sello = sellos?.[b.boleto.id] ?? null;
            return (
              <Fragment key={b.boleto.id}>
                <BoletoDigital boleto={b.boleto} rifa={b.rifa} vertical={!horizontal} ensayo={verEnsayo} talon={sello && <EstadoTalon sello={sello} />} />
                {sello ? <FranjaSello sello={sello} boletoId={b.boleto.id} /> : <HuellaBoleto hash={b.boleto.hashBoleto} className="cw-f1-huella-c7" />}
              </Fragment>
            );
          })}
        </div>
        <div className="cw-f1-fila cw-f1-c7-acciones">
          <MenuContextual
            etiqueta="Guardar"
            claseBoton="cl-btn cw-f1-c7-boton"
            boton={
              <>
                <Icono nombre="descargar" />
                Guardar
              </>
            }
            opciones={[
              { id: 'imagen', texto: 'Guardar imagen' },
              { id: 'pdf', texto: 'Guardar PDF' },
              ...(boletos.length > 1 ? [{ id: 'todos', texto: 'Guardar todos en un PDF' }] : []),
            ]}
            alElegir={(o) => void guardar(o)}
          />
          <button className="cl-btn cl-btn--secundario cw-f1-c7-boton" type="button" onClick={compartir}>
            <Icono nombre="compartir" />
            Compartir
          </button>
        </div>
        <Link className="cl-btn cl-btn--texto cw-f1-m16 cw-f1-sin-relleno cw-f1-c7-ver" href="/boletos">
          Ver mis boletos
        </Link>
        {permiso !== 'oculto' && (
          <section className="cw-f1-permiso cw-f1-m32 cw-solo-escritorio" aria-labelledby="perm-t">
            <span className="cl-icono-caja">
              <Icono nombre="fecha" />
            </span>
            <div className="cw-f1-col">
              {permiso === 'preguntar' ? (
                <>
                  <h2 className="cl-h3" id="perm-t">
                    ¿Te avisamos del sorteo?
                  </h2>
                  <p className="cl-cuerpo cl-texto-2 cw-f1-m4">
                    Te escribimos cuando se acerque el sorteo, cuando salga el resultado y si hay novedades de tus rifas. Nada más.
                  </p>
                  <div className="cw-f1-fila cw-f1-m16" style={{ gap: 12 }}>
                    <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void activar()}>
                      Activar notificaciones
                    </button>
                    <button
                      className="cl-btn cl-btn--texto"
                      type="button"
                      onClick={() => {
                        memoria.marcarNotificaciones();
                        setPermiso('oculto');
                      }}
                    >
                      Ahora no
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="cl-h3" id="perm-t">
                    Permite las notificaciones en tu navegador.
                  </h2>
                  <div className="cw-f1-fila cw-f1-m16" style={{ gap: 12 }}>
                    <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void activar()}>
                      Intentar de nuevo
                    </button>
                    <button
                      className="cl-btn cl-btn--texto"
                      type="button"
                      onClick={() => {
                        memoria.marcarNotificaciones();
                        setPermiso('oculto');
                      }}
                    >
                      Ahora no
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        )}
        {invitacion && (
          <section className="cw-f1-invitacion-tarjeta cw-f1-m24 cw-f1-solo-movil" aria-label="Invitación a la app">
            <Image src="/marca/clover_simbolo_positivo_sinfondo.svg" alt="" width={24} height={24} unoptimized />
            <div className="cw-f1-col" style={{ paddingRight: 32 }}>
              <p className="cl-cuerpo-fuerte">Instala la app para ver el sorteo en vivo y recibir el resultado.</p>
              <p className="cl-pie cl-texto-2 cw-f1-m4">Tu boleto ya es válido. También te llega por correo.</p>
              <a className="cl-btn cl-btn--secundario cw-f1-m12" href="#instalar-app" style={{ alignSelf: 'flex-start' }}>
                Instalar la app
              </a>
            </div>
            <button className="cl-btn-icono cw-f1-cerrar" type="button" aria-label="Cerrar" onClick={() => setInvitacion(false)}>
              <Icono nombre="cerrar" tam={20} />
            </button>
          </section>
        )}
      </>
    );
  }

  return (
    <Marco activa={null}>
      <div className="cw-pagina cw-f1-c7">
        <div className="cw-f1-col cw-f1-c7-columna">{contenido}</div>
      </div>
      {dialogo}
      <AvisoFlotante texto={aviso} tipo="exito" alCerrar={() => setAviso(null)} />
    </Marco>
  );
}
