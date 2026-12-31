'use client';

/** Lámina 07: cómo le fue. Todas las cifras son las que contó el servidor. */
import Link from 'next/link';
import { useState } from 'react';
import { enlaceVivo, formatearCantidad, formatearFecha, type FinVivo, type Rifa, type VivoDeRifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { copiarTexto } from '@/locales/f6/comunes';
import { AvisoFlotante } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { esTactil } from './transmision';
import { FilaVivo } from './piezas';

function porQueSeCerro(motivo: FinVivo | undefined, minutos: number): string {
  if (motivo === 'tiempo') return `Se cerró solo porque llegó al máximo de ${minutos} minutos.`;
  if (motivo === 'sin_senal') return 'Se cerró solo porque tu señal no volvió a tiempo.';
  if (motivo === 'rifa') return 'Se cerró solo porque la rifa ya no está en venta.';
  return '';
}

export function ResumenEnVivo({ id, rifa, vivo: alLlegar }: { id: string; rifa: Rifa; vivo: VivoDeRifa }) {
  const repo = useRepositorio();
  const [vivo, setVivo] = useState(alLlegar);
  const [cambiando, setCambiando] = useState<boolean | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);
  const ruta = `/rifas/${encodeURIComponent(id)}`;
  const u = vivo.ultimo;
  if (!u) return null;
  const { cifras: c, grabacion: g, corte } = u;
  const razon = porQueSeCerro(u.motivo, vivo.minutosMaximo);
  const conVideo = g?.estado === 'lista' || g?.estado === 'procesando';
  const visible = cambiando ?? g?.visible ?? false;

  const mostrar = (si: boolean) => {
    setCambiando(si);
    repo
      .mostrarGrabacionVivo(id, si)
      .then(setVivo, (e: unknown) => setAviso({ texto: e instanceof Error && e.message ? e.message : 'No pudimos cambiarlo. Intenta de nuevo.', mal: true }))
      .finally(() => setCambiando(null));
  };
  const compartir = async () => {
    const url = enlaceVivo(rifa.enlace, id);
    if (esTactil() && typeof navigator.share === 'function') return void navigator.share({ title: rifa.titulo, url }).catch(() => undefined);
    const bien = await copiarTexto(url);
    setAviso({ texto: bien ? 'Enlace copiado' : 'No pudimos copiar el enlace', mal: !bien });
  };
  const queda = !g ? '' : g.estado === 'procesando' ? 'La estamos guardando' : g.dias ? `Queda en la rifa ${g.dias} días` : g.hasta ? `Queda en la rifa hasta el ${formatearFecha(g.hasta)}` : 'Queda en la rifa';

  return (
    <Marco
      activo="rifas"
      titulo="Tu en vivo"
      apoyo={
        <>
          <span translate="no">{rifa.titulo}</span> · {id}
        </>
      }
      sinCabeceraEnMovil
      sinBarra="celular"
      celular={{ titulo: 'Tu en vivo', atras: ruta }}
      capas={aviso ? <AvisoFlotante texto={aviso.texto} icono={aviso.mal ? 'alerta' : 'check'} alCerrar={() => setAviso(null)} /> : null}
    >
      <div className="rv-resumen">
        <div>
          {corte ? (
            <section className="rv-tarjeta rv-corte" aria-label="Clover cerró tu en vivo">
              <h2>Clover cerró tu en vivo</h2>
              <p>{corte.motivo}</p>
              {corte.detalle ? <p translate="no">{corte.detalle}</p> : null}
              {corte.levantado ? (
                <p>Otra persona lo revisó y ya puedes volver a salir en vivo.</p>
              ) : (
                <>
                  <p>Si crees que es un error, escríbenos y lo revisa otra persona.</p>
                  <Boton variante="secundario" href="/historial?seccion=soporte" comoEnlace={Link}>
                    Pedir que lo revisen
                  </Boton>
                </>
              )}
            </section>
          ) : razon ? (
            <p className="rv-razon" role="status">
              {razon}
            </p>
          ) : null}
          <section className="rv-compraron" aria-label="Ventas del en vivo">
            <h2>Compraron mientras transmitías</h2>
            <p>{c.boletos === 1 ? '1 boleto' : `${formatearCantidad(c.boletos)} boletos`}</p>
          </section>
          <dl className="rv-tarjeta rv-cifras">
            <div>
              <dt>al aire</dt>
              <dd>{`${Math.max(1, Math.round(c.segundos / 60))} min`}</dd>
            </div>
            <div>
              <dt>{c.personas === 1 ? 'persona' : 'personas'}</dt>
              <dd>{formatearCantidad(c.personas)}</dd>
            </div>
            <div>
              <dt>{c.seguidoresNuevos === 1 ? 'seguidor nuevo' : 'seguidores nuevos'}</dt>
              <dd>{formatearCantidad(c.seguidoresNuevos)}</dd>
            </div>
          </dl>
        </div>
        <div>
          <ul className="rv-tarjeta">
            {c.preguntasSinResponder > 0 ? (
              <FilaVivo
                icono="preguntar"
                titulo={c.preguntasSinResponder === 1 ? '1 pregunta sin responder' : `${formatearCantidad(c.preguntasSinResponder)} preguntas sin responder`}
                apoyo={c.preguntasSinResponder === 1 ? 'Respóndela por mensaje' : 'Respóndelas por mensaje'}
                href="/mensajes"
                final={<Icono nombre="adelante" tamano={20} />}
              />
            ) : null}
            {g && conVideo && !corte ? (
              <>
                <li className="rv-fila">
                  <Icono nombre="video" />
                  <span className="rv-renglon__texto">
                    <b>La grabación</b>
                    <small>{visible ? queda : 'Nadie más la ve'}</small>
                  </span>
                  <input type="checkbox" role="switch" className="cl-interruptor" aria-label="Mostrar la grabación en la rifa" checked={visible} aria-checked={visible} disabled={cambiando !== null} onChange={(e) => mostrar(e.target.checked)} />
                </li>
                {visible ? <FilaVivo icono="compartir" titulo="Compartir la grabación" apoyo="Es el mismo enlace de la transmisión" alElegir={() => void compartir()} final={<Icono nombre="adelante" tamano={20} />} /> : null}
              </>
            ) : (
              <li className="rv-fila">
                <Icono nombre="video" />
                <span className="rv-renglon__texto">
                  <b>La grabación</b>
                  <small>{conVideo ? 'La tiene Clover para revisarla. Nadie más la ve' : g?.estado === 'borrada' ? 'Ya pasaron sus días y la borramos' : 'Esta vez no quedó guardada'}</small>
                </span>
              </li>
            )}
          </ul>
          <div className="rv-pie">
            <Boton bloque href={ruta} comoEnlace={Link}>
              Volver a la rifa
            </Boton>
          </div>
        </div>
      </div>
    </Marco>
  );
}
