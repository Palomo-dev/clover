'use client';

/** «Por qué te sale este video» y «¿Qué no te gustó?» (tableros PorQueVeo, PorQueCombo, NoMeInteresa y NoMeInteresaCombo). */
import Link from 'next/link';
import { useState } from 'react';
import type { ElementoDescubrir, MotivoNoInteresa, PedidoNoInteresa, PorQueVideo, RespuestaNoInteresa } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Casilla, Icono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Modal } from '../f3/comunes';
import { Aparte, Boton, Esperando, Fallo, Fila as FilaApp, FilaRadio, Hoja, NoCargo, useCelular } from '../cuenta-celular/piezas';
import { DibujoGusto, dibujoDe, dibujoDeGusto } from '../f3/intereses';
import { Cargando, EsqueletoLista, EstadoErrorCarga } from '../kit';
import { mensajeError } from './regalo-piezas';

const ICONO: Record<PorQueVideo['razones'][number]['icono'], NombreIcono> = { gusto: 'guardar', tema: 'empresa', lugar: 'ubicacion', persona: 'seguir', reloj: 'reloj', nuevo: 'rayo' };
const TONO: Record<string, string> = { Mucho: 'cl-etiqueta--activa', Bastante: 'cl-etiqueta--exito', Nuevo: 'cl-etiqueta--neutra' };

/** Primero lo que más le gusta. */
const puesto = (nivel?: string): number => (nivel === 'Mucho' ? 0 : nivel === 'Bastante' ? 1 : 2);

/** «Los carros» desde «Carros», «La tecnología» desde «Tecnología». */
export function conArticulo(categoria: string): string {
  const n = categoria.trim();
  if (/^(las?|los|el)\s/i.test(n)) return n.charAt(0).toUpperCase() + n.slice(1);
  const bajo = n.toLowerCase();
  const plural = /s$/.test(bajo.split(' ')[0] ?? bajo);
  const femenino = /^(moto|tecnolog|herramienta|vivienda|casa|finca)/.test(bajo);
  return `${plural ? (femenino ? 'Las' : 'Los') : femenino ? 'La' : 'El'} ${bajo}`;
}

function Fila({ icono, dibujo, titulo, detalle, nivel }: { icono: NombreIcono; dibujo?: string; titulo: string; detalle?: string; nivel?: string }) {
  return (
    <div className="cw-fila26">
      <span className="cl-icono-caja">{dibujo && dibujoDe(dibujo) ? <DibujoGusto nombre={dibujo} tamano={24} /> : <Icono nombre={icono} tamano={20} />}</span>
      <span className="cw-fila26__texto">
        <b>{titulo}</b>
        {detalle && <small>{detalle}</small>}
      </span>
      {nivel && <span className={`cl-etiqueta ${TONO[nivel] ?? 'cl-etiqueta--neutra'}`}>{nivel}</span>}
    </div>
  );
}

/** Lo mismo, con la caja Menta de la app y el dibujo del premio si lo tiene. */
const FilaRazon = ({ icono, dibujo, titulo, detalle, nivel }: { icono: NombreIcono; dibujo?: string; titulo: string; detalle?: string; nivel?: string }) => (
  <FilaApp
    titulo={titulo}
    {...(detalle ? { detalle } : {})}
    {...(dibujo && dibujoDeGusto(dibujo)
      ? {
          izquierda: (
            <span className="cc-caja" aria-hidden="true">
              <DibujoGusto nombre={dibujo} tamano={28} />
            </span>
          ),
        }
      : { icono })}
    {...(nivel ? { derecha: <span className={`cl-etiqueta ${TONO[nivel] ?? 'cl-etiqueta--neutra'}`}>{nivel}</span> } : {})}
  />
);

