'use client';

/**
 * La cámara como en la app, en celular: la cédula con su marco, su silueta y lo que se dice debajo; la selfie con su
 * anillo de avance, y el lector de QR. Solo pinta: la cámara, las fotos y la revisión las lleva `camara.tsx`.
 * Estilos en estilos/celular-boletos.css («cb-cam»).
 */
import type { ReactNode } from 'react';
import type { FalloFoto } from '@clover/datos-compradores';
import { ASI_ES_LA_SELFIE, type AvisoVida } from '@clover/tokens/prueba-vida';
import { useIdioma } from '@clover/ui-web';
import { Icono } from '@/locales';

/** Lo que dice la cámara de la cédula, según cómo va. */
export function mensajeCedula({ frente, quieta, fallo, lista, sola, encuadrada }: { frente: boolean; /** Ya hay una foto. */ quieta: boolean; fallo?: FalloFoto | undefined; /** El servidor la aceptó. */ lista: boolean; /** Reconoció el código de barras: la foto se toma sola. */ sola: boolean; /** Ya está bien puesta en el marco. */ encuadrada?: boolean }): readonly [string, string] {
  if (fallo && quieta) return [fallo.titulo, fallo.texto];
  if (quieta && lista) return ['Se lee bien', frente ? 'Ahora, el respaldo' : 'Ya casi terminamos'];
  if (quieta) return ['Revisando la foto…', 'Miramos que sea tu cédula y que se lea todo'];
  if (sola) return ['Quieto, ya casi…', 'La foto se toma sola'];
  if (encuadrada) return ['Así está perfecta', 'Toma la foto ahora'];
  return [frente ? 'Encuadra el frente de tu cédula' : 'Ahora, dale la vuelta', 'Que se vean las cuatro esquinas'];
}

function Cabeza({ id, titulo, subtitulo, derecha, alCerrar }: { id: string; titulo: string; subtitulo?: string | undefined; derecha?: ReactNode; alCerrar: () => void }) {
  const { t } = useIdioma();
  return (
    <header className="cb-cam__cabeza">
      <button type="button" className="cl-vidrio cl-vidrio--oscuro cl-vidrio--circulo" aria-label={t('Cerrar')} onClick={alCerrar}>
        <Icono nombre="cerrar" />
      </button>
      <div>
        <h2 id={id}>{t(titulo)}</h2>
        {subtitulo && <p>{t(subtitulo)}</p>}
      </div>
      <span>{derecha}</span>
    </header>
  );
}

function Linterna({ encendida, alTocar }: { encendida: boolean; alTocar: () => void }) {
  const { t } = useIdioma();
  return (
    <button type="button" className={`cb-cam__linterna${encendida ? ' is-encendida' : ''}`} aria-pressed={encendida} aria-label={t(encendida ? 'Apagar la linterna' : 'Encender la linterna')} onClick={alTocar}>
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <path d="M7 3h10v3l-2 4v10a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V10L7 6V3Z" />
        <path d="M7 6h10M12 13v2" />
      </svg>
    </button>
  );
}

const LINEAS = ['88%', '64%', '76%', '48%'];
const BARRAS = [3, 2, 4, 2, 2, 5, 2, 3, 2, 4, 3, 2, 5, 2, 3, 2, 2, 4, 2, 3, 5, 2, 3, 2];

/** Dibujo tenue de lo que va en cada lado. Se va solo para no tapar la cédula. */
function Silueta({ frente }: { frente: boolean }) {
  return (
    <span className={`cb-cam__silueta${frente ? '' : ' is-respaldo'}`} aria-hidden="true">
      <span>
        {(frente ? LINEAS : LINEAS.slice(1)).map((w) => (
          <i key={w} style={{ width: w }} />
        ))}
      </span>
      {frente ? (
        <b>
          <Icono nombre="perfil" tam={48} />
        </b>
      ) : (
        <em>
          {BARRAS.map((w, i) => (
            <i key={i} style={{ width: w }} />
          ))}
        </em>
      )}
    </span>
  );
}

const SEGMENTOS = 24;
/** Segmentos alrededor del marco de la selfie, los hechos en verde. */
function Anillo({ hechos, total }: { hechos: number; total: number }) {
  const [w, h, r] = [252, 312, 20];
  const tramo = (2 * (w + h) - 8 * r + 2 * Math.PI * r) / SEGMENTOS;
  const raya = `${tramo * 0.7} ${tramo * 0.3}`;
  const verdes = Math.round((Math.min(hechos, total) / total) * SEGMENTOS);
  const caja = { x: 4, y: 4, width: w, height: h, rx: r };
  return (
    <svg className="cb-cam__anillo" viewBox="0 0 260 320" aria-hidden="true">
      <rect {...caja} strokeDasharray={raya} />
      {verdes > 0 && <rect {...caja} className="is-hecho" strokeDasharray={`${Array.from({ length: verdes }, () => raya).join(' ')} 0 ${tramo * SEGMENTOS}`} />}
    </svg>
  );
}

