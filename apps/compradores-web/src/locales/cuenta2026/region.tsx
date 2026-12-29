'use client';

/**
 * Idioma y país: primera vez (tableros IdiomaInicio, PaisInicio y PaisBuscar), Perfil → Idioma y país (IdiomaPais,
 * IdiomaCambiado y PaisCambiar) y «Todavía no estamos en México» (PaisSin y PaisAviso).
 * El idioma se guarda aunque una pantalla siga en español: los avisos y los textos legales salen en él.
 */
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { ErrorDatos, IDIOMAS, buscarPaises, nombrePais, type CodigoIdioma, type Pais } from '@clover/datos-compradores';
import { Buscador, Icono, Logo, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { anotarPaisAvisado, fijarIdioma, fijarPais, fijarPaisesAvisados, idiomaActual, idiomaDelNavegador, olvidarPaisAvisado, useIdiomaApp, usePaisApp, usePaisAvisado } from '@/idiomas';
import { Marco, Pagina } from '@/locales';
import { useMedia } from '../f1/comun';
import { Avisos, Modal, avisar } from '../f3/comunes';
import { AvisoFlotante, BarraAccion, Cargando, Encabezado, EsqueletoLista, EstadoCentrado } from '../kit';
import { MarcoAjustes } from './marco-ajustes';
import { FilaRegalo, mensajeError } from './regalo-piezas';

const esCodigo = (c: string): c is CodigoIdioma => c === 'es' || c === 'en' || c === 'pt';

/** Guarda el país abierto en la cuenta si hay sesión; el navegador ya lo tiene. */
function useGuardarRegion() {
  const repo = useRepositorio();
  const { comprador } = useSesion();
  return (cambios: { idioma?: CodigoIdioma; pais?: string }) => {
    if (!comprador) return;
    repo.guardarRegion(cambios).catch((e: unknown) => {
      // Un país sin abrir no se guarda en la cuenta: queda en este navegador y ya se le explicó.
      if (e instanceof ErrorDatos && e.codigo === 'no_disponible') return;
      avisar('Quedó solo en este navegador. No pudimos guardarlo en tu cuenta.', 'info');
    });
  };
}

function OpcionesIdioma({ valor, alElegir }: { valor: CodigoIdioma; alElegir: (c: CodigoIdioma) => void }) {
  const { t } = useIdioma();
  return (
    <div className="cw-lista26 cw-region__lista" role="radiogroup" aria-label={t('Idioma de la app')}>
      {IDIOMAS.map((i) => (
        <label key={i.codigo} className={`cw-fila26${i.disponible ? '' : ' is-apagada'}`}>
          <span className="cw-fila26__texto">
            <b lang={i.codigo}>{i.nombre}</b>
            <small>{i.disponible ? t(i.apoyo) : `${t(i.apoyo)} · ${t('Todavía no disponible')}`}</small>
          </span>
          <input type="radio" name="idioma" className="cw-radio" disabled={!i.disponible} checked={valor === i.codigo} onChange={() => esCodigo(i.codigo) && alElegir(i.codigo)} />
        </label>
      ))}
    </div>
  );
}

/** Colombia se elige; los demás llevan a «Todavía no estamos en…». */
function ListaPaises({ elegido, alElegir, alSinAbrir }: { elegido: string; alElegir: (p: string) => void; alSinAbrir: (p: string) => void }) {
  const { t } = useIdioma();
  const [buscando, setBuscando] = useState(false);
  const [texto, setTexto] = useState('');
  const c = useConsulta((r) => r.paises(), []);
  const conocidos: Pais[] = c.estado === 'listo' ? c.datos : [{ codigo: 'CO', nombre: 'Colombia', disponible: true }];
  if (c.estado === 'cargando')
    return (
      <Cargando etiqueta={t('Cargando los países')}>
        <EsqueletoLista filas={4} />
      </Cargando>
    );
  const cortos = [...conocidos.filter((p) => p.disponible), ...conocidos.filter((p) => !p.disponible && ['MX', 'PE'].includes(p.codigo))];
  const suyo = conocidos.find((p) => p.codigo === elegido) ?? { codigo: elegido, nombre: nombrePais(elegido), disponible: false };
  const visibles = buscando ? buscarPaises(texto, conocidos).slice(0, 8) : cortos.some((p) => p.codigo === suyo.codigo) ? cortos : [...cortos, suyo];
  const fila = (p: Pais) =>
    p.disponible ? (
      <label key={p.codigo} className="cw-fila26">
        <span className="cl-icono-caja">
          <Icono nombre="ubicacion" tamano={20} />
        </span>
        <span className="cw-fila26__texto">
          <b>{p.nombre}</b>
          <small>{t('Puedes participar')}</small>
        </span>
        <input type="radio" name="pais" className="cw-radio" checked={elegido === p.codigo} onChange={() => alElegir(p.codigo)} />
      </label>
    ) : (
      <FilaRegalo key={p.codigo} icono="ubicacion" titulo={p.nombre} apoyo={t('Todavía no disponible')} alElegir={() => alSinAbrir(p.codigo)} />
    );
  return (
    <>
      {buscando && (
        <div ref={(n) => n?.querySelector('input')?.focus()}>
          <Buscador valor={texto} alCambiar={setTexto} etiqueta={t('Busca tu país')} />
        </div>
      )}
      {visibles.length > 0 ? (
        <div className="cw-lista26 cw-region__lista" aria-live={buscando ? 'polite' : undefined}>
          {visibles.map(fila)}
          {!buscando && <FilaRegalo icono="buscar" titulo={t('Otro país')} apoyo={t('Busca el tuyo')} alElegir={() => setBuscando(true)} />}
        </div>
      ) : (
        <p className="cw-region__nada" role="status">
          {t('No encontramos ese país. Revisa cómo lo escribiste.')}
        </p>
      )}
      <p className="cw-regalo__aparte">{t(buscando ? 'Abrimos un país cuando tenemos sus permisos.' : 'Antes de pagar confirmamos que estés en ese país.')}</p>
    </>
  );
}

/* ---------- Primera vez ---------- */

function Partida({ titulo, texto, atras, children }: { titulo: string; texto: string; atras?: () => void; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <div className="cw-raiz cw-partida">
      <header className="cw-partida__lado">
        {atras ? (
          <button type="button" className="cl-btn-icono" aria-label={t('Atrás')} onClick={atras}>
            <Icono nombre="atras" />
          </button>
        ) : (
          <Logo variante="simbolo_mono_negro_sobre_verde" alto={72} alt="Clover" />
        )}
        <div>
          <h1>{titulo}</h1>
          <p>{texto}</p>
        </div>
      </header>
      <main id="contenido" className="cw-partida__cuerpo">
        {children}
      </main>
    </div>
  );
}

function Bienvenida() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useIdioma();
  const guardar = useGuardarRegion();
  const pais = usePaisApp();
  const celular = useMedia('(max-width: 767px)');
  const tableta = useMedia('(max-width: 1023px)');
  const enPais = params.get('paso') === 'pais';
  const volver = params.get('volver');
  const destino = volver && volver.startsWith('/') && !volver.startsWith('//') ? volver : '/ciudad';
  const cola = volver ? `&volver=${encodeURIComponent(volver)}` : '';
  const [idioma, setIdioma] = useState<CodigoIdioma>(() => (typeof window === 'undefined' ? 'es' : idiomaDelNavegador()));
  const [elegido, setElegido] = useState(pais);
  const aparato = celular ? 'celular' : tableta ? 'tableta' : 'computador';
  const suyo = { es: 'español', en: 'inglés', pt: 'portugués' }[typeof window === 'undefined' ? 'es' : idiomaDelNavegador()];

  if (enPais)
    return (
      <Partida titulo={t('¿En qué país vives?')} texto={t('Cada país tiene sus propias rifas, su moneda y sus reglas.')} atras={() => router.push(`/bienvenida${cola.replace('&', '?')}`)}>
        <ListaPaises
          elegido={elegido}
          alElegir={setElegido}
          alSinAbrir={(p) => {
            fijarPais(p);
            router.push(`/pais/${p}`);
          }}
        />
        <button
          type="button"
          className="cl-btn cl-btn--grande cl-btn--bloque"
          onClick={() => {
            fijarPais(elegido);
            guardar({ pais: elegido });
            router.replace(destino);
          }}
        >
          {t('Continuar')}
        </button>
      </Partida>
    );
  return (
    <Partida titulo={t('¿En qué idioma te hablamos?')} texto={t(`Tu ${aparato} está en ${suyo}. Lo puedes cambiar cuando quieras.`)}>
      <OpcionesIdioma
        valor={idioma}
        alElegir={(c) => {
          setIdioma(c);
          fijarIdioma(c);
        }}
      />
      <button
        type="button"
        className="cl-btn cl-btn--grande cl-btn--bloque"
        onClick={() => {
          fijarIdioma(idioma);
          guardar({ idioma });
          router.push(`/bienvenida?paso=pais${cola}`);
        }}
      >
        {t('Continuar')}
      </button>
    </Partida>
  );
}

