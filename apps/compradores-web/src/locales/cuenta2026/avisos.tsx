'use client';

/**
 * Bandeja de avisos: lo que Clover le contó a la persona. En escritorio y tableta sale de la campana; en celular y con
 * «Ver todos» es la página `/avisos`. Cada aviso lleva a su pantalla y al abrirlo queda leído.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { fecha, grupoDeAviso, hora, miles, type AvisoBandeja, type IconoAviso } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Cargando, Esqueleto } from '../estados';
import { MenuEmergente } from '../kit/menu';
import { pegarPesos } from './regalo-piezas';

export const DIBUJO: Record<IconoAviso, NombreIcono> = {
  boleto: 'boleto',
  regalo: 'regalo',
  corona: 'ganador',
  reloj: 'reloj',
  cadena: 'enlace',
  persona: 'perfil',
  campana: 'notificaciones',
  chat: 'mensajes',
  video: 'video',
  plata: 'tarjeta',
  escudo: 'verificado',
  alerta: 'alerta',
};
export const GRUPOS = [
  ['hoy', 'Hoy'],
  ['ayer', 'Ayer'],
  ['antes', 'Antes'],
] as const;

/** Cuántos hay sin leer. Se vuelve a pedir al cambiar de página. */
export function useAvisosSinLeer(): { cuantos: number; poner: (n: number) => void } {
  const { comprador } = useSesion();
  const ruta = usePathname();
  const activa = Boolean(comprador);
  const c = useConsulta((r) => r.avisosNoLeidos(), [activa, ruta], { activa });
  return { cuantos: activa && c.estado === 'listo' ? c.datos : 0, poner: (n) => c.poner(n) };
}

const cuandoFue = (a: AvisoBandeja, ahora: Date) => {
  const g = grupoDeAviso(a.fecha, ahora);
  return g === 'antes' ? fecha(a.fecha) : hora(a.fecha);
};

function FilaAviso({ aviso, alAbrir }: { aviso: AvisoBandeja; alAbrir: (a: AvisoBandeja) => void }) {
  const dentro = (
    <>
      <span className="cw-pop__icono">
        <Icono nombre={DIBUJO[aviso.icono]} tamano={20} />
      </span>
      <span className="cw-pop__texto">
        <b>{pegarPesos(aviso.titulo)}</b>
        <small>{pegarPesos(aviso.detalle)}</small>
      </span>
      <span className="cw-bandeja__cuando">
        <small>{cuandoFue(aviso, new Date())}</small>
        {!aviso.leido && (
          <i>
            <span className="cl-oculto">Sin leer</span>
          </i>
        )}
      </span>
    </>
  );
  const clase = `cw-pop__fila cw-bandeja__fila${aviso.leido ? '' : ' is-nuevo'}`;
  return aviso.enlace ? (
    <Link className={clase} href={aviso.enlace.ruta} onClick={() => alAbrir(aviso)}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className={clase} onClick={() => alAbrir(aviso)}>
      {dentro}
    </button>
  );
}

