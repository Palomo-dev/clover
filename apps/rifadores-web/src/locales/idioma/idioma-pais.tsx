'use client';

/**
 * Perfil → Idioma y país. Son dos cosas: el idioma es de la app; el país, de cada rifa.
 * Tableros: IdiomaPais, IdiomaCambiado, PaisElegir y PaisAviso. `?estado=`: elegir, aviso, cambiado, textos, cargando, error.
 */
import { useState } from 'react';
import type { CodigoIdioma, PaisApp } from '@clover/datos-rifadores';
import { ErrorRepositorio } from '@clover/datos-rifadores';
import { Boton, Icono, TextoApp, useIdioma } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { fijarIdioma, idiomaActual, useIdiomaApp } from '@/idiomas';
import { AvisoFlotante, Cargando, Dialogo, Encabezado, Migas, useCelular } from '@/locales/kit';
import { ErrorPagina } from '@/locales/f7m/comun';
import { Marco } from '@/locales/marcos';
import { useTextosPendientes } from '@/locales/marco/textos-pendientes';
import { useVariante } from '@/locales/variante';

const DE_DONDE: Record<CodigoIdioma, string> = { es: 'Español de Latinoamérica', en: 'Inglés de Estados Unidos', pt: 'Portugués de Brasil' };
const YA_ESTA: Record<CodigoIdioma, string> = { es: 'La app ya está en español.', en: 'La app ya está en inglés.', pt: 'La app ya está en portugués.' };
const MONEDAS: Record<string, string> = { COP: 'Peso colombiano' };

type Aviso = { texto: string; antes?: CodigoIdioma } | null;