export function DialogoPorQue({ elemento, alCerrar, alVerMenos }: { elemento: ElementoDescubrir; alCerrar: () => void; alVerMenos: () => void }) {
  const c = useConsulta((r) => r.porQueVideo(elemento.video.id), [elemento.video.id]);
  const combo = Boolean(elemento.rifa.esCombo);
  const p = c.estado === 'listo' ? c.datos : null;
  const celular = useCelular();
  if (celular)
    return (
      <Hoja
        titulo={combo ? 'Por qué te sale este combo' : 'Por qué te sale este video'}
        alCerrar={alCerrar}
        className="cc-hoja--junta"
        acciones={
          p?.puedeAjustar ? (
            <div className="cc-dos">
              <Boton variante="secundario" alTocar={alVerMenos}>
                Ver menos así
              </Boton>
              <Boton href="/perfil/intereses">Mis gustos</Boton>
            </div>
          ) : (
            <Boton alTocar={alCerrar}>Entendido</Boton>
          )
        }
      >
        {c.estado === 'error' ? (
          <NoCargo titulo="No pudimos cargar esto" alReintentar={c.recargar} />
        ) : !p ? (
          <Esperando etiqueta="Cargando por qué te sale" altos={[60, 60, 60]} />
        ) : (
          <>
            <div className="cc-lisa">
              {[...(p.premios ?? [])]
                .sort((a, b) => puesto(a.nivel) - puesto(b.nivel))
                .map((x) => (
                  <FilaRazon key={x.id} icono="premio" dibujo={x.categoria} titulo={/^trae /i.test(x.titulo) ? x.titulo : `Trae ${x.titulo}`} {...(x.detalle ? { detalle: x.detalle } : {})} {...(x.nivel ? { nivel: x.nivel } : {})} />
                ))}
              {p.razones.map((x) => (
                <FilaRazon key={x.titulo} icono={ICONO[x.icono]} titulo={x.titulo} {...(x.icono === 'gusto' ? { dibujo: elemento.rifa.categoria } : {})} {...(x.detalle ? { detalle: x.detalle } : {})} />
              ))}
            </div>
            <Aparte>{p.regla}</Aparte>
          </>
        )}
      </Hoja>
    );
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={combo ? 'Por qué te sale este combo' : 'Por qué te sale este video'}
      pie={
        p?.puedeAjustar ? (
          <div className="cw-dos-botones26">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={alVerMenos}>
              Ver menos así
            </button>
            <Link className="cl-btn" href="/perfil/intereses">
              Mis gustos
            </Link>
          </div>
        ) : (
          <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
            Entendido
          </button>
        )
      }
    >
      {c.estado === 'error' ? (
        <EstadoErrorCarga titulo="No pudimos cargar esto" alReintentar={c.recargar} nivel={2} />
      ) : !p ? (
        <Cargando etiqueta="Cargando por qué te sale">
          <EsqueletoLista filas={3} />
        </Cargando>
      ) : (
        <>
          {p.premios?.map((x) => (
            <Fila key={x.id} icono="premio" dibujo={x.categoria} titulo={/^trae /i.test(x.titulo) ? x.titulo : `Trae ${x.titulo}`} {...(x.detalle ? { detalle: x.detalle } : {})} {...(x.nivel ? { nivel: x.nivel } : {})} />
          ))}
          {p.razones.map((x) => (
            <Fila key={x.titulo} icono={ICONO[x.icono]} titulo={x.titulo} {...(x.icono === 'gusto' ? { dibujo: elemento.rifa.categoria } : {})} {...(x.detalle ? { detalle: x.detalle } : {})} />
          ))}
          <p className="cw-regalo__aparte cw-porque__regla">{p.regla}</p>
        </>
      )}
    </Modal>
  );
}

type Marca = { clave: string; texto: string; pedido: PedidoNoInteresa };

/** Las opciones que de verdad cambian algo: solo las que atiende quien guarda los datos. */
export function opcionesNoInteresa(p: PorQueVideo): Marca[] {
  const una = (motivo: MotivoNoInteresa, texto: string): Marca[] => (p.motivos.includes(motivo) ? [{ clave: motivo, texto, pedido: { motivo } }] : []);
  if (p.premios?.length) {
    const porCategoria = new Map<string, string[]>();
    for (const x of p.premios) porCategoria.set(x.categoria, [...(porCategoria.get(x.categoria) ?? []), x.id]);
    return [
      ...(p.motivos.includes('categoria') ? [...porCategoria].map(([c, premios]) => ({ clave: `categoria:${c}`, texto: conArticulo(c), pedido: { motivo: 'categoria' as const, premios } })) : []),
      ...una('varios_premios', 'Las rifas con varios premios'),
      ...una('precio', 'El precio del boleto'),
    ];
  }
  return [
    ...una('categoria', p.categoria ? `No me ${/^(las|los) /.test(p.categoria) ? 'interesan' : 'interesa'} ${p.categoria}` : 'No me interesa este tipo de premio'),
    ...una('precio', 'Está muy caro para mí'),
    ...una('repetido', 'Ya lo vi muchas veces'),
    ...una('rifador', 'No quiero ver a este rifador'),
    ...una('video', 'Solo este video'),
  ];
}

/** Junta los pedidos de un combo: todas las categorías en uno. */
export function juntarPedidos(marcas: Marca[]): PedidoNoInteresa[] {
  const premios = marcas.flatMap((m) => m.pedido.premios ?? []);
  const otros = marcas.filter((m) => !m.pedido.premios).map((m) => m.pedido);
  return premios.length ? [{ motivo: 'categoria', premios }, ...otros] : otros;
}