/** La lista con sus estados. `maximo`: cuántos en la campana; sin él, todos y de a páginas. */
export function ListaAvisos({ maximo, alCambiar, alSalir }: { maximo?: number; alCambiar?: (sinLeer: number) => void; alSalir?: () => void }) {
  const repo = useRepositorio();
  const [filtro, setFiltro] = useState<'todos' | 'sin_leer' | 'control'>('todos');
  const solo = filtro === 'sin_leer';
  const [mas, setMas] = useState<{ avisos: AvisoBandeja[]; siguiente?: number } | null>(null);
  const [leidos, setLeidos] = useState<ReadonlySet<string>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const c = useConsulta((r) => r.avisos({ soloNoLeidos: solo, pagina: 1 }), [solo]);

  if (c.estado === 'error')
    return (
      <div className="cw-bandeja__vacio" role="alert">
        <span className="cl-icono-caja">
          <Icono nombre="alerta" />
        </span>
        <b>No pudimos cargar tus avisos</b>
        <p>Revisa tu conexión e intenta otra vez.</p>
        <button type="button" className="cl-btn cl-btn--compacto" onClick={c.recargar}>
          Intentar de nuevo
        </button>
      </div>
    );
  if (c.estado !== 'listo')
    return (
      <Cargando etiqueta="Cargando tus avisos">
        <div className="cw-bandeja__espera">
          {[0, 1, 2, 3].map((n) => (
            <div key={n}>
              <Esqueleto ancho={36} alto={36} />
              <span>
                <Esqueleto ancho="70%" alto={14} />
                <Esqueleto ancho="45%" alto={12} />
              </span>
            </div>
          ))}
        </div>
      </Cargando>
    );

  const todos = [...c.datos.avisos, ...(mas?.avisos ?? [])].map((a) => (leidos.has(a.id) ? { ...a, leido: true } : a));
  const lista = maximo ? todos.slice(0, maximo) : todos.filter((a) => filtro !== 'control' || a.tipo.startsWith('control'));
  const siguiente = mas ? mas.siguiente : c.datos.siguiente;
  const sinLeer = todos.filter((a) => !a.leido);

  const abrir = (a: AvisoBandeja) => {
    alSalir?.();
    if (a.leido) return;
    setLeidos((s) => new Set(s).add(a.id));
    // Si no se pudo marcar, el aviso igual abre su pantalla y sigue contando como nuevo la próxima vez.
    repo.leerAviso(a.id).then((n) => alCambiar?.(n), () => undefined);
  };
  const marcarTodos = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      const n = await repo.leerTodosLosAvisos();
      setLeidos(new Set(todos.map((a) => a.id)));
      alCambiar?.(n);
    } catch {
      setFallo('No pudimos marcarlos. Intenta otra vez.');
    } finally {
      setOcupado(false);
    }
  };
  const verMas = async () => {
    if (!siguiente) return;
    setOcupado(true);
    setFallo(null);
    try {
      const p = await repo.avisos({ soloNoLeidos: solo, pagina: siguiente });
      setMas((m) => ({ avisos: [...(m?.avisos ?? []), ...p.avisos], ...(p.siguiente ? { siguiente: p.siguiente } : {}) }));
    } catch {
      setFallo('No pudimos traer los demás. Intenta otra vez.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="cw-bandeja">
      {!maximo && (
        <div className="cl-chips cw-bandeja__filtros" role="group" aria-label="Filtrar avisos">
          {(
            [
              ['todos', 'Todos'],
              ['sin_leer', 'Sin leer'],
              ['control', 'Tu control'],
            ] as const
          ).map(([v, texto]) => (
            <button
              key={v}
              type="button"
              className="cl-chip"
              aria-pressed={filtro === v}
              onClick={() => {
                // «Tu control» se busca en lo mismo que ya se trajo; «Sin leer» se vuelve a pedir.
                if ((v === 'sin_leer') !== solo) setMas(null);
                setFiltro(v);
              }}
            >
              {texto}
            </button>
          ))}
        </div>
      )}
      {lista.length === 0 ? (
        <div className="cw-bandeja__vacio">
          <span className="cl-icono-caja">
            <Icono nombre="check" />
          </span>
          <b>Estás al día</b>
          <p>{filtro === 'control' ? 'Aquí te avisamos cuando te acerques a tu límite o cambie algo que pediste.' : solo ? 'Ya leíste todos tus avisos.' : 'Aquí te contamos de tus boletos, tus regalos y tus mensajes.'}</p>
        </div>
      ) : (
        GRUPOS.map(([id, texto]) => {
          const suyos = lista.filter((a) => grupoDeAviso(a.fecha, new Date()) === id);
          if (!suyos.length) return null;
          return (
            <section key={id} className="cw-bandeja__grupo" aria-label={texto}>
              <h3>{texto}</h3>
              <div>
                {suyos.map((a) => (
                  <FilaAviso key={a.id} aviso={a} alAbrir={abrir} />
                ))}
              </div>
            </section>
          );
        })
      )}
      {filtro === 'control' && <p className="cw-apoyo cw-bandeja__nota">Estos avisos llegan siempre a la app y al correo. No llevan rifas ni promociones.</p>}
      {fallo && (
        <p className="cw-bandeja__fallo" role="alert">
          {fallo}
        </p>
      )}
      <div className="cw-bandeja__pie">
        {maximo ? (
          <Link className="cl-enlace" href="/avisos" onClick={alSalir}>
            Ver todos
          </Link>
        ) : (
          siguiente && (
            <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={() => void verMas()}>
              Ver más avisos
            </button>
          )
        )}
        {sinLeer.length > 0 && (
          <button type="button" className="cl-enlace" disabled={ocupado} onClick={() => void marcarTodos()}>
            Marcar todos como leídos
          </button>
        )}
      </div>
    </div>
  );
}

const nombreCampana = (n: number, t: (x: string) => string) => (n ? `${t('Avisos')}, ${miles(n)} ${t('sin leer')}` : t('Avisos'));

function Punto({ n }: { n: number }) {
  return n > 0 ? (
    <span className="cw-campana__punto" aria-hidden="true">
      {n > 9 ? '9+' : n}
    </span>
  ) : null;
}

/** La campana de la barra de arriba, con la bandeja en un menú. */
export function CampanaAvisos() {
  const { cuantos, poner } = useAvisosSinLeer();
  const { t } = useIdioma();
  const router = useRouter();
  // Al elegir un aviso el menú se cierra: se vuelve a montar.
  const [vuelta, setVuelta] = useState(0);
  return (
    <MenuEmergente
      key={vuelta}
      etiqueta={t('Avisos')}
      ancho={420}
      className="cw-campana"
      boton={(p) => (
        <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label={nombreCampana(cuantos, t)} {...p}>
          <Icono nombre="notificaciones" tamano={20} />
          <Punto n={cuantos} />
        </button>
      )}
    >
      <div className="cw-campana__cabeza">
        <h2>Avisos</h2>
        <button
          type="button"
          className="cl-btn-icono"
          aria-label="Elegir qué avisos recibo"
          onClick={() => {
            setVuelta((n) => n + 1);
            router.push('/perfil/cuenta#notificaciones');
          }}
        >
          <Icono nombre="ajustes" tamano={20} />
        </button>
      </div>
      <ListaAvisos maximo={6} alCambiar={poner} alSalir={() => setVuelta((n) => n + 1)} />
    </MenuEmergente>
  );
}

/** La misma campana en celular: abre la página. */
export function EnlaceAvisos() {
  const { cuantos } = useAvisosSinLeer();
  const { t } = useIdioma();
  return (
    <Link className="cl-btn-icono cw-campana" href="/avisos" aria-label={nombreCampana(cuantos, t)}>
      <Icono nombre="notificaciones" />
      <Punto n={cuantos} />
    </Link>
  );
}