export const PaginaBienvenida = () => (
  <Suspense>
    <Bienvenida />
  </Suspense>
);

/* ---------- Perfil → Idioma y país ---------- */

const AHORA: Record<CodigoIdioma, string> = { es: 'Clover ya está en español.', en: 'Clover ya está en inglés.', pt: 'Clover ya está en portugués.' };

function Region() {
  const router = useRouter();
  const params = useSearchParams();
  const { t } = useIdioma();
  const idioma = useIdiomaApp();
  const pais = usePaisApp();
  const guardar = useGuardarRegion();
  const c = useConsulta((r) => r.paises(), []);
  const [cambiando, setCambiando] = useState(params.get('cambiar') === 'pais');
  const [elegido, setElegido] = useState(pais);
  const [cambio, setCambio] = useState<{ a: CodigoIdioma; antes: CodigoIdioma } | null>(null);
  const datos = c.estado === 'listo' ? c.datos.find((p) => p.codigo === pais) : undefined;

  const poner = (nuevo: CodigoIdioma, conDeshacer = true) => {
    const antes = idiomaActual();
    if (nuevo === antes) return;
    fijarIdioma(nuevo);
    guardar({ idioma: nuevo });
    setCambio(conDeshacer ? { a: nuevo, antes } : null);
  };
  const apoyo = datos?.disponible ? [datos.moneda ? t(datos.moneda.nombre) : '', t(`hora de ${datos.nombre}`)].filter(Boolean).join(' · ') : pais === 'CO' ? t('Pesos colombianos') : t('Todavía no disponible');

  return (
    <>
      <Encabezado titulo={t('Idioma y país')} />
      <div className="cw-region">
        <section aria-labelledby="region-idioma">
          <h2 id="region-idioma">{t('Idioma de la app')}</h2>
          <OpcionesIdioma valor={idioma} alElegir={(x) => poner(x)} />
          <p className="cw-regalo__aparte">{t('Los mensajes y videos de otras personas siguen en el idioma en que los publicaron.')}</p>
          {idioma !== 'es' && <p className="cw-regalo__aparte">{t('Vamos traduciendo Clover por partes. Lo que falta sale en español y te lo decimos arriba.')}</p>}
        </section>
        <section aria-labelledby="region-pais">
          <h2 id="region-pais">{t('Dónde participas')}</h2>
          <div className="cw-rifa26">
            <span className="cl-icono-caja">
              <Icono nombre="ubicacion" tamano={20} />
            </span>
            <span className="cw-fila26__texto">
              <b>{nombrePais(pais)}</b>
              <small>{apoyo}</small>
            </span>
            <button
              type="button"
              className="cl-btn cl-btn--secundario cl-btn--compacto"
              onClick={() => {
                setElegido(pais);
                setCambiando(true);
              }}
            >
              {t('Cambiar')}
            </button>
          </div>
          <p className="cw-regalo__aparte">{t('Tus boletos no cambian si cambias de idioma o de país.')}</p>
        </section>
      </div>
      <Modal
        abierto={cambiando}
        alCerrar={() => setCambiando(false)}
        titulo={t('Dónde participas')}
        pie={
          <button
            type="button"
            className="cl-btn cl-btn--bloque"
            onClick={() => {
              setCambiando(false);
              if (elegido === pais) return;
              fijarPais(elegido);
              guardar({ pais: elegido });
              avisar(t(`Ahora participas en ${nombrePais(elegido)}.`));
            }}
          >
            {t('Listo')}
          </button>
        }
      >
        <ListaPaises
          elegido={elegido}
          alElegir={setElegido}
          alSinAbrir={(p) => {
            fijarPais(p);
            router.push(`/pais/${p}`);
          }}
        />
        <p className="cw-regalo__aparte">{t('Si te mudaste, cambia tu país y confirma tu celular de allá.')}</p>
      </Modal>
      {cambio && (
        <AvisoFlotante
          texto={t(AHORA[cambio.a])}
          alCerrar={() => setCambio(null)}
          accion={{ etiqueta: t('Deshacer'), alPresionar: () => poner(cambio.antes, false) }}
        />
      )}
    </>
  );
}