/** Lo marcado después de tocar una opción. Con una sola razón por video, el precio y «varios premios» van solos; las categorías sí se juntan. */
export function marcarNoInteresa(elegidas: string[], o: Marca, si: boolean, unaSola: boolean): string[] {
  if (!si) return elegidas.filter((x) => x !== o.clave);
  if (!unaSola) return [...elegidas, o.clave];
  return o.pedido.premios ? [...elegidas.filter((x) => x.startsWith('categoria:')), o.clave] : [o.clave];
}

export function DialogoNoInteresa({ elemento, alCerrar, alListo }: { elemento: ElementoDescubrir; alCerrar: () => void; alListo: (r: RespuestaNoInteresa) => void }) {
  const repo = useRepositorio();
  const c = useConsulta((r) => r.porQueVideo(elemento.video.id), [elemento.video.id]);
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const p = c.estado === 'listo' ? c.datos : null;
  const opciones = p ? opcionesNoInteresa(p) : [];
  const varias = Boolean(p?.premios?.length);
  const quedan = p?.premios?.find((x) => x.nivel === 'Mucho' && !elegidas.includes(`categoria:${x.categoria}`));

  const listo = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      alListo(await repo.noMeInteresa(elemento.video.id, juntarPedidos(opciones.filter((o) => elegidas.includes(o.clave)))));
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos guardarlo. Intenta otra vez.'));
      setOcupado(false);
    }
  };

  const celular = useCelular();
  const sigue = quedan ? conArticulo(quedan.categoria) : '';
  const cambiarCon = (o: Marca, si: boolean) => setElegidas(!varias ? [o.clave] : marcarNoInteresa(elegidas, o, si, p?.unaSolaRazon === true));
  if (celular)
    return (
      <Hoja
        titulo="¿Qué no te gustó?"
        alCerrar={alCerrar}
        className="cc-hoja--junta"
        acciones={
          <Boton cargando={ocupado} deshabilitado={elegidas.length === 0} alTocar={() => void listo()}>
            Listo
          </Boton>
        }
      >
        {c.estado === 'error' ? (
          <NoCargo titulo="No pudimos cargar las opciones" alReintentar={c.recargar} />
        ) : !p ? (
          <Esperando etiqueta="Cargando las opciones" altos={[52, 52, 52, 52]} />
        ) : (
          <>
            <div className="cc-lisa" role={varias ? 'group' : 'radiogroup'} aria-label="¿Qué no te gustó?">
              {opciones.map((o) =>
                varias ? (
                  <Casilla key={o.clave} marcada={elegidas.includes(o.clave)} alCambiar={(si) => cambiarCon(o, si)}>
                    {o.texto}
                  </Casilla>
                ) : (
                  <FilaRadio key={o.clave} texto={o.texto} elegida={elegidas.includes(o.clave)} alTocar={() => cambiarCon(o, true)} />
                ),
              )}
            </div>
            {varias && <Aparte>{`Solo cambia lo que marques.${sigue ? ` ${sigue} te ${/^(Las|Los) /.test(sigue) ? 'siguen' : 'sigue'} saliendo.` : ''}`}</Aparte>}
            {fallo && <Fallo>{fallo}</Fallo>}
          </>
        )}
      </Hoja>
    );
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo="¿Qué no te gustó?"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" disabled={ocupado || elegidas.length === 0} onClick={() => void listo()}>
          Listo
        </button>
      }
    >
      {c.estado === 'error' ? (
        <EstadoErrorCarga titulo="No pudimos cargar las opciones" alReintentar={c.recargar} nivel={2} />
      ) : !p ? (
        <Cargando etiqueta="Cargando las opciones">
          <EsqueletoLista filas={3} />
        </Cargando>
      ) : (
        <>
          <div role={varias ? 'group' : 'radiogroup'} aria-label="¿Qué no te gustó?">
            {opciones.map((o) => {
              const cambiar = (si: boolean) => cambiarCon(o, si);
              return varias ? (
                <Casilla key={o.clave} marcada={elegidas.includes(o.clave)} alCambiar={cambiar}>
                  {o.texto}
                </Casilla>
              ) : (
                <label key={o.clave} className="cw-pop__fila">
                  <span className="cw-pop__texto">
                    <b>{o.texto}</b>
                  </span>
                  <input type="radio" name="no-interesa" className="cw-radio" checked={elegidas.includes(o.clave)} onChange={() => cambiar(true)} />
                </label>
              );
            })}
          </div>
          {varias && (
            <p className="cw-regalo__aparte cw-porque__regla">
              Solo cambia lo que marques.{quedan ? ` ${conArticulo(quedan.categoria)} te ${/^(Las|Los) /.test(conArticulo(quedan.categoria)) ? 'siguen' : 'sigue'} saliendo.` : ''}
            </p>
          )}
          {fallo && (
            <p className="cw-fallo26" role="alert">
              <Icono nombre="alerta" tamano={20} />
              {fallo}
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
