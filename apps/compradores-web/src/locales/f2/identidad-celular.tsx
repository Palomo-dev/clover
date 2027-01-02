'use client';

/**
 * C13 · La identidad de quien ganó, en celular como en la app: las tres fotos en una lista, la autorización, el envío
 * y su resultado. Las fotos, la cámara y el envío los lleva la página (`premio/identidad/page.tsx`).
 */
import Link from 'next/link';
import type { NombreIcono } from '@clover/tokens/iconos';
import { fecha, hora, identidadEnPersona, type Comprador, type EstadoPaso, type FalloFoto, type Reclamo } from '@clover/datos-compradores';
import { Casilla, Logo, useIdioma } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { Icono } from '@/locales';
import { AvisoCelular, Columna, DockCelular, EnlaceCelular, HojaCelular, ListaDatos, MensajeCelular, TituloGrande } from './celular';
import { conPunto } from './formato';

export type Captura = 'frente' | 'respaldo' | 'selfie';

const FILAS: readonly { id: Captura; icono: NombreIcono; titulo: string; texto: string; boton: string; falta: string }[] = [
  { id: 'frente', icono: 'cedula', titulo: 'Cédula, frente', texto: 'Con buena luz', boton: 'Tomar foto', falta: 'frente de la cédula' },
  { id: 'respaldo', icono: 'cedula', titulo: 'Cédula, respaldo', texto: 'Sin reflejos', boton: 'Tomar foto', falta: 'respaldo de la cédula' },
  { id: 'selfie', icono: 'prueba-vida', titulo: 'Selfie con prueba de vida', texto: 'Sin gafas ni gorra', boton: 'Empezar', falta: 'selfie' },
];
const NOMBRE_FOTO: Record<Captura, string> = { frente: 'el frente', respaldo: 'el respaldo', selfie: 'la selfie' };
const enumerar = (x: readonly string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} y ${x.at(-1)}` : (x[0] ?? ''));

/** «Faltan: selfie y autorización.», o nada si ya está todo. */
export function textoFaltan(lista: (c: Captura) => boolean, autoriza: boolean): string {
  const faltan = [...FILAS.filter((f) => !lista(f.id)).map((f) => f.falta), ...(autoriza ? [] : ['autorización'])];
  return faltan.length === 0 ? '' : `${faltan.length === 1 ? 'Falta' : 'Faltan'}: ${enumerar(faltan)}.`;
}

export interface ControlIdentidad {
  /** Está mandando las fotos, o pidiendo hacerlo en persona. */
  ocupada: 'fotos' | 'persona' | null;
  enviadasEn: Date | null;
  fallo: FalloFoto | null;
  /** Las fotos que toca tomar otra vez después de un rechazo. */
  aRepetir: readonly Captura[];
  /** Después del rechazo ya tocó «Repetir»: vuelve la lista de fotos. */
  corrigiendo: boolean;
  alCorregir: () => void;
  imagen: (c: Captura) => string | undefined;
  lista: (c: Captura) => boolean;
  /** Abre la cámara; la selfie, solo después de autorizar. */
  alTomar: (c: Captura) => void;
  alRepetir: (c: Captura) => void;
  alEnviar: () => void;
  autorizacion: string;
  autoriza: boolean;
  alAutorizar: (si: boolean) => void;
  persona: boolean;
  alPersona: (abierta: boolean) => void;
  falloPersona: boolean;
  alPedirPersona: () => void;
  pideAutorizar: boolean;
  alPideAutorizar: (abierta: boolean) => void;
  alAutorizarYSeguir: () => void;
  guardado: string;
  base: string;
  reclamarDatos: string;
}

export function IdentidadCelular({ reclamo, estado, numero, comprador, rifador, control: c }: { reclamo: Reclamo; estado: EstadoPaso; numero: string; comprador: Comprador | null; rifador: string; control: ControlIdentidad }) {
  const { t } = useIdioma();

  if (c.ocupada)
    return (
      <div className="cb-enviando" role="status">
        <Logo variante="simbolo_mono_negro" alto={72} alt="" />
        {c.ocupada === 'fotos' ? (
          <TituloGrande nivel={2} detalle="Comparamos tu selfie con la foto de tu cédula. Toma unos segundos: no cierres esta página.">
            Mirando que seas tú
          </TituloGrande>
        ) : (
          <TituloGrande nivel={2}>Un momento…</TituloGrande>
        )}
      </div>
    );

  if (estado === 'en_revision' || estado === 'hecho') {
    const aprobada = estado === 'hecho';
    const enPersona = aprobada ? identidadEnPersona(reclamo) : undefined;
    const presencial = enPersona !== undefined;
    return (
      <Columna className="cb-sinpie cb-sindock">
        <MensajeCelular
          icono={aprobada ? 'verificado' : 'reloj'}
          titulo={presencial ? 'Te verificas en persona' : aprobada ? 'Sí, eres tú' : 'Recibimos tus fotos'}
          texto={
            presencial
              ? `El día de la entrega muestras tu cédula original. ${conPunto(`Ya puedes acordarla con ${rifador}`)}`
              : aprobada
                ? `Tu identidad quedó verificada. ${conPunto(`Ya puedes acordar la entrega con ${rifador}`)}`
                : `Las revisamos en menos de 24 horas. Te avisamos por notificación${comprador ? ` y a ${comprador.correo}` : ''}.`
          }
          acciones={
            <>
              <Link className="cl-btn" href={aprobada ? `${c.base}/entrega` : c.base}>
                {t(aprobada ? 'Coordinar la entrega' : 'Volver a mi premio')}
              </Link>
              {enPersona?.enlace && (
                <button type="button" className="cl-btn cl-btn--secundario" onClick={c.alCorregir}>
                  {t(enPersona.enlace)}
                </button>
              )}
            </>
          }
        />
        {!aprobada && c.enviadasEn && <ListaDatos filas={[['Enviadas el', `${fecha(c.enviadasEn)} · ${hora(c.enviadasEn)}`]]} />}
      </Columna>
    );
  }

  const fallo = c.fallo && (c.fallo.motivo === 'conexion' ? 'No pudimos enviarlo. Revisa tu conexión e intenta de nuevo. Tus fotos siguen aquí.' : `${conPunto(c.fallo.titulo)} ${c.fallo.texto}`.trim());
  const enPersona = (
    <HojaCelular
      abierta={c.persona}
      alCerrar={() => c.alPersona(false)}
      titulo="También en persona"
      acciones={
        <>
          <button type="button" className="cl-btn" onClick={c.alPedirPersona}>
            {t('Verificarme en persona')}
          </button>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={() => c.alPersona(false)}>
            {t('Volver')}
          </button>
        </>
      }
    >
      <p>{t(`Si prefieres no autorizar el uso de tus datos biométricos, muestras tu cédula original a ${conPunto(`${rifador} el día de la entrega`)} Coordinarla puede tardar un poco más.`)}</p>
      {c.falloPersona && (
        <AvisoCelular tono="alerta" icono="alerta">
          No pudimos guardarlo. Revisa tu conexión e intenta de nuevo.
        </AvisoCelular>
      )}
    </HojaCelular>
  );

  if (estado === 'rechazado' && !c.corrigiendo)
    return (
      <Columna className="cb-sinpie cb-sindock">
        <MensajeCelular
          icono="camara"
          tono="gris"
          titulo="No pudimos confirmar que eres tú"
          texto={`${conPunto(reclamo.rechazo?.motivo ?? 'Las fotos no nos alcanzaron')} ${c.aRepetir.length < FILAS.length ? `Repite solo ${enumerar(c.aRepetir.map((x) => NOMBRE_FOTO[x]))}; lo demás quedó guardado.` : 'Toma las fotos otra vez, con buena luz.'}`}
          acciones={
            <>
              <button type="button" className="cl-btn" onClick={c.alCorregir}>
                {t(c.aRepetir.length === 1 ? 'Repetir la foto' : 'Repetir las fotos')}
              </button>
              <button type="button" className="cl-btn cl-btn--secundario" aria-haspopup="dialog" onClick={() => c.alPersona(true)}>
                {t('Prefiero hacerlo en persona')}
              </button>
            </>
          }
        >
          {fallo && (
            <AvisoCelular tono="alerta" icono="alerta">
              {fallo}
            </AvisoCelular>
          )}
        </MensajeCelular>
        <p className="cb-pie">{t(reclamo.rechazo?.contactoPersona ? 'Alguien del equipo de Clover te escribe para ayudarte.' : 'Si vuelve a fallar, alguien del equipo de Clover te escribe para ayudarte.')}</p>
        {enPersona}
      </Columna>
    );

  const siguiente = FILAS.find((f) => !c.lista(f.id));
  const faltan = textoFaltan(c.lista, c.autoriza);
  return (
    <>
      <Columna className="cb-sinpie">
        <TituloGrande nivel={2} detalle="Toma menos de 2 minutos. Revisamos en menos de 24 horas.">
          Dos fotos de tu cédula y una selfie
        </TituloGrande>

        <div className="cb-capturas">
          {fallo && (
            <AvisoCelular tono="alerta" icono="alerta">
              {fallo}
            </AvisoCelular>
          )}
          <ul className="ca-grupo" aria-label={t('Tus fotos')}>
            {FILAS.map((f) => {
              const lista = c.lista(f.id);
              const mala = estado === 'rechazado' && !lista;
              const imagen = c.imagen(f.id);
              return (
                <li key={f.id}>
                  <div className={`cb-captura${mala ? ' is-mala' : ''}`}>
                    {imagen ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imagen} alt="" />
                    ) : (
                      <span className="cb-captura__icono">
                        <Icono nombre={f.icono} tam={20} />
                      </span>
                    )}
                    <div>
                      <b>{t(f.titulo)}</b>
                      <small>
                        {(lista || mala) && <Icono nombre={lista ? 'check' : 'alerta'} tam={16} />}
                        {t(lista ? 'Lista' : mala ? 'Tómala de nuevo' : f.texto)}
                      </small>
                    </div>
                    {lista ? (
                      <EnlaceCelular alTocar={() => c.alRepetir(f.id)} etiqueta={`Repetir: ${f.titulo}`}>
                        Repetir
                      </EnlaceCelular>
                    ) : (
                      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-label={t(`${f.boton}: ${f.titulo}`)} onClick={() => c.alTomar(f.id)}>
                        {t(f.boton)}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="cb-pie">{t('Usa tu cédula original y que se vean las cuatro esquinas: no sirven fotocopias ni fotos de otra pantalla.')}</p>
        </div>

        {comprador && (
          <div className="cb-titular">
            <ListaDatos
              filas={[
                ['Boleto', numero],
                ['A nombre de', `${comprador.nombre} ${comprador.apellido}`],
                ...(comprador.documentoTerminaEn ? [['Documento', `C.C. terminada en ${comprador.documentoTerminaEn}`] as const] : []),
              ]}
            />
            <p className="cb-pie">{t('Tu cédula debe coincidir con estos datos.')}</p>
            <EnlaceCelular href={c.reclamarDatos}>No coincide</EnlaceCelular>
          </div>
        )}

        <div className="cb-autoriza">
          <Casilla marcada={c.autoriza} alCambiar={c.alAutorizar}>
            {t(c.autorizacion)}
          </Casilla>
          <EnlaceDocumento className="ca-enlace" ejemplo="/ejemplo/tratamiento-de-datos.pdf" api="/legales/politica-datos.pdf">
            {t('Leer la política de datos')}
          </EnlaceDocumento>
          <EnlaceCelular alTocar={() => c.alPersona(true)}>Prefiero verificarme en persona</EnlaceCelular>
        </div>

        <p className="cb-pie">{t(c.guardado)}</p>
      </Columna>

      <DockCelular {...(faltan ? { nota: t(faltan) } : {})}>
        {siguiente ? (
          <button type="button" className="cl-btn cl-btn--compra" onClick={() => c.alTomar(siguiente.id)}>
            {t(siguiente.id === 'frente' ? 'Tomar las fotos' : 'Seguir con las fotos')}
          </button>
        ) : (
          <button type="button" className="cl-btn cl-btn--compra" disabled={faltan !== ''} onClick={c.alEnviar}>
            {t('Enviar')}
          </button>
        )}
      </DockCelular>
      {enPersona}
      <HojaCelular
        abierta={c.pideAutorizar}
        alCerrar={() => c.alPideAutorizar(false)}
        titulo="Antes de mirar tu rostro"
        acciones={
          <>
            <button type="button" className="cl-btn" onClick={c.alAutorizarYSeguir}>
              {t('Autorizar y seguir')}
            </button>
            <button
              type="button"
              className="cl-btn cl-btn--secundario"
              onClick={() => {
                c.alPideAutorizar(false);
                c.alPersona(true);
              }}
            >
              {t('Prefiero en persona')}
            </button>
          </>
        }
      >
        <p>{t(c.autorizacion)}</p>
      </HojaCelular>
    </>
  );
}