export function PaginaIdiomaPais() {
  const { comprador, cargando } = useSesion();
  const { t } = useIdioma();
  const cuerpo = (
    <Suspense>
      <Region />
    </Suspense>
  );
  // Sin cuenta también se elige: queda en este navegador.
  if (!comprador && !cargando)
    return (
      <Marco activa={null} pie celular={{ titulo: t('Idioma y país'), atras: '/descubrir' }}>
        <Pagina>{cuerpo}</Pagina>
        <Avisos />
      </Marco>
    );
  return (
    <MarcoAjustes activa="idioma" titulo="Idioma y país">
      {cuerpo}
    </MarcoAjustes>
  );
}

/* ---------- Un país donde todavía no se vende ---------- */

/** «Avísame cuando abran»: lo guarda la cuenta, así que sin sesión primero hay que ingresar. */
export function useAvisarPais(pais: string) {
  const repo = useRepositorio();
  const router = useRouter();
  const ruta = usePathname();
  const { comprador } = useSesion();
  const avisado = usePaisAvisado(pais);
  const pedidos = useConsulta((r) => r.avisosDePaises(), [comprador?.id], { activa: Boolean(comprador) });
  const lista = pedidos.estado === 'listo' ? pedidos.datos : null;
  useEffect(() => {
    if (lista) fijarPaisesAvisados(lista);
  }, [lista]);
  const [ocupado, setOcupado] = useState(false);
  const pedir = async (): Promise<boolean> => {
    if (!comprador) {
      router.push(`/ingresar?volver=${encodeURIComponent(ruta)}`);
      return false;
    }
    setOcupado(true);
    try {
      await repo.avisarmeDePais(pais);
      anotarPaisAvisado(pais);
      return true;
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos guardarlo. Intenta otra vez.'), 'error');
      return false;
    } finally {
      setOcupado(false);
    }
  };
  const quitar = async () => {
    setOcupado(true);
    try {
      await repo.quitarAvisoDePais(pais);
      olvidarPaisAvisado(pais);
      avisar('Listo, ya no te avisamos.');
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos quitarlo. Intenta otra vez.'), 'error');
    } finally {
      setOcupado(false);
    }
  };
  return { avisado, ocupado, pedir, quitar };
}