export function PantallaIdiomaPais() {
  const variante = useVariante();
  const repo = useRepositorio();
  const { t } = useIdioma();
  const idioma = useIdiomaApp();
  const textos = useTextosPendientes();
  const celular = useCelular();
  const carga = useDatos(async (r) => {
    const [idiomas, paises, region] = await Promise.all([r.listarIdiomas(), r.listarPaises(), r.obtenerPreferenciasRegion()]);
    return { idiomas, paises, region };
  }, []);
  const [paisNuevo, setPaisNuevo] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState(variante === 'elegir');
  const [elegido, setElegido] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');
  const [avisados, setAvisados] = useState<string[]>([]);
  const [aviso, setAviso] = useState<Aviso>(
    variante === 'aviso' ? { texto: 'Te avisamos cuando puedas rifar en México.' } : variante === 'cambiado' ? { texto: YA_ESTA[idiomaActual()], antes: 'es' } : null,
  );
  const anterior = aviso?.antes;

  const cambiarIdioma = (nuevo: CodigoIdioma, conDeshacer = true) => {
    const antes = idiomaActual();
    if (nuevo === antes) return;
    // En la pantalla cambia de una vez; si la cuenta no lo guarda, se dice y queda en este navegador.
    fijarIdioma(nuevo);
    setAviso(conDeshacer ? { texto: YA_ESTA[nuevo], antes } : null);
    repo.guardarPreferenciasRegion({ idioma: nuevo }).catch(() => setAviso({ texto: 'El idioma quedó solo en este navegador. No pudimos guardarlo en tu cuenta.' }));
  };

  const datos = carga.estado === 'listo' ? carga.datos : null;
  const codigoPais = paisNuevo ?? datos?.region.pais ?? 'CO';
  const pais = datos?.paises.find((p) => p.codigo === codigoPais);
  const cerrarPais = () => {
    if (guardando) return;
    setEligiendo(false);
    setElegido(null);
    setFallo('');
  };
  const guardarPais = async () => {
    const nuevo = elegido ?? codigoPais;
    if (nuevo === codigoPais) return cerrarPais();
    setGuardando(true);
    setFallo('');
    try {
      setPaisNuevo((await repo.guardarPreferenciasRegion({ pais: nuevo })).pais);
      setEligiendo(false);
      setElegido(null);
    } catch (e) {
      setFallo(e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos guardar el país. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };
  // El servidor todavía no recibe a quién avisarle cuando se abra un país: el botón sale solo con el ejemplo.
  const avisame = (p: PaisApp) => {
    setAvisados((a) => [...a, p.codigo]);
    cerrarPais();
    setAviso({ texto: `Te avisamos cuando puedas rifar en ${p.nombre}.` });
  };

  const capas = (
    <>
      {datos ? (
        <Dialogo
          abierto={eligiendo}
          alCerrar={cerrarPais}
          titulo="Dónde vas a rifar"
          ancho={520}
          pie={
            <Boton cargando={guardando} onClick={() => void guardarPais()}>
              Listo
            </Boton>
          }
        >
          <div className="rw-idi-paises" role="radiogroup" aria-label={t('Dónde vas a rifar')}>
            {datos.paises.map((p) =>
              p.activo ? (
                <label key={p.codigo} className="rw-idi-fila">
                  <span>
                    <b>{p.nombre}</b>
                    <small>
                      {t('Disponible')} · {p.moneda}
                    </small>
                  </span>
                  <input type="radio" className="rw-radio" name="pais" value={p.codigo} checked={(elegido ?? codigoPais) === p.codigo} onChange={() => setElegido(p.codigo)} />
                </label>
              ) : (
                <div key={p.codigo} className="rw-idi-fila">
                  <span className="cl-icono-caja">
                    <Icono nombre="ubicacion" tamano={20} />
                  </span>
                  <span>
                    <b>{p.nombre}</b>
                    <small>{t('Todavía no disponible')}</small>
                  </span>
                  {repo.origen !== 'ejemplo' ? null : avisados.includes(p.codigo) ? (
                    <small>{t('Te avisamos')}</small>
                  ) : (
                    <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto rw-idi-enlace" aria-label={`${t('Avísame')}: ${p.nombre}`} onClick={() => avisame(p)}>
                      {t('Avísame')}
                    </button>
                  )}
                </div>
              ),
            )}
          </div>
          <p className="rw-idi-nota">{t('Abrimos un país cuando tenemos sus permisos. Para rifar allá, Clover te pide los documentos de ese país.')}</p>
          {fallo ? (
            <p className="rw-legal__fallo" role="alert">
              {t(fallo)}
            </p>
          ) : null}
        </Dialogo>
      ) : null}
      {textos.dialogo}
      {aviso ? (
        <AvisoFlotante
          texto={aviso.texto}
          {...(celular ? { icono: 'check-circulo' as const } : {})}
          alCerrar={() => setAviso(null)}
          {...(anterior ? { accion: { etiqueta: t('Deshacer'), alPresionar: () => cambiarIdioma(anterior, false) } } : {})}
          {...(variante === 'aviso' || variante === 'cambiado' ? { duracion: 0 } : {})}
        />
      ) : null}
    </>
  );

  return (
    <Marco activo="perfil" sinBarra="celular" claseContenido="rw-cta" celular={{ atras: '/perfil' }} capas={capas}>
      <Migas className="rw-solo-escritorio" pasos={[{ texto: 'Perfil', href: '/perfil' }, { texto: 'Idioma y país' }]} />
      <Encabezado titulo="Idioma y país" />
      {variante === 'error' || carga.estado === 'error' ? (
        <ErrorPagina nivel={2} alReintentar={carga.recargar} />
      ) : variante === 'cargando' || !datos ? (
        <Cargando etiqueta="Cargando">
          <div className="rw-idi">
            <span className="cl-esqueleto rw-idi-esq" />
            <span className="cl-esqueleto rw-idi-esq rw-idi-esq--corto" />
          </div>
        </Cargando>
      ) : (
        <div className="rw-idi">
          <section aria-labelledby="idi-app">
            <h2 className="rw-g-t2" id="idi-app">
              {t('Idioma de la app')}
            </h2>
            <div className="rw-filas" role="radiogroup" aria-labelledby="idi-app">
              {datos.idiomas.map((i) => (
                <label key={i.codigo} className="rw-idi-fila">
                  <span>
                    <b lang={i.codigo}>{i.nombre}</b>
                    <small>{t(DE_DONDE[i.codigo])}</small>
                  </span>
                  <input type="radio" className="rw-radio" name="idioma" value={i.codigo} checked={idioma === i.codigo} onChange={() => cambiarIdioma(i.codigo)} />
                </label>
              ))}
            </div>
            <p className="rw-idi-nota">{t('Tus rifas, mensajes y videos se quedan en el idioma en que los escribiste.')}</p>
            {idioma === 'es' ? null : (
              <p className="rw-idi-nota">{t('Por ahora están traducidos el menú, el inicio y el resumen de cada rifa. Lo demás sigue en español, igual que los correos y los documentos.')}</p>
            )}
          </section>
          <section aria-labelledby="idi-pais">
            <h2 className="rw-g-t2" id="idi-pais">
              {t('Dónde rifas')}
            </h2>
            <div className="rw-filas">
              <div className="rw-idi-fila">
                <span className="cl-icono-caja">
                  <Icono nombre="ubicacion" tamano={20} />
                </span>
                <span>
                  <b>{pais?.nombre ?? codigoPais}</b>
                  {pais ? <small>{t(MONEDAS[pais.moneda] ?? pais.moneda)}</small> : null}
                </span>
                <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto rw-idi-enlace" aria-label={`${t('Cambiar')}: ${t('Dónde rifas')}`} onClick={() => setEligiendo(true)}>
                  {t('Cambiar')}
                </button>
              </div>
            </div>
            <p className="rw-idi-nota">{t('El país de cada rifa define su moneda, su hora, su lotería y sus reglas. No cambia con el idioma.')}</p>
            {textos.pendientes.length > 0 ? (
              <>
                <h2 className="rw-g-t2 rw-aire-28">{t('Textos legales')}</h2>
                <div className="rw-filas">
                  <div className="rw-idi-fila">
                    <span className="cl-icono-caja">
                      <Icono nombre="documento" tamano={20} />
                    </span>
                    <span>
                      <b>{t(textos.pendientes.length === 1 ? 'Tienes 1 texto por aceptar' : `Tienes ${textos.pendientes.length} textos por aceptar`)}</b>
                      <small>{t('Los pedimos antes de publicar o de cobrar.')}</small>
                    </span>
                    <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto rw-idi-enlace" onClick={textos.abrir}>
                      <TextoApp>Leer</TextoApp>
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </section>
        </div>
      )}
    </Marco>
  );
}
