'use client';

/** «En vivo ahora» y «Próximos» en Rifas, y la entrada en la ficha. Acompañan: si no hay nada o no cargan, no se ven. */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { diaConSemana, hora12, miles, tituloEspera, type ListaVivos, type VivoProximo } from '@clover/datos-compradores';
import { Avatar, Icono, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';
import { useAhora, useMedia } from '@/locales/f1/comun';
import { useAviso } from '@/locales/f2/comunes';
import { HojaEntrar } from './hojas';
import { ChipVivo, FotoVivo, rutaVivo } from './piezas';
import { useCadaTanto, useRecordarVivo } from './usar-en-vivo';

const REFRESCO_MS = 30_000;

/** La lista no trae la categoría: solo si no hay foto se pide la ficha, para poner su dibujo. */
function Foto({ rifa }: { rifa: { id: string; foto?: string } }) {
  const ficha = useConsulta((r) => r.rifa(rifa.id), [rifa.id], { activa: !rifa.foto });
  return <FotoVivo rifa={rifa} ficha={ficha.datos?.rifa ?? null} chica />;
}

function Proximo({ vivo, alPedirCuenta, alFallar }: { vivo: VivoProximo; alPedirCuenta: (rifaId: string) => void; alFallar: (motivo: string) => void }) {
  const { t } = useIdioma();
  const { comprador } = useSesion();
  const recordar = useRecordarVivo(vivo.rifa.id, vivo.recordar ?? false);
  const dia = t(diaConSemana(vivo.programadoPara));
  const celular = useMedia('(max-width: 767px)');
  const alRecordar = async () => {
    if (!comprador) return alPedirCuenta(vivo.rifa.id);
    const fallo = await recordar.alternar();
    if (fallo) alFallar(fallo);
  };
  // En celular, como en la app: la fila entera abre el en vivo y el recordatorio va debajo, con su campana.
  if (celular)
    return (
      <li>
        <Link href={rutaVivo(vivo.rifa.id)}>
          <Avatar nombre={vivo.rifador.nombre} rifador decorativo {...(vivo.rifador.foto ? { imagen: vivo.rifador.foto } : {})} />
          <span>
            <b translate="no">{vivo.rifa.nombre}</b>
            <time dateTime={vivo.programadoPara}>{`${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${t(hora12(vivo.programadoPara))}`}</time>
          </span>
          <Icono nombre="adelante" tamano={20} />
        </Link>
        <button type="button" className={`cl-btn cl-btn--${recordar.activo ? 'suave' : 'secundario'} cl-btn--compacto`} aria-pressed={recordar.activo} disabled={recordar.ocupado} onClick={() => void alRecordar()}>
          <Icono nombre={recordar.activo ? 'check' : 'notificaciones'} tamano={20} />
          {t(recordar.activo ? 'Te lo recordamos' : 'Recordarme')}
          <span className="cl-oculto">: {vivo.rifa.nombre}</span>
        </button>
      </li>
    );
  return (
    <li>
      <Avatar nombre={vivo.rifador.nombre} rifador decorativo {...(vivo.rifador.foto ? { imagen: vivo.rifador.foto } : {})} />
      <Link href={rutaVivo(vivo.rifa.id)}>
        <b translate="no">{vivo.rifa.nombre}</b>
        <time dateTime={vivo.programadoPara}>{`${dia.charAt(0).toUpperCase()}${dia.slice(1)}, ${t(hora12(vivo.programadoPara))}`}</time>
      </Link>
      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-pressed={recordar.activo} disabled={recordar.ocupado} onClick={() => void alRecordar()}>
        {t(recordar.activo ? 'Te lo recordamos' : 'Recordarme')}
        <span className="cl-oculto">: {vivo.rifa.nombre}</span>
      </button>
    </li>
  );
}

export function EnVivoEnRifas() {
  const { t } = useIdioma();
  const { mostrar, aviso } = useAviso();
  const [entrar, setEntrar] = useState<string | null>(null);
  const cerrar = useCallback(() => setEntrar(null), []);
  const { comprador, cargando } = useSesion();
  const consulta = useConsulta((r) => r.enVivos(), [comprador?.id], { activa: !cargando });
  const [nueva, setNueva] = useState<ListaVivos | null>(null);
  useCadaTanto(
    async () => {
      try {
        setNueva(await obtenerRepositorio().enVivos());
      } catch {
        /* se queda lo último que se supo */
      }
    },
    REFRESCO_MS,
    consulta.estado !== 'cargando',
  );
  const lista = nueva ?? consulta.datos;
  if (!lista) return null;
  return (
    <>
      {lista.ahora.length > 0 && (
        <section className="cv-lista" aria-labelledby="cv-ahora">
          <h2 id="cv-ahora">{t('En vivo ahora')}</h2>
          <ul className="cv-lista__ahora">
            {lista.ahora.map((v) => (
              <li key={v.rifa.id}>
                <Link href={rutaVivo(v.rifa.id)}>
                  <Foto rifa={v.rifa} />
                  <ChipVivo>{t('En vivo')}</ChipVivo>
                  <span className="cv-lista__texto">
                    <b translate="no">{v.rifador.nombre}</b>
                    <span translate="no">{v.rifa.nombre}</span>
                    <span>{t(`${miles(v.conectados)} viendo`)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lista.proximos.length > 0 && (
        <section className="cv-lista" aria-labelledby="cv-proximos">
          <h2 id="cv-proximos">{t('Próximos')}</h2>
          <ul className="cv-lista__proximos">
            {lista.proximos.map((v) => (
              <Proximo key={v.rifa.id} vivo={v} alPedirCuenta={setEntrar} alFallar={(motivo) => mostrar(motivo, 'alerta')} />
            ))}
          </ul>
        </section>
      )}
      {aviso}
      <HojaEntrar para={entrar ? 'recordar' : null} volver={entrar ? rutaVivo(entrar) : '/rifas'} alCerrar={cerrar} />
    </>
  );
}

/** En la ficha: «En vivo ahora» o «Sale en vivo el sábado a las 7:00 p. m.». */
export function EntradaEnVivo({ rifaId }: { rifaId: string }) {
  const { t } = useIdioma();
  const ahora = useAhora(30_000);
  const { datos } = useConsulta((r) => r.enVivo(rifaId), [rifaId]);
  if (!datos || (!datos.ahora.enVivo && !datos.programadoPara)) return null;
  const alAire = datos.ahora.enVivo;
  return (
    <Link className="cv-entrada" href={rutaVivo(rifaId)}>
      {alAire ? <span className="cv-entrada__punto" aria-hidden="true" /> : <Icono nombre="reloj" tamano={20} />}
      <span>{t(alAire ? 'En vivo ahora' : tituloEspera(datos.programadoPara ?? '', ahora))}</span>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}
