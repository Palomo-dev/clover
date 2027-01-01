'use client';

/**
 * «Lo que te gusta» (tableros Gustos, GustoAjustar, GustoGuardado, GustosQue, GustosPausar, GustosPausado, GustosBorrar
 * y GustosVacio). La persona ve qué aprendimos y por qué, y lo cambia, lo apaga o lo borra.
 */
import { Fragment, useState } from 'react';
import { parteNivelGusto, textoNivelGusto, unirNombres, type AjusteGusto, type Categoria, type DetalleGusto, type Gusto, type Gustos } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Chip, Icono } from '@clover/ui-web';
import Link from 'next/link';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Confirmar, Modal, avisar } from '../f3/comunes';
import { GustosCelular } from '../cuenta-celular/gustos';
import { segunPantalla } from '../cuenta-celular/piezas';
import { DibujoGusto, RejillaIntereses, elegidos } from '../f3/intereses';
import { useExigirSesion } from '../f3/sesion';
import { Cargando, Encabezado, Esqueleto, EsqueletoLista, EstadoCentrado, EstadoErrorCarga } from '../kit';
import { MarcoAjustes } from './marco-ajustes';
import { FilaRegalo, Lista, NotaRegalo, mensajeError } from './regalo-piezas';

type Capa = 'elegir' | 'que' | 'pausar' | 'borrar' | null;

/** Ancho de la barra por nivel, de 0 a 4. */
const BARRA = [0, 18, 38, 64, 92];

function DialogoAjustar({ gusto, alCerrar, alGuardar }: { gusto: Gusto; alCerrar: () => void; alGuardar: (a: AjusteGusto) => Promise<boolean> }) {
  const [valor, setValor] = useState<AjusteGusto>(gusto.ajuste);
  const [ocupado, setOcupado] = useState(false);
  const opciones: [AjusteGusto, string][] = [
    ['mas', 'Mostrarme más'],
    ['normal', 'Así está bien'],
    ['menos', 'Mostrarme menos'],
    ['nunca', `No mostrarme ${gusto.nombre.toLowerCase()}`],
  ];
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo={gusto.nombre}
      pie={
        <button
          type="button"
          className="cl-btn cl-btn--bloque"
          disabled={ocupado}
          onClick={async () => {
            setOcupado(true);
            if (!(await alGuardar(valor))) setOcupado(false);
          }}
        >
          Guardar
        </button>
      }
    >
      <div className="cw-gusto__porque">
        <DibujoGusto nombre={gusto.nombre} />
        <p>{gusto.elegida && /^Lo elegiste/.test(gusto.motivo) ? `${gusto.motivo}.` : `Lo aprendimos por esto: ${gusto.motivo.charAt(0).toLowerCase()}${gusto.motivo.slice(1)}.`}</p>
      </div>
      <div role="radiogroup" aria-label={`Qué hacer con ${gusto.nombre}`}>
        {opciones.map(([id, texto]) => (
          <label key={id} className="cw-pop__fila">
            <span className="cw-pop__texto">
              <b>{texto}</b>
            </span>
            <input type="radio" name="ajuste" className="cw-radio" checked={valor === id} onChange={() => setValor(id)} />
          </label>
        ))}
      </div>
    </Modal>
  );
}

const ICONOS_USAMOS: NombreIcono[] = ['reproducir', 'guardar', 'mensajes', 'boleto'];
const ICONOS_NUNCA: NombreIcono[] = ['mensajes', 'tarjeta', 'candado'];

function DialogoQue({ gustos, abierto, alCerrar }: { gustos: Gustos; abierto: boolean; alCerrar: () => void }) {
  const filas = (textos: string[], iconos: NombreIcono[], si: boolean) =>
    textos.map((t, i) => (
      <FilaRegalo key={t} icono={iconos[i] ?? 'info'} titulo={t} derecha={<Icono nombre={si ? 'check' : 'cerrar'} tamano={20} {...(si ? { className: 'cw-garantias__ok' } : {})} />} />
    ));
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Qué usamos y qué no"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
          Entendido
        </button>
      }
    >
      <Lista>{filas(gustos.usamos, ICONOS_USAMOS, true)}</Lista>
      <h3 className="cw-gustos__nunca">Nunca</h3>
      <Lista>{filas(gustos.noUsamos, ICONOS_NUNCA, false)}</Lista>
      <p className="cw-regalo__aparte">Lo de hace 90 días casi no cuenta. No le vendemos esto a nadie.</p>
    </Modal>
  );
}

