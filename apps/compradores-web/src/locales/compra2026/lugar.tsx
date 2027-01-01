'use client';

/**
 * Tu ciudad: el botón de la barra y sus diálogos (tableros Lugar, LugarBuscar, LugarQue, LugarSistema y LugarViaje).
 * El navegador solo pregunta por la ubicación cuando la persona toca «Usar mi ubicación».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { Municipio } from '@clover/datos-compradores';
import { Buscador, Icono, useIdioma } from '@clover/ui-web';
import { AvisoFlotante, Dialogo } from '@/locales/kit';
import { Boton, Confirma, Enlace, FilaRadio, Hoja } from '@/locales/cuenta-celular/piezas';
import { useMedia } from '@/locales/f1/comun';
import { pedirUbicacion, permisoUbicacion } from '@/locales/registro/ubicacion';
import { useRepositorio } from '@/datos/proveedor';
import { ciudadDe, useLugar, type Ciudad } from './ciudad';
import { IconoLugar } from './iconos';

const SUGERIDAS: Ciudad[] = [
  { municipio: '76001', nombre: 'Cali', departamento: 'Valle del Cauca', origen: 'elegida' },
  { municipio: '11001', nombre: 'Bogotá', departamento: 'Bogotá, D.C.', origen: 'elegida' },
  { municipio: '05001', nombre: 'Medellín', departamento: 'Antioquia', origen: 'elegida' },
];

export const RIFAS_CERCA = '/rifas?orden=cerca';

function OpcionCiudad({ ciudad, apoyo, elegida, alElegir }: { ciudad: Ciudad; apoyo: string; elegida: boolean; alElegir: () => void }) {
  const { t } = useIdioma();
  return (
    <label className="cw-pop__fila cw-lugar__opcion">
      <span className="cw-pop__texto">
        <b>{t(ciudad.nombre)}</b>
        <small>{t(apoyo)}</small>
      </span>
      {/* Al tocar la que ya está puesta también se cierra: por eso el clic y no solo el cambio. */}
      <input type="radio" name="ciudad" className="cw-radio" checked={elegida} onChange={alElegir} onClick={elegida ? alElegir : undefined} />
    </label>
  );
}

const apoyoDe = (c: Ciudad, registro: Ciudad | null) =>
  c.origen === 'dispositivo' ? `${c.departamento} · donde estás ahora` : c.origen === 'conexion' ? `${c.departamento} · cerca de ti` : c.municipio === registro?.municipio ? `${c.departamento} · la de tu registro` : c.departamento;

interface PropsDialogoLugar {
  abierto: boolean;
  alCerrar: () => void;
  /** Después de escoger, en vez de ir a Rifas. Solo en celular. */
  alElegir?: () => void;
  /** Abre directo en el buscador, sin las ciudades sugeridas. Solo en celular. */
  buscar?: boolean;
}

/** «¿Dónde ves rifas?», que al escribir pasa a «Busca tu municipio». En celular, la hoja de la app. */
export function DialogoLugar(props: PropsDialogoLugar) {
  return useMedia('(max-width: 767px)') ? props.abierto && <HojaLugar {...props} /> : <DialogoLugarAncho {...props} />;
}

/** Los municipios que se llaman como lo escrito. */
function useMunicipios() {
  const repo = useRepositorio();
  const [texto, setTexto] = useState('');
  const [hallados, setHallados] = useState<{ q: string; lista: Municipio[]; fallo?: boolean } | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const q = texto.trim();
  const buscando = q.length >= 2;

  useEffect(() => {
    if (!buscando) return;
    let vigente = true;
    const t = window.setTimeout(() => {
      repo.buscarMunicipios(q).then(
        (lista) => vigente && setHallados({ q, lista: lista.slice(0, 6) }),
        () => vigente && setHallados({ q, lista: [], fallo: true }),
      );
    }, 200);
    return () => {
      vigente = false;
      window.clearTimeout(t);
    };
  }, [q, buscando, repo, vuelta]);
  return { texto, setTexto, q, buscando, hallados, reintentar: () => setVuelta((v) => v + 1) };
}

/** Las que se ofrecen sin escribir: la que está puesta, la del registro, las últimas y las más grandes. */
function opcionesDe(...primeras: (Ciudad | null)[]): Ciudad[] {
  const lista: Ciudad[] = [];
  for (const c of [...primeras, ...SUGERIDAS]) if (c && !lista.some((x) => x.municipio === c.municipio)) lista.push(c);
  return lista.slice(0, 3);
}

const llano = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

