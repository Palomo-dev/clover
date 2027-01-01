'use client';

/**
 * «Tu código de entrega»: se le muestra a quien entrega el premio. Se pide aquí, sale una sola vez y también llega por
 * correo; cada vez que se pide otro, el anterior deja de servir. Estados: sin pedir, visible, usado y bloqueado.
 */
import { useState } from 'react';
import { ErrorDatos, fecha, fechaHora, type Reclamo } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { Tarjeta } from '@/locales/kit';
import { AvisoCelular, useCelular } from '@/locales/f2/celular';
import { Cuadro, Franja } from '@/locales/f2/comunes';

const SOLO_EN_TUS_MANOS = 'Muéstralo solo cuando tengas el premio en tus manos.';

export type EstadoCodigo = 'sin-pedir' | 'pedido' | 'visible' | 'usado' | 'bloqueado';

export function estadoDelCodigo(c: Reclamo['codigoEntrega']): EstadoCodigo {
  if (!c) return 'sin-pedir';
  if (c.validadoEn) return 'usado';
  // Al pedir uno nuevo se levanta el bloqueo: si llegó un código, se muestra.
  if (c.codigo) return 'visible';
  if (c.bloqueado) return 'bloqueado';
  return c.generadoEn ? 'pedido' : 'sin-pedir';
}

export function CodigoEntrega({ boletoId, codigo, suelto = false }: { boletoId: string; codigo: Reclamo['codigoEntrega']; /** Dentro de un diálogo: sin tarjeta ni título. */ suelto?: boolean }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [c, setC] = useState(codigo);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Hubo uno antes: el que se muestra ahora lo reemplaza.
  const [reemplaza, setReemplaza] = useState(false);
  const estado = estadoDelCodigo(c);

  const pedir = async () => {
    setOcupado(true);
    setError(null);
    try {
      const nuevo = (await repo.pedirCodigoEntrega(boletoId)).codigoEntrega;
      setReemplaza(Boolean(c?.generadoEn));
      setC(nuevo);
    } catch (e) {
      setError(e instanceof ErrorDatos && e.message ? e.message : 'No pudimos mostrar tu código. Intenta de nuevo.');
    } finally {
      setOcupado(false);
    }
  };
  const boton = (texto: string, principal = true) => (
    <button type="button" className={`cl-btn${principal ? '' : ' cl-btn--secundario cl-btn--compacto'}`} disabled={ocupado} onClick={() => void pedir()}>
      {ocupado ? 'Buscando…' : texto}
    </button>
  );

  const texto = {
    'sin-pedir': SOLO_EN_TUS_MANOS,
    pedido: `Te enviamos uno a tu correo el ${c?.generadoEn ? fecha(c.generadoEn) : ''}. Si pides otro aquí, el anterior ya no sirve.`,
    visible: SOLO_EN_TUS_MANOS,
    usado: `Lo mostraste el ${c?.validadoEn ? fechaHora(c.validadoEn) : ''}. Ya no necesitas otro.`,
    bloqueado: 'Lo escribieron mal varias veces y lo bloqueamos. Pide uno nuevo y muéstralo tú.',
  }[estado];

  if (celular) {
    const titulo = estado === 'usado' ? 'Ya usaste tu código de entrega' : estado === 'bloqueado' ? 'Tu código de entrega se bloqueó' : suelto ? '' : 'Tu código de entrega';
    const accion = { 'sin-pedir': 'Ver mi código', pedido: 'Ver un código nuevo', visible: 'Pedir otro código', usado: '', bloqueado: 'Pedir un código nuevo' }[estado];
    return (
      <div className={`cb-codigo${suelto ? '' : ' ca-tarjeta'}`}>
        <div className="cb-codigo__cabeza">
          <Cuadro icono={estado === 'usado' ? 'check' : 'candado'} tono={estado === 'bloqueado' ? 'ambar' : 'menta'} />
          <div>
            {titulo && <h2>{titulo}</h2>}
            <p className="cb-pie">{estado === 'pedido' ? `Ya pediste uno el ${c?.generadoEn ? fecha(c.generadoEn) : ''} y está en tu correo. Si pides otro, el anterior ya no sirve.` : texto}</p>
          </div>
        </div>
        {estado === 'visible' && c?.codigo && (
          <div className="cb-codigo__visible" role="status">
            <b aria-label={`Tu código es ${c.codigo.split('').join(' ')}`}>{c.codigo}</b>
            <p>
              {reemplaza ? 'Este es tu código nuevo. El anterior ya no sirve.' : 'También te lo enviamos al correo.'}
              {c.vence ? ` Sirve hasta el ${fechaHora(c.vence)}.` : ''}
            </p>
          </div>
        )}
        {error && (
          <AvisoCelular tono="alerta" icono="alerta">
            {error}
          </AvisoCelular>
        )}
        {accion && (
          <button type="button" className={`cl-btn cl-btn--bloque${estado === 'visible' ? ' cl-btn--secundario' : ''}`} disabled={ocupado} onClick={() => void pedir()}>
            {ocupado ? 'Buscando…' : accion}
          </button>
        )}
      </div>
    );
  }

  const contenido = (
    <>
      <div className="cw-codigo__cabeza">
        <Cuadro icono={estado === 'usado' ? 'check' : 'candado'} tono={estado === 'bloqueado' ? 'ambar' : 'menta'} />
        <div>
          {!suelto && <h2>{estado === 'usado' ? 'Ya usaste tu código de entrega' : estado === 'bloqueado' ? 'Tu código de entrega se bloqueó' : 'Tu código de entrega'}</h2>}
          <p>{texto}</p>
        </div>
        {estado === 'sin-pedir' && boton('Ver mi código', suelto)}
        {estado === 'pedido' && boton('Ver un código nuevo', suelto)}
        {estado === 'bloqueado' && boton('Pedir un código nuevo')}
      </div>
      {estado === 'visible' && c?.codigo && (
        <div className="cw-codigo__visible" role="status">
          <b aria-label={`Tu código es ${c.codigo.split('').join(' ')}`}>{c.codigo}</b>
          <p>
            {reemplaza ? 'Este es tu código nuevo. El anterior ya no sirve.' : 'También te lo enviamos al correo.'}
            {c.vence ? ` Sirve hasta el ${fechaHora(c.vence)}.` : ''}
          </p>
          {boton('Pedir otro código', false)}
        </div>
      )}
      {error && (
        <Franja icono="alerta" tono="ambar" className="cw-codigo__error">
          {error}
        </Franja>
      )}
    </>
  );
  return suelto ? <div className="cw-codigo">{contenido}</div> : <Tarjeta className="cw-codigo">{contenido}</Tarjeta>;
}