export function PaginaPais() {
  const { pais: codigo } = useParams<{ pais: string }>();
  const pais = codigo.toUpperCase();
  const nombre = nombrePais(pais);
  const { comprador } = useSesion();
  const { avisado, ocupado, pedir, quitar } = useAvisarPais(pais);
  const cambiar = comprador ? '/perfil/idioma?cambiar=pais' : '/bienvenida?paso=pais';
  const abierto = useConsulta((r) => r.paises(), []);
  const seVende = abierto.estado === 'listo' && abierto.datos.some((p) => p.codigo === pais && p.disponible);
  return (
    <Marco activa="descubrir" pie celular={{ atras: cambiar }}>
      <Pagina className="cw-llena">
        {seVende ? (
          <EstadoCentrado
            tono="exito"
            icono="ubicacion"
            titulo={`Clover ya está en ${nombre}`}
            texto="Puedes comprar boletos de las rifas que se venden allá."
            acciones={
              <Link className="cl-btn" href="/rifas">
                Ver rifas
              </Link>
            }
          />
        ) : avisado ? (
          <EstadoCentrado
            tono="exito"
            icono="notificaciones"
            titulo="Listo, te avisamos"
            texto={`Te escribimos una sola vez, cuando puedas comprar boletos en ${nombre}.`}
            acciones={
              <>
                <Link className="cl-btn" href="/descubrir">
                  Ir a Descubrir
                </Link>
                <Link className="cl-btn cl-btn--secundario" href={cambiar}>
                  Cambiar de país
                </Link>
                <button type="button" className="cw-enlace" disabled={ocupado} onClick={() => void quitar()}>
                  Ya no me avisen
                </button>
              </>
            }
          />
        ) : (
          <EstadoCentrado
            icono="ubicacion"
            titulo={`Todavía no estamos en ${nombre}`}
            texto="Puedes ver los videos y seguir a los rifadores. Para comprar boletos tienes que esperar a que abramos allá."
            acciones={
              <>
                <button type="button" className="cl-btn" disabled={ocupado} onClick={() => void pedir()}>
                  Avísame cuando abran
                </button>
                <Link className="cl-btn cl-btn--secundario" href="/descubrir">
                  Mirar sin comprar
                </Link>
              </>
            }
          />
        )}
      </Pagina>
      <Avisos />
    </Marco>
  );
}