function HojaLugar({ alCerrar, alElegir, buscar = false }: PropsDialogoLugar) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const router = useRouter();
  const { ciudad, registro, recientes, elegir } = useLugar();
  const { texto, setTexto, q, buscando, hallados, reintentar } = useMunicipios();
  const [que, setQue] = useState(false);
  const [ubicando, setUbicando] = useState(false);
  const [falla, setFalla] = useState<string | null>(null);

  const escoger = (c: Ciudad) => {
    elegir(c);
    alCerrar();
    if (alElegir) alElegir();
    else if (c.municipio !== ciudad?.municipio) router.push(RIFAS_CERCA);
  };
  const usarUbicacion = async () => {
    setFalla(null);
    setUbicando(true);
    const { ubicacion, negado } = await pedirUbicacion();
    const m = ubicacion ? await repo.municipioPorUbicacion(ubicacion).catch(() => null) : null;
    setUbicando(false);
    if (m) escoger(ciudadDe(m, 'dispositivo'));
    else setFalla(negado ? 'No tenemos permiso para ver tu ubicación. Escribe tu municipio.' : 'No encontramos tu municipio con tu ubicación. Escríbelo.');
  };

  // Primero el que se llama igual, luego los que empiezan igual: «Cali» antes que «San Calixto».
  const orden = (c: Ciudad) => (llano(c.nombre) === llano(q) ? 0 : llano(c.nombre).startsWith(llano(q)) ? 1 : 2);
  const resultados = buscando && hallados ? hallados.lista.map((m) => ciudadDe(m)).sort((x, y) => orden(x) - orden(y)) : null;
  const iguales = resultados ? resultados.length - new Set(resultados.map((c) => c.nombre)).size : 0;
  const nota = !resultados
    ? 'Buscando…'
    : hallados?.fallo
      ? 'No pudimos buscar. Revisa tu conexión.'
      : resultados.length === 0
        ? 'No encontramos ese municipio. Revisa cómo lo escribiste.'
        : iguales > 0
          ? `Hay ${iguales === 1 ? 'dos' : 'varios'} con el mismo nombre. Mira el departamento.`
          : '';
  const filas = (etiqueta: string, cuales: Ciudad[], apoyo: (c: Ciudad) => string) =>
    cuales.length > 0 && (
      <div role="radiogroup" aria-label={t(etiqueta)}>
        {cuales.map((c) => (
          <FilaRadio key={c.municipio} texto={c.nombre} detalle={apoyo(c)} elegida={c.municipio === ciudad?.municipio} alTocar={() => escoger(c)} />
        ))}
      </div>
    );

  if (que) return <DialogoQueLugar abierto alCerrar={() => setQue(false)} />;
  return (
    <Hoja
      titulo={buscando || buscar ? 'Busca tu municipio' : '¿Dónde ves rifas?'}
      alCerrar={alCerrar}
      className="ce-lugar"
      {...(buscando
        ? {}
        : {
            acciones: (
              <Boton variante="secundario" alTocar={() => setQue(true)}>
                Qué significa cada lugar
              </Boton>
            ),
          })}
    >
      <Buscador etiqueta={t('Busca tu municipio')} valor={texto} alCambiar={setTexto} />
      {buscando ? (
        <>
          {filas('Municipios', resultados ?? [], (c) => c.departamento)}
          {nota && (
            <p className="cc-pie cc-suave" aria-live="polite">
              {t(nota)}
            </p>
          )}
          {hallados?.fallo && (
            <Boton variante="secundario" alTocar={reintentar}>
              Intentar de nuevo
            </Boton>
          )}
        </>
      ) : (
        <>
          {!buscar && filas('Ciudad', opcionesDe(ciudad, registro, ...recientes), (c) => apoyoDe(c, registro))}
          <p className="cc-pie cc-suave" aria-live="polite">
            {t(falla ?? 'Puedes mirar las rifas de cualquier ciudad. Para comprar una local tienes que estar ahí.')}
          </p>
          {!buscar && (
            <Enlace alTocar={() => void usarUbicacion()} deshabilitado={ubicando}>
              {ubicando ? 'Buscando tu ciudad…' : 'Usar mi ubicación'}
            </Enlace>
          )}
        </>
      )}
    </Hoja>
  );
}

