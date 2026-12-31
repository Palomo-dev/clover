'use client';

/** R14 · Pestaña «Compradores»: el total, el buscador por alias, el orden y las compras más recientes. Solo se ve el alias. */
import Link from 'next/link';
import { useState } from 'react';
import { formatearCantidad, formatearPesos, type Conversacion, type Venta } from '@clover/datos-rifadores';
import { Avatar, Boton, Buscador, Icono } from '@clover/ui-web';
import { EstadoCentrado } from '@/locales/kit';
import { chatDe, cuandoVenta, numerosCortos, textoBoletos } from './panel-piezas';

const POR_VEZ = 10;
const MEDIO: Record<string, string> = { 'Tarjeta débito o crédito': 'Tarjeta' };

export function PestanaCompradores({
  ventas,
  total,
  vendidos,
  hoy,
  cifras,
  conversaciones,
  alAbrir,
  alCopiar,
}: {
  ventas: readonly Venta[];
  /** Compradores distintos. */
  total: number;
  vendidos: number;
  hoy: string;
  cifras: number;
  conversaciones: readonly Conversacion[];
  /** Abre el detalle de un boleto de esa compra. */
  alAbrir: (numero: number) => void;
  /** Sin compradores se copia el enlace; con las ventas cerradas, no. */
  alCopiar?: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [orden, setOrden] = useState<'recientes' | 'boletos'>('recientes');
  const [tope, setTope] = useState(POR_VEZ);
  if (total === 0 && ventas.length === 0) {
    return (
      <EstadoCentrado
        nivel={2}
        icono="usuarios"
        titulo="Aún no tienes compradores"
        texto="Cuando alguien compre, lo ves aquí al instante."
        {...(alCopiar ? { acciones: <Boton onClick={alCopiar}>Copiar el enlace</Boton> } : {})}
      />
    );
  }
  const buscado = texto.trim().toLowerCase();
  const filtradas = buscado ? ventas.filter((v) => v.comprador.alias.toLowerCase().includes(buscado)) : ventas;
  const ordenadas = orden === 'boletos' ? [...filtradas].sort((a, b) => b.boletos.length - a.boletos.length) : filtradas;
  const visibles = ordenadas.slice(0, tope);
  const encontrados = new Set(filtradas.map((v) => v.comprador.alias)).size;
  return (
    <div className="rw-p-compradores">
      <h2 className="cl-solo-lector">Compradores</h2>
      <div className="rw-p-compradores__filtros">
        <Buscador valor={texto} alCambiar={setTexto} etiqueta="Buscar por alias" />
        <div className="rw-p-chips" role="group" aria-label="Ordenar">
          <button type="button" className="cl-chip" aria-pressed={orden === 'recientes'} onClick={() => setOrden('recientes')}>
            Más recientes
          </button>
          <button type="button" className="cl-chip" aria-pressed={orden === 'boletos'} onClick={() => setOrden('boletos')}>
            Más boletos
          </button>
        </div>
      </div>
      <p className="rw-p-compradores__total" aria-live="polite">
        {buscado ? (
          <>
            <b>{formatearCantidad(encontrados)}</b> de {formatearCantidad(total)}
          </>
        ) : (
          <>
            <b>{formatearCantidad(total)}</b> {total === 1 ? 'comprador' : 'compradores'} · {textoBoletos(vendidos)}
          </>
        )}
      </p>
      {ventas.length === 0 ? null : filtradas.length === 0 ? (
        <EstadoCentrado nivel={2} icono="buscar" titulo={`No encontramos a «${texto.trim()}»`} texto="Busca por el alias que ves en la lista." />
      ) : (
        <div className="rw-p-tabla" role="table" aria-label="Compradores de la rifa">
          <div role="rowgroup">
            <div className="rw-p-tabla__fila rw-p-tabla__cabeza" role="row">
              {['Comprador', 'Números', 'Boletos', 'Pagó', 'Medio', 'Cuándo'].map((c) => (
                <span key={c} role="columnheader">
                  {c}
                </span>
              ))}
              <span role="columnheader">
                <span className="cl-solo-lector">Escribir</span>
              </span>
            </div>
          </div>
          <div role="rowgroup">
            {visibles.map((v) => {
              const alias = v.comprador.alias;
              const chat = chatDe(conversaciones, alias);
              return (
                <div className="rw-p-tabla__fila" role="row" key={v.id}>
                  <span role="cell" className="rw-p-tabla__quien">
                    <button type="button" aria-haspopup="dialog" onClick={() => alAbrir(v.boletos[0] as number)}>
                      <Avatar nombre={alias} {...(v.comprador.foto ? { imagen: v.comprador.foto } : {})} iniciales={alias.charAt(0).toUpperCase()} tamano={40} decorativo />
                      <span>{alias}</span>
                    </button>
                  </span>
                  <span role="cell" className="rw-p-tabla__numeros">
                    {numerosCortos(v.boletos, cifras)}
                  </span>
                  <span role="cell" className="rw-p-tabla__boletos">
                    {formatearCantidad(v.boletos.length)}
                    <span className="rw-solo-celular">&nbsp;{v.boletos.length === 1 ? 'boleto' : 'boletos'}</span>
                  </span>
                  <span role="cell" className="rw-p-tabla__pago">
                    {formatearPesos(v.total)}
                  </span>
                  <span role="cell" className="rw-p-tabla__medio">
                    {MEDIO[v.medio] ?? v.medio}
                  </span>
                  <span role="cell" className="rw-p-tabla__cuando">
                    {cuandoVenta(v, hoy)}
                  </span>
                  <span role="cell" className="rw-p-tabla__chat">
                    {chat ? (
                      <Link className="cl-btn-icono" href={chat} aria-label={`Escribirle a ${alias}`}>
                        <Icono nombre="mensajes" tamano={20} />
                      </Link>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {ordenadas.length > tope ? (
        <Boton variante="secundario" className="rw-p-compradores__mas" onClick={() => setTope((t) => t + POR_VEZ)}>
          Ver más
        </Boton>
      ) : null}
      <p className="rw-p-nota">
        {!buscado && ventas.length > 0 && ordenadas.length <= tope && ventas.reduce((s, v) => s + v.boletos.length, 0) < vendidos ? 'Aquí salen las compras más recientes. ' : ''}
        Ves su alias, no su nombre ni su teléfono. Solo conocerás los datos de quien gane, para entregarle el premio.
      </p>
    </div>
  );
}