/** Elegir a mano, con la misma rejilla del primer ingreso. */
function DialogoElegir({ alCerrar, alListo }: { alCerrar: () => void; alListo: () => void }) {
  const repo = useRepositorio();
  const { comprador, refrescar } = useSesion();
  const [valor, setValor] = useState<Categoria[]>(comprador?.intereses ?? []);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(false);
  const guardar = async () => {
    setOcupado(true);
    setFallo(false);
    try {
      await repo.guardarIntereses(valor);
      await refrescar();
      alListo();
    } catch {
      setFallo(true);
      setOcupado(false);
    }
  };
  return (
    <Modal
      abierto
      alCerrar={alCerrar}
      titulo="¿Qué te gusta?"
      ancho={680}
      pie={
        <div className="cw-gustos__guardar">
          <span aria-live="polite">{valor.length ? elegidos(valor.length) : 'Elige al menos uno'}</span>
          <button type="button" className="cl-btn" disabled={ocupado || valor.length === 0} onClick={() => void guardar()}>
            Guardar
          </button>
        </div>
      }
    >
      <RejillaIntereses valor={valor} deshabilitada={ocupado} alCambiar={setValor} />
      {fallo && (
        <p className="cw-fallo26" role="alert">
          <Icono nombre="alerta" tamano={20} />
          No pudimos guardar tus gustos. Revisa tu conexión e intenta otra vez.
        </p>
      )}
    </Modal>
  );
}

/** Lo aprendido que se quita de a uno: «Yamaha ×». */
function Detalles({ detalles, alQuitar, etiqueta, ocupado, className }: { detalles: DetalleGusto[]; alQuitar: (d: DetalleGusto) => void; etiqueta?: string; ocupado: boolean; className?: string }) {
  return (
    <ul className={`cw-gustos__detalles${className ? ` ${className}` : ''}`} {...(etiqueta ? { 'aria-label': etiqueta } : {})}>
      {detalles.map((d) => (
        <li key={`${d.tipo}:${d.codigo}`}>
          <Chip iconoFinal="cerrar" aria-label={`Quitar ${d.nombre}`} deshabilitado={ocupado} alPresionar={() => alQuitar(d)}>
            {d.nombre}
          </Chip>
        </li>
      ))}
    </ul>
  );
}

const MOSTRAR = [
  { clave: 'cierranPronto', icono: 'reloj', titulo: 'Rifas que cierran pronto', apoyo: 'Solo de lo que te gusta' },
  { clave: 'nuevas', icono: 'notificaciones', titulo: 'Rifas nuevas', apoyo: 'Para que también se conozcan' },
  { clave: 'distinto', icono: 'azar', titulo: 'Algo distinto', apoyo: '1 de cada 10, por si te sorprende' },
] as const;