function DialogoLugarAncho({ abierto, alCerrar }: PropsDialogoLugar) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const router = useRouter();
  const { ciudad, registro, recientes, elegir } = useLugar();
  const { texto, setTexto, buscando, hallados } = useMunicipios();
  const [que, setQue] = useState(false);
  const [ubicando, setUbicando] = useState(false);
  const [nota, setNota] = useState<string | null>(null);

  const cerrar = () => {
    setTexto('');
    setNota(null);
    alCerrar();
  };
  const escoger = (c: Ciudad) => {
    const cambia = c.municipio !== ciudad?.municipio;
    elegir(c);
    cerrar();
    if (cambia) router.push(c.municipio === registro?.municipio ? '/rifas' : RIFAS_CERCA);
  };

  const usarUbicacion = async () => {
    setNota(null);
    setUbicando(true);
    const { ubicacion, negado } = await pedirUbicacion();
    const m = ubicacion ? await repo.municipioPorUbicacion(ubicacion).catch(() => null) : null;
    setUbicando(false);
    if (m) escoger(ciudadDe(m, 'dispositivo'));
    else setNota(negado ? 'No tenemos permiso para ver tu ubicación. Escribe tu municipio.' : 'No encontramos tu municipio con tu ubicación. Escríbelo.');
  };

  const resultados = buscando && hallados ? hallados.lista.map((m) => ciudadDe(m)) : null;
  const repetido = resultados !== null && new Set(resultados.map((c) => c.nombre)).size < resultados.length;

  if (que) return <DialogoQueLugar abierto={abierto} alCerrar={() => setQue(false)} />;
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={t(buscando ? 'Busca tu municipio' : '¿Dónde ves rifas?')} className="cw-lugar">
      <Buscador etiqueta={t('Busca tu municipio')} valor={texto} alCambiar={setTexto} />
      {buscando ? (
        <>
          <div role="radiogroup" aria-label={t('Municipios')} className="cw-lugar__lista">
            {resultados?.map((c) => (
              <OpcionCiudad key={c.municipio} ciudad={c} apoyo={t(c.departamento)} elegida={c.municipio === ciudad?.municipio} alElegir={() => escoger(c)} />
            ))}
          </div>
          <p className="cw-lugar__nota" aria-live="polite">
            {t(resultados === null ? 'Buscando…' : resultados.length === 0 ? 'No encontramos ese municipio. Revisa cómo lo escribiste.' : repetido ? 'Hay varios con el mismo nombre. Mira el departamento.' : '')}
          </p>
        </>
      ) : (
        <>
          <button type="button" className="cl-btn cl-btn--bloque" disabled={ubicando} onClick={() => void usarUbicacion()}>
            <Icono nombre="ubicacion" tamano={20} />
            {t(ubicando ? 'Buscando tu ciudad…' : 'Usar mi ubicación')}
          </button>
          <div role="radiogroup" aria-label={t('Ciudad')} className="cw-lugar__lista">
            {opcionesDe(ciudad, registro, ...recientes).map((c) => (
              <OpcionCiudad key={c.municipio} ciudad={c} apoyo={t(apoyoDe(c, registro))} elegida={c.municipio === ciudad?.municipio} alElegir={() => escoger(c)} />
            ))}
          </div>
          <p className="cw-lugar__nota" aria-live="polite">{t(nota ?? 'Puedes mirar las rifas de cualquier ciudad. Para comprar una local tienes que estar ahí.')}</p>
          <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" onClick={() => setQue(true)}>
            {t('Qué significa cada lugar')}
          </button>
        </>
      )}
    </Dialogo>
  );
}

function FilaQue({ icono, titulo, children }: { icono: ReactNode; titulo: string; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <li>
      <span className="cl-icono-caja">{icono}</span>
      <span>
        <b>{t(titulo)}</b>
        <small>{children}</small>
      </span>
    </li>
  );
}

/** «Dónde se vende una rifa»: qué significa cada alcance. */
export function DialogoQueLugar({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const { t } = useIdioma();
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo={t('Dónde se vende una rifa')}
      className="cw-que-lugar cw-que"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
          {t('Entendido')}
        </button>
      }
    >
      <ul className="cw-que__filas">
        <FilaQue icono={<Icono nombre="ubicacion" />} titulo={t('Solo un municipio')}>
          {t('La compran quienes estén en ese municipio.')}
        </FilaQue>
        <FilaQue icono={<IconoLugar nombre="mapa" />} titulo={t('Un departamento')}>
          {t('La compran quienes estén en ese departamento o en los municipios que diga la rifa.')}
        </FilaQue>
        <FilaQue icono={<IconoLugar nombre="bandera" />} titulo={t('Todo el país')}>
          {t('La compran quienes estén en cualquier lugar de Colombia.')}
        </FilaQue>
        <FilaQue icono={<IconoLugar nombre="mundo" />} titulo={t('Internacional')}>
          {t('Todavía no. Cada país pide su propio permiso.')}
        </FilaQue>
      </ul>
      <p className="cw-que__cierre">{t('Cuenta dónde estás al pagar, no dónde vives. Si ganas, reclamas tu premio desde donde estés.')}</p>
    </Dialogo>
  );
}