const ICONO_HACIA = { izquierda: 'atras', derecha: 'adelante', cerca: 'mas' } as const;

export interface CamaraCelular {
  id: string;
  modo: 'frente' | 'respaldo' | 'selfie' | 'qr';
  video: ReactNode;
  /** La cámara ya abrió. */
  lista: boolean;
  /** Ya hay una foto: se ve ella y no el video. */
  foto: string | null;
  fallo?: FalloFoto | undefined;
  /** El servidor ya aceptó la foto. */
  sirve: boolean;
  /** Se puede mandar otra vez la misma foto: falló la conexión. */
  sinRevisar: boolean;
  /** Cédula: la foto se toma sola. */
  sola: boolean;
  /** Cédula: ya está bien puesta en el marco. */
  encuadrada: boolean;
  /** `null`: esta cámara no tiene linterna. */
  linterna: { encendida: boolean; alTocar: () => void } | null;
  aviso: string | null;
  vida: { aviso: AvisoVida; empezo: boolean; hechos: number; total: number };
  salida?: { texto: string; /** En la cédula, la salida es subir la foto. */ fotos: boolean; alTocar: () => void } | undefined;
  alCerrar: () => void;
  alTomar: () => void;
  alRepetir: () => void;
  alRevisar: () => void;
  alEmpezar: () => void;
  alUsar: () => void;
}

