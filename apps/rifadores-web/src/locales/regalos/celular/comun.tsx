'use client';

/** Regalos en celular · lo que comparten la lista, el formulario y el detalle, igual que `src/pantallas/regalos/comun.tsx` de la app. */
import { useState, type ReactNode } from 'react';
import { formatearFecha, type RegalosDeRifa } from '@clover/datos-rifadores';
import { Calendario, Campo, Entrada, Icono, useIdioma } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { fechaDeTexto, normalizarFecha } from '@/locales/campo-fecha';
import { FilaApp, GrupoApp, HojaApp, TarjetaApp } from '@/locales/f6/celular/piezas';
import { normalizarHora } from '@/locales/f6/proponer-fecha';

export function NotaRegaloApp({ children = 'Un regalo no es el premio de la rifa ni lo reemplaza. Lo pagas tú, directo a quien gane.' }: { children?: string }) {
  const { t } = useIdioma();
  return <p className="rwa-pie is-2">{t(children)}</p>;
}

export function FalloApp({ children }: { children: string }) {
  const { t } = useIdioma();
  return <p className="rwa-pie is-alerta" role="alert">{t(children)}</p>;
}

/** Rondas de esta rifa: 2 de 5. */
export function RondasApp({ de }: { de: Pick<RegalosDeRifa, 'usadas' | 'maximo'> }) {
  const { t } = useIdioma();
  return (
    <TarjetaApp>
      <p className="rwa-entre rwa-h3">
        <span>{t('Rondas de esta rifa')}</span>
        <span>{t(`${de.usadas} de ${de.maximo}`)}</span>
      </p>
      <span className="rwa-rondas" aria-hidden="true">
        {Array.from({ length: de.maximo }, (_, i) => (
          <i key={i} className={i < de.usadas ? 'is-hecho' : undefined} />
        ))}
      </span>
    </TarjetaApp>
  );
}

export function ComoFuncionaApp() {
  return (
    <GrupoApp>
      <FilaApp icono="perfil" titulo="Una oportunidad por persona" detalle="No importa cuántos boletos tenga" />
      <FilaApp icono="azar" titulo="Elige el sistema, no tú" detalle="Queda una prueba que cualquiera revisa" />
      <FilaApp icono="camara" titulo="Subes la prueba en 3 días" detalle="Foto, video o comprobante" />
    </GrupoApp>
  );
}

/** Dos cifras una al lado de la otra. */
export function DosCifrasApp({ pares }: { pares: readonly { rotulo: string; valor: string }[] }) {
  const { t } = useIdioma();
  return (
    <dl className="rwa-dos">
      {pares.map((p) => (
        <div key={p.rotulo} className="rwa-tarjeta">
          <dt className="rwa-pief">{t(p.rotulo)}</dt>
          <dd className="rwa-h1">{t(p.valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Bloque ámbar: algo pide atención. */
export const AvisoApp = ({ children, rol }: { children: ReactNode; rol?: 'status' | 'alert' }) => <section className="rwa-ambar" {...(rol ? { role: rol } : {})}>{children}</section>;

/** La caja de 52 de los bloques, en Trébol o en negro. */
export const Caja52 = ({ nombre = 'regalo', tono = 'trebol' }: { nombre?: NombreIcono; tono?: 'trebol' | 'tinta' }) => <span className={`rwa-caja52${tono === 'tinta' ? ' is-tinta' : ''}`} aria-hidden="true"><Icono nombre={nombre} tamano={24} /></span>;

/** Fecha escrita, o elegida en la hoja del calendario. Entrega `AAAA-MM-DD`, o vacío si está a medias. */
export function CampoFechaApp({ valor, alCambiar, minimo, maximo, ayuda, error }: { valor: string; alCambiar: (fecha: string) => void; minimo?: string; maximo?: string; ayuda?: string; error?: string | undefined }) {
  const { t } = useIdioma();
  const [texto, setTexto] = useState(valor ? formatearFecha(valor) : '');
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Campo etiqueta={t('Fecha')} {...(ayuda && !error ? { ayuda: t(ayuda) } : {})} {...(error ? { error: t(error) } : {})}>
        <Entrada
          valor={texto}
          inputMode="numeric"
          placeholder="DD/MM/AAAA"
          autoComplete="off"
          alCambiar={(x) => {
            const n = normalizarFecha(x);
            setTexto(n);
            alCambiar(fechaDeTexto(n));
          }}
          final={
            <button type="button" className="rw-entrada-boton" aria-label={t('Abrir el calendario')} onClick={() => setAbierto(true)}>
              <Icono nombre="fecha" tamano={20} />
            </button>
          }
        />
      </Campo>
      {abierto ? (
        <HojaApp titulo={t('Fecha')} alCerrar={() => setAbierto(false)}>
          <div className="rwa-calendario">
            <Calendario
              etiqueta={t('Fecha')}
              {...(valor ? { valor } : {})}
              {...(minimo ? { minimo } : {})}
              {...(maximo ? { maximo } : {})}
              alElegir={(f) => {
                setTexto(formatearFecha(f));
                alCambiar(f);
                setAbierto(false);
              }}
            />
          </div>
        </HojaApp>
      ) : null}
    </>
  );
}

export function CampoHoraApp({ valor, alCambiar }: { valor: string; alCambiar: (v: string) => void }) {
  const { t } = useIdioma();
  return (
    <Campo etiqueta={t('Hora')}>
      <Entrada valor={valor} inputMode="numeric" placeholder="HH:MM" autoComplete="off" iconoFinal="reloj" alCambiar={(x) => alCambiar(normalizarHora(x))} />
    </Campo>
  );
}
