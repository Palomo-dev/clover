'use client';

/** La bandeja de avisos en celular, como la app: filtros, días y una tarjeta por día. Tocar uno lo marca leído y lleva a su pantalla. */
import Link from 'next/link';
import { useState } from 'react';
import { fecha, grupoDeAviso, hora, type AvisoBandeja } from '@clover/datos-compradores';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { DIBUJO, GRUPOS, useAvisosSinLeer } from '../cuenta2026/avisos';
import { avisar } from '../f3/comunes';
import { Aparte, Boton, BotonCabecera, Botones, Caja, Centrado, Esperando, Grupo, MarcoApp, NoCargo, Seccion, TituloGrande, useTx } from './piezas';

type Filtro = 'todos' | 'sin_leer' | 'control';
const FILTROS: [Filtro, string][] = [
  ['todos', 'Todos'],
  ['sin_leer', 'Sin leer'],
  ['control', 'Tu control'],
];
const VACIO: Record<Filtro, string> = {
  todos: 'Aquí te contamos de tus boletos, tus regalos y tus mensajes.',
  sin_leer: 'Ya leíste todos tus avisos.',
  control: 'Aquí te avisamos cuando te acerques a tu límite o cambie algo que pediste.',
};

function FilaAviso({ aviso, cuando, alAbrir }: { aviso: AvisoBandeja; cuando: string; alAbrir: () => void }) {
  const t = useTx();
  const dentro = (
    <>
      <Caja icono={DIBUJO[aviso.icono] ?? 'notificaciones'} gris={aviso.leido} />
      <span className="cc-fila__texto">
        <span className="cc-avisado">
          <b>{t(aviso.titulo)}</b>
          {!aviso.leido && (
            <i>
              <span className="cl-oculto">Sin leer</span>
            </i>
          )}
        </span>
        {aviso.detalle && <small>{t(aviso.detalle)}</small>}
        <small className="cc-avisado__cuando">{cuando}</small>
      </span>
    </>
  );
  return aviso.enlace ? (
    <Link className="cc-fila cc-fila--aviso" href={aviso.enlace.ruta} onClick={alAbrir}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className="cc-fila cc-fila--aviso" onClick={alAbrir}>
      {dentro}
    </button>
  );
}

export function AvisosCelular({ conCuenta }: { conCuenta: boolean }) {
  const repo = useRepositorio();
  const demo = useDemo();
  const { cuantos, poner: ponerSinLeer } = useAvisosSinLeer();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [ocupado, setOcupado] = useState<'mas' | 'todos' | null>(null);
  const solo = filtro === 'sin_leer';
  const c = useConsulta((r) => r.avisos({ soloNoLeidos: solo, pagina: 1 }), [solo, conCuenta], { activa: conCuenta });
  const datos = c.estado === 'listo' ? (demo === 'vacio' ? { ...c.datos, avisos: [] } : c.datos) : null;
  const lista = (datos?.avisos ?? []).filter((a) => filtro !== 'control' || a.tipo.startsWith('control'));
  const ahora = new Date();

  const abrir = (a: AvisoBandeja) => {
    if (a.leido || !datos) return;
    c.poner({ ...datos, avisos: datos.avisos.map((x) => (x.id === a.id ? { ...x, leido: true } : x)) });
    // Si no se pudo marcar, se abre igual: volverá a salir sin leer.
    repo.leerAviso(a.id).then(ponerSinLeer, () => undefined);
  };
  const marcarTodos = async () => {
    if (!datos) return;
    setOcupado('todos');
    try {
      ponerSinLeer(await repo.leerTodosLosAvisos());
      c.poner({ ...datos, avisos: solo ? [] : datos.avisos.map((x) => ({ ...x, leido: true })) });
    } catch {
      avisar('No pudimos marcarlos. Intenta otra vez.', 'error');
    } finally {
      setOcupado(null);
    }
  };
  const verMas = async () => {
    if (!datos?.siguiente) return;
    setOcupado('mas');
    try {
      const otra = await repo.avisos({ soloNoLeidos: solo, pagina: datos.siguiente });
      c.poner({ ...otra, avisos: [...datos.avisos, ...otra.avisos.filter((x) => !datos.avisos.some((y) => y.id === x.id))] });
    } catch {
      avisar('No pudimos traer los demás. Intenta otra vez.', 'error');
    } finally {
      setOcupado(null);
    }
  };

  return (
    <MarcoApp atras="/rifas" acciones={<BotonCabecera icono="ajustes" etiqueta="Elegir qué avisos recibo" href="/perfil/cuenta#notificaciones" />}>
      <div className="cc-filtros">
        <TituloGrande>Avisos</TituloGrande>
        <div role="group" aria-label="Filtrar avisos">
          {FILTROS.map(([v, texto]) => (
            <button key={v} type="button" className="cl-chip" aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
              {texto}
            </button>
          ))}
        </div>
      </div>
      {c.estado === 'error' ? (
        <NoCargo titulo="No pudimos cargar tus avisos" alReintentar={c.recargar} />
      ) : !datos ? (
        <Esperando etiqueta="Cargando tus avisos" altos={[96, 96, 96, 96]} />
      ) : lista.length === 0 && !(filtro === 'control' && datos.siguiente) ? (
        <Centrado nivel={2} icono="notificaciones" titulo="Estás al día" texto={VACIO[filtro]} />
      ) : (
        <>
          {GRUPOS.map(([id, titulo]) => {
            const suyos = lista.filter((a) => grupoDeAviso(a.fecha, ahora) === id);
            return suyos.length ? (
              <Seccion key={id} titulo={titulo}>
                <Grupo>
                  {suyos.map((a) => (
                    <FilaAviso key={a.id} aviso={a} cuando={id === 'antes' ? fecha(a.fecha) : hora(a.fecha)} alAbrir={() => abrir(a)} />
                  ))}
                </Grupo>
              </Seccion>
            ) : null;
          })}
          {filtro === 'control' && <Aparte>Estos avisos llegan siempre a la app y al correo. No llevan rifas ni promociones.</Aparte>}
          {(datos.siguiente || cuantos > 0) && (
            <Botones>
              {datos.siguiente && (
                <Boton variante="secundario" cargando={ocupado === 'mas'} alTocar={() => void verMas()}>
                  Ver más avisos
                </Boton>
              )}
              {cuantos > 0 && (
                <Boton variante="secundario" cargando={ocupado === 'todos'} alTocar={() => void marcarTodos()}>
                  Marcar todos como leídos
                </Boton>
              )}
            </Botones>
          )}
        </>
      )}
    </MarcoApp>
  );
}