/** Botón de la ciudad: en la barra de arriba (todos los anchos desde 768) y junto al título en celular. */
export function BotonCiudad({ className, alElegir }: { className?: string; /** Solo en celular: después de escoger. */ alElegir?: () => void }) {
  const { t } = useIdioma();
  const { ciudad, listo } = useLugar();
  const celular = useMedia('(max-width: 767px)');
  const [abierto, setAbierto] = useState(false);
  if (!listo) return null;
  // Sin ciudad, en celular se abre la pantalla que explica para qué es.
  if (celular && !ciudad)
    return (
      <Link className={['cw-ciudad', className ?? ''].filter(Boolean).join(' ')} href="/rifas?ciudad=elegir">
        <Icono nombre="ubicacion" tamano={20} />
        <b>{t('Elige tu ciudad')}</b>
        <Icono nombre="abajo" tamano={16} />
      </Link>
    );
  return (
    <>
      <button type="button" className={['cw-ciudad', className ?? ''].filter(Boolean).join(' ')} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        <Icono nombre="ubicacion" tamano={20} />
        <span className="cl-oculto">{t(ciudad ? 'Ciudad: ' : '')}</span>
        <b>{t(ciudad?.nombre ?? 'Elige tu ciudad')}</b>
        <Icono nombre="abajo" tamano={16} />
      </button>
      <DialogoLugar abierto={abierto} alCerrar={() => setAbierto(false)} {...(alElegir ? { alElegir } : {})} />
    </>
  );
}

/** «Ahora ves las rifas de Cali. Deshacer», después de cambiar de ciudad. */
export function AvisoCiudad() {
  const { t } = useIdioma();
  const { cambio, deshacer, olvidarCambio } = useLugar();
  const router = useRouter();
  if (!cambio) return null;
  return (
    <AvisoFlotante
      texto={t(`Ahora ves las rifas de ${cambio.a.nombre}.`)}
      icono="ubicacion"
      duracion={8000}
      alCerrar={olvidarCambio}
      accion={{
        etiqueta: 'Deshacer',
        alPresionar: () => {
          deshacer();
          router.replace('/rifas');
        },
      }}
    />
  );
}

const CLAVE_VIAJE = 'clover-viaje-visto';

/**
 * «¿Estás en Cali?»: solo si el permiso ya estaba dado y la persona está en otra ciudad. Nunca pide el permiso.
 * Se pregunta una vez por visita. `forzar` lo muestra con esa ciudad (para revisar el diseño).
 */
export function AvisoViaje({ forzar }: { forzar?: Ciudad | undefined }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const router = useRouter();
  const { ciudad, elegir } = useLugar();
  const celular = useMedia('(max-width: 767px)');
  const [aqui, setAqui] = useState<Ciudad | null>(null);
  const [cerrado, setCerrado] = useState(false);
  const donde = ciudad?.municipio;

  useEffect(() => {
    if (!donde || forzar) return;
    let vigente = true;
    void (async () => {
      try {
        if (window.sessionStorage.getItem(CLAVE_VIAJE) || (await permisoUbicacion()) !== 'concedido') return;
        const { ubicacion } = await pedirUbicacion(8000);
        const m = ubicacion ? await repo.municipioPorUbicacion(ubicacion) : null;
        if (vigente && m && m.codigoDane !== donde) setAqui(ciudadDe(m, 'dispositivo'));
      } catch {
        /* sin ubicación no se pregunta nada */
      }
    })();
    return () => {
      vigente = false;
    };
  }, [donde, repo, forzar]);

  const otra = forzar ?? aqui;
  if (!otra || !ciudad || cerrado || otra.municipio === ciudad.municipio) return null;
  const cerrar = () => {
    setCerrado(true);
    try {
      window.sessionStorage.setItem(CLAVE_VIAJE, '1');
    } catch {
      /* sin almacenamiento */
    }
  };
  const ver = () => {
    cerrar();
    elegir(otra);
    router.push(RIFAS_CERCA);
  };
  const explica = 'Te podemos mostrar las rifas que se venden allá. Tus boletos no cambian.';
  if (celular)
    return <Confirma titulo={`¿Estás en ${otra.nombre}?`} texto={explica} alCerrar={cerrar} confirmar={{ texto: `Ver rifas de ${otra.nombre}`, alTocar: ver }} cancelar={{ texto: `Seguir en ${ciudad.nombre}`, alTocar: cerrar }} />;
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo={t(`¿Estás en ${otra.nombre}?`)}
      className="cw-viaje"
      pie={
        <>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={cerrar}>
            {t(`Seguir en ${ciudad.nombre}`)}
          </button>
          <button type="button" className="cl-btn" onClick={ver}>
            {t(`Ver rifas de ${otra.nombre}`)}
          </button>
        </>
      }
    >
      <p>{t(explica)}</p>
    </Dialogo>
  );
}