/** FichaOtroPais en celular: la barra de abajo. */
export function BarraOtroPais() {
  const { t } = useIdioma();
  const pais = usePaisApp();
  const nombre = nombrePais(pais);
  const { avisado, ocupado, pedir } = useAvisarPais(pais);
  return (
    <BarraAccion
      etiqueta={t('Comprar')}
      accion={
        avisado ? (
          <Link className="cl-btn cl-btn--bloque cl-btn--secundario" href="/perfil/idioma?cambiar=pais">
            {t('Cambiar de país')}
          </Link>
        ) : (
          <button type="button" className="cl-btn cl-btn--bloque" disabled={ocupado} onClick={() => void pedir()}>
            {t(`Avísame cuando llegue a ${nombre}`)}
          </button>
        )
      }
    >
      <p className="cw-fuera-barra">
        <span className="cl-icono-caja">
          <Icono nombre="ubicacion" />
        </span>
        <span>
          <b>{t('Solo se vende en Colombia')}</b>
          <small>{t(avisado ? `Te avisamos cuando llegue a ${nombre}.` : `Tu país es ${nombre}.`)}</small>
        </span>
      </p>
    </BarraAccion>
  );
}

/** FichaOtroPais: en lugar del rifador, por qué no se puede comprar. */
export function TarjetaOtroPais() {
  const { t } = useIdioma();
  const pais = usePaisApp();
  const nombre = nombrePais(pais);
  const { avisado, ocupado, pedir } = useAvisarPais(pais);
  return (
    <section className="cw-otro-pais" aria-labelledby="otro-pais">
      <h2 id="otro-pais">{t(`Tu país es ${nombre}`)}</h2>
      <p>{t('Puedes ver la rifa. Para comprar tienes que esperar a que abramos allá.')}</p>
      {avisado ? (
        <p className="cw-otro-pais__listo" role="status">
          <Icono nombre="check" tamano={20} />
          {t(`Te avisamos cuando llegue a ${nombre}.`)}
        </p>
      ) : (
        <button type="button" className="cl-btn cl-btn--bloque" disabled={ocupado} onClick={() => void pedir()}>
          {t(`Avísame cuando llegue a ${nombre}`)}
        </button>
      )}
      <Link className="cl-enlace" href="/perfil/idioma?cambiar=pais">
        {t('Cambiar de país')}
      </Link>
    </section>
  );
}