export function VistaCamaraCelular(c: CamaraCelular) {
  const { t } = useIdioma();
  const { modo, vida, video } = c;
  const linterna = c.linterna && <Linterna {...c.linterna} />;
  const quieta = c.foto !== null;

  if (modo === 'qr')
    return (
      <>
        <Cabeza id={c.id} titulo="Escanear" derecha={linterna} alCerrar={c.alCerrar} />
        <div className="cb-cam__vista">
          {video}
          <div className="cb-cam__marco cb-cam__marco--qr" />
          <div className="cb-cam__texto" aria-live="polite">
            <h3>{t('Apunta al QR del boleto')}</h3>
            <p>{t('Lo lee solo')}</p>
            {c.aviso && <p className="cb-cam__aviso">{t(c.aviso)}</p>}
          </div>
        </div>
        {c.salida && (
          <footer className="cb-cam__pie cb-cam__pie--qr">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={c.salida.alTocar}>
              {t(c.salida.texto)}
            </button>
          </footer>
        )}
      </>
    );

  if (modo === 'selfie') {
    const { aviso, empezo } = vida;
    const icono = aviso.tono === 'bien' ? 'check' : aviso.hacia ? ICONO_HACIA[aviso.hacia] : null;
    const termino = quieta && c.sirve;
    return (
      <>
        <Cabeza id={c.id} titulo="Selfie" subtitulo={aviso.avance} alCerrar={c.alCerrar} />
        <div className={`cb-cam__vista${empezo ? '' : ' is-explica'}`}>
          {video}
          <div className="cb-cam__marco cb-cam__marco--selfie">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {termino && <img className="is-espejo" src={c.foto ?? ''} alt={t('Tu selfie')} />}
            {empezo && !termino && (
              <span className="cw-camara__senal" data-hacia={aviso.cuenta || aviso.tono === 'bien' ? undefined : aviso.hacia} aria-hidden="true">
                {aviso.cuenta ? <b key={aviso.cuenta}>{aviso.cuenta}</b> : icono && <Icono nombre={icono} tam={32} />}
              </span>
            )}
            <Anillo hechos={termino ? 1 : vida.hechos} total={termino ? 1 : vida.total} />
          </div>
          <div className="cb-cam__texto" aria-live="assertive">
            <h3 className="is-grande">{t(empezo ? aviso.titulo : 'Así es la selfie')}</h3>
            {empezo ? <p>{t(aviso.detalle)}</p> : ASI_ES_LA_SELFIE.map((linea) => <p key={linea}>{t(linea)}</p>)}
            {!empezo ? (
              <button type="button" className="cl-btn cl-btn--compra" disabled={!c.lista} onClick={c.alEmpezar}>
                {t('Empezar')}
              </button>
            ) : termino ? (
              <div className="cb-cam__dos">
                <button type="button" className="cl-btn cl-btn--secundario" onClick={c.alRepetir}>
                  {t('Repetir')}
                </button>
                <button type="button" className="cl-btn cl-btn--compra" onClick={c.alUsar}>
                  {t('Usar esta')}
                </button>
              </div>
            ) : c.fallo ? (
              <button type="button" className="cl-btn cl-btn--compra" onClick={c.alRepetir}>
                {t('Intentar otra vez')}
              </button>
            ) : null}
          </div>
        </div>
        {c.salida && (
          <footer className="cb-cam__pie cb-cam__pie--texto">
            <button type="button" onClick={c.salida.alTocar}>
              {t(c.salida.texto)}
            </button>
          </footer>
        )}
      </>
    );
  }

  const frente = modo === 'frente';
  const [mensaje, detalle] = mensajeCedula({ frente, quieta, fallo: c.fallo, lista: c.sirve, sola: c.sola, encuadrada: c.encuadrada });
  const tono = c.fallo ? 'mal' : c.sola || c.encuadrada || (quieta && c.sirve) ? 'bien' : 'neutro';
  return (
    <>
      <Cabeza id={c.id} titulo={frente ? 'Frente de tu cédula' : 'Respaldo de tu cédula'} subtitulo={frente ? '1 de 2' : '2 de 2'} alCerrar={c.alCerrar} />
      <div className="cb-cam__vista">
        {!quieta && video}
        <div className={`cb-cam__marco cb-cam__marco--cedula is-${tono}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.foto ? <img src={c.foto} alt={t('Foto de tu cédula')} /> : c.lista && <Silueta frente={frente} />}
        </div>
        <div className="cb-cam__texto" aria-live="polite">
          <h3 className="is-grande">{t(mensaje)}</h3>
          <p>{t(c.aviso ?? detalle)}</p>
        </div>
      </div>
      <footer className="cb-cam__pie">
        {!quieta ? (
          <>
            <span>
              {c.salida?.fotos && (
                <button type="button" className="cb-cam__fotos" aria-label={t(c.salida.texto)} onClick={c.salida.alTocar}>
                  <Icono nombre="imagen" tam={24} />
                  {t('Fotos')}
                </button>
              )}
            </span>
            <button type="button" className={`cb-cam__disparo${c.encuadrada ? ' is-lista' : ''}`} aria-label={t('Tomar la foto')} disabled={!c.lista || c.sola} onClick={c.alTomar} />
            <span>{linterna}</span>
          </>
        ) : c.sirve ? null : (
          <>
            {c.sinRevisar && (
              <button type="button" className="cl-btn cl-btn--secundario" onClick={c.alRevisar}>
                {t('Revisar otra vez')}
              </button>
            )}
            <button type="button" className={`cl-btn ${c.fallo ? 'cl-btn--compra' : 'cl-btn--secundario'}`} onClick={c.alRepetir}>
              {t('Repetir la foto')}
            </button>
          </>
        )}
      </footer>
    </>
  );
}

const PARA_QUE = {
  foto: { texto: 'La usamos solo mientras tomas las fotos. Nunca grabamos sonido.', puntos: ['Van directo a la verificación, no a tu galería.', 'Puedes quitar el permiso en el navegador.'], negado: 'Para verificar tu identidad necesitas la cámara. Toca el candado junto a la dirección de la página, permite la cámara y vuelve a intentarlo.' },
  qr: { texto: 'La usamos solo para leer el QR del boleto. No tomamos fotos ni grabamos.', puntos: [], negado: 'Para escanear el QR, toca el candado junto a la dirección de la página y permite la cámara. También puedes escribir el código.' },
} as const;

/** Antes de pedir la cámara se dice para qué es; si el navegador la negó, cómo volver a permitirla. */
export function PermisoCamaraCelular({ id, negado, qr, salida, alPedir, alAhoraNo, alCerrar }: { id: string; negado: boolean; qr: boolean; salida?: { texto: string; alTocar: () => void } | undefined; alPedir: () => void; alAhoraNo: () => void; alCerrar: () => void }) {
  const { t } = useIdioma();
  const para = PARA_QUE[qr ? 'qr' : 'foto'];
  return (
    <div className="cb-permiso">
      <button type="button" className="cl-btn-icono" aria-label={t('Cerrar')} onClick={alCerrar}>
        <Icono nombre="cerrar" />
      </button>
      <span className={`cb-caja72${negado ? ' cb-caja72--gris is-tachada' : ''}`} aria-hidden="true">
        <Icono nombre="camara" tam={32} />
      </span>
      <h2 id={id}>{t(negado ? 'La cámara está desactivada' : 'Necesitamos tu cámara')}</h2>
      <p>{t(negado ? para.negado : para.texto)}</p>
      {!negado && para.puntos.length > 0 && (
        <ul>
          {para.puntos.map((x) => (
            <li key={x}>
              <Icono nombre="check" tam={20} />
              {t(x)}
            </li>
          ))}
        </ul>
      )}
      <div className="cb-botones">
        <button type="button" className="cl-btn" onClick={alPedir}>
          {t(negado ? 'Intentar de nuevo' : 'Continuar')}
        </button>
        {negado ? (
          salida && (
            <button type="button" className="cl-btn cl-btn--secundario" onClick={salida.alTocar}>
              {t(salida.texto)}
            </button>
          )
        ) : (
          <button type="button" className="cb-permiso__no" onClick={alAhoraNo}>
            {t('Ahora no')}
          </button>
        )}
      </div>
    </div>
  );
}