function Contenido({ gustos, poner, recargar }: { gustos: Gustos; poner: (g: Gustos) => void; recargar: () => void }) {
  const repo = useRepositorio();
  const [capa, setCapa] = useState<Capa>(null);
  const [ajustando, setAjustando] = useState<Gusto | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cerrar = () => setCapa(null);
  const elegidas = gustos.categorias.filter((g) => g.elegida).map((g) => g.nombre);

  /** Cambia algo y pinta lo que contesta el servidor. */
  const cambiar = async (accion: () => Promise<Gustos>, listo?: string): Promise<boolean> => {
    setOcupado(true);
    try {
      poner(await accion());
      if (listo) avisar(listo);
      return true;
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos guardar el cambio. Intenta otra vez.'), 'error');
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const quitar = (d: DetalleGusto) => void cambiar(() => repo.quitarDetalleGusto(d.tipo, d.codigo), `Listo. Quitamos ${d.nombre}.`);

  const capas = (
    <>
      {ajustando && (
        <DialogoAjustar
          gusto={ajustando}
          alCerrar={() => setAjustando(null)}
          alGuardar={async (ajuste) => {
            const ok = await cambiar(() => repo.ajustarGusto(ajustando.codigo, { ajuste }), 'Listo. Lo notas desde el próximo video.');
            if (ok) setAjustando(null);
            return ok;
          }}
        />
      )}
      {capa === 'elegir' && (
        <DialogoElegir
          alCerrar={cerrar}
          alListo={() => {
            cerrar();
            avisar('Listo. Lo notas desde el próximo video.');
            recargar();
          }}
        />
      )}
      <DialogoQue gustos={gustos} abierto={capa === 'que'} alCerrar={cerrar} />
      <Confirmar
        abierto={capa === 'pausar'}
        alCerrar={cerrar}
        titulo="¿Dejar de aprender?"
        texto={`${elegidas.length ? `Te mostramos solo lo que elegiste: ${unirNombres(elegidas)}.` : 'Te mostramos las rifas por tu ciudad y por fecha de sorteo.'} Lo aprendido se guarda por si vuelves.`}
        cancelar="Seguir igual"
        confirmar={{ texto: 'Dejar de aprender', alElegir: () => void cambiar(() => repo.guardarGustos({ aprender: false })).then((ok) => ok && cerrar()) }}
        ocupado={ocupado}
      />
      <Confirmar
        abierto={capa === 'borrar'}
        alCerrar={cerrar}
        titulo="¿Borrar lo aprendido?"
        texto="Empezamos de cero con lo que elegiste. Tus boletos, guardados y mensajes no cambian. No se puede deshacer."
        confirmar={{ texto: 'Borrar', alElegir: () => void cambiar(() => repo.borrarGustos(), 'Borramos lo aprendido.').then((ok) => ok && cerrar()) }}
        ocupado={ocupado}
        peligro
      />
    </>
  );

  const elegir = (texto: string, icono?: NombreIcono) => (
    <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setCapa('elegir')}>
      {icono && <Icono nombre={icono} tamano={20} />}
      {texto}
    </button>
  );

  if (gustos.aprender && gustos.categorias.length === 0)
    return (
      <>
        <EstadoCentrado
          icono="guardar"
          titulo="Empezamos de cero"
          texto="Ve algunos videos y guarda lo que te guste. En unos minutos te mostramos cosas más tuyas."
          acciones={
            <>
              <Link className="cl-btn" href="/descubrir">
                Ir a Descubrir
              </Link>
              {elegir('Elegir mis gustos')}
            </>
          }
        />
        {capas}
      </>
    );

  return (
    <>
      <Encabezado
        titulo="Lo que te gusta"
        apoyo={gustos.aprender ? 'Según lo que haces en Clover. Elige una para cambiarla.' : 'Solo lo que tú elegiste.'}
        acciones={gustos.aprender ? elegir('Agregar otra', 'mas') : elegir('Editar')}
      />
      <div className="cw-gustos">
        <div className="cw-pila26">
          {gustos.aprender ? (
            <Lista etiqueta="Tus gustos">
              {gustos.categorias.map((g) => (
                <Fragment key={g.codigo}>
                  <button type="button" className="cw-fila26 cw-gusto" onClick={() => setAjustando(g)}>
                    <DibujoGusto nombre={g.nombre} />
                    <span className="cw-fila26__texto">
                      <span className="cw-gusto__arriba">
                        <b>{g.nombre}</b>
                        <em>{textoNivelGusto(g.nivel)}</em>
                      </span>
                      <span className="cw-gusto__barra" aria-hidden="true">
                        <span style={{ width: `${BARRA[parteNivelGusto(g.nivel)] ?? 0}%` }} />
                      </span>
                      <small>{g.motivo}</small>
                    </span>
                    <Icono nombre="adelante" tamano={20} />
                  </button>
                  {(g.detalles?.length ?? 0) > 0 && <Detalles detalles={g.detalles ?? []} alQuitar={quitar} ocupado={ocupado} etiqueta={`Lo que más ves de ${g.nombre}`} className="cw-gusto__detalles" />}
                </Fragment>
              ))}
            </Lista>
          ) : (
            <>
              <section className="cw-tarjeta" aria-labelledby="gustos-elegiste">
                <h2 id="gustos-elegiste" className="cw-titulo26">
                  Elegiste
                </h2>
                {elegidas.length ? (
                  <ul className="cw-p-pildoras cw-gustos__elegidas">
                    {elegidas.map((n) => (
                      <li key={n}>
                        <DibujoGusto nombre={n} tamano={24} />
                        {n}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="cw-regalo__aparte">Todavía no eliges ninguna.</p>
                )}
              </section>
              <NotaRegalo icono="info">Las rifas salen por lo que elegiste, por tu ciudad y por fecha de sorteo.</NotaRegalo>
            </>
          )}
        </div>
        <div className="cw-pila26">
          <div className="cw-tarjeta cw-gustos__aprender">
            <span>
              <b>Aprender de lo que hago</b>
              <small>{gustos.aprender ? 'Si lo apagas, usamos solo lo que tú elijas' : 'Está apagado'}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              className="cl-interruptor"
              aria-label="Aprender de lo que hago"
              checked={gustos.aprender}
              disabled={ocupado}
              onChange={() => (gustos.aprender ? setCapa('pausar') : void cambiar(() => repo.guardarGustos({ aprender: true })))}
            />
          </div>
          <Lista>
            <FilaRegalo icono="rifas" titulo="Ver las rifas para mí" href="/rifas/para-ti" />
            <FilaRegalo icono="ojo" titulo="Qué usamos y qué no" alElegir={() => setCapa('que')} />
            {gustos.hayAprendido && <FilaRegalo icono="eliminar" titulo="Borrar lo aprendido" alElegir={() => setCapa('borrar')} />}
          </Lista>
        </div>
      </div>
      {gustos.aprender && (gustos.temas?.length ?? 0) > 0 && (
        <section aria-labelledby="gustos-temas">
          <h2 id="gustos-temas" className="cw-gustos__mas cw-gustos__mas--junto">
            Para qué te gustan
          </h2>
          <p className="cw-gustos__apoyo">Por lo que se dice en los videos que ves. Toca la X para quitar uno.</p>
          <Detalles detalles={gustos.temas ?? []} alQuitar={quitar} ocupado={ocupado} />
        </section>
      )}
      {gustos.aprender && (gustos.contenidos?.length ?? 0) > 0 && (
        <section aria-labelledby="gustos-contenidos">
          <h2 id="gustos-contenidos" className="cw-gustos__mas">
            Videos que más ves
          </h2>
          <Detalles detalles={gustos.contenidos ?? []} alQuitar={quitar} ocupado={ocupado} />
        </section>
      )}
      {(gustos.mostramosMenos?.length ?? 0) > 0 && (
        <section aria-labelledby="gustos-menos">
          <h2 id="gustos-menos" className="cw-gustos__mas">
            Te mostramos menos
          </h2>
          <Lista>
            {gustos.mostramosMenos?.map((x) => (
              <FilaRegalo key={x} icono="ojo-tachado" titulo={x} />
            ))}
          </Lista>
          <p className="cw-regalo__aparte cw-gustos__nota">Siguen saliendo, más abajo. Se quita al borrar lo aprendido.</p>
        </section>
      )}
      {gustos.aprender && (
        <section aria-labelledby="gustos-mas">
          <h2 id="gustos-mas" className="cw-gustos__mas">
            Qué más te mostramos
          </h2>
          <div className="cw-tres26 cw-gustos__mostrar">
            {MOSTRAR.map((m) => (
              <div className="cw-tarjeta" key={m.clave}>
                <span className="cw-gustos__cima">
                  <span className="cl-icono-caja">
                    <Icono nombre={m.icono} tamano={20} />
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    className="cl-interruptor"
                    aria-label={m.titulo}
                    checked={gustos.mostrar[m.clave]}
                    disabled={ocupado}
                    onChange={(e) => {
                      const activo = e.target.checked;
                      void cambiar(() => repo.guardarGustos({ [m.clave]: activo }));
                    }}
                  />
                </span>
                <span>
                  <h3>{m.titulo}</h3>
                  <p>{m.apoyo}</p>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
      {capas}
    </>
  );
}

function GustosEscritorio() {
  const demo = useDemo();
  const { comprador } = useExigirSesion();
  const c = useConsulta((r) => r.gustos(), [comprador?.id], { activa: Boolean(comprador) });
  const datos = c.estado === 'listo' && demo === 'vacio' ? { ...c.datos, categorias: [], hayAprendido: false } : c.estado === 'listo' ? c.datos : null;
  return (
    <MarcoAjustes activa="intereses" titulo="Lo que te gusta">
      {c.estado === 'error' ? (
        <EstadoErrorCarga titulo="No pudimos cargar tus gustos" alReintentar={c.recargar} />
      ) : datos ? (
        <Contenido gustos={datos} poner={c.poner} recargar={c.recargar} />
      ) : (
        <Cargando etiqueta="Cargando tus gustos">
          <Encabezado titulo="Lo que te gusta" apoyo="Según lo que haces en Clover." />
          <div className="cw-gustos">
            <EsqueletoLista filas={4} />
            <Esqueleto alto={220} className="cw-esq-bloque" />
          </div>
        </Cargando>
      )}
    </MarcoAjustes>
  );
}

/** En celular es la pantalla de la app. */
export const LoQueTeGusta = segunPantalla(GustosCelular, GustosEscritorio);

export { DibujoGusto };
