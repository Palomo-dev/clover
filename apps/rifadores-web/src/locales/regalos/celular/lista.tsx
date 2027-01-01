'use client';

/** Regalos de una rifa en celular, igual que la app (`app/rifa/[id]/regalos/index.tsx`). Los datos llegan de `../lista`. */
import Link from 'next/link';
import type { RegalosDeRifa, Rifa, RondaRegalo } from '@clover/datos-rifadores';
import { Aviso, Bloque, Boton, Etiqueta, Icono, useIdioma } from '@clover/ui-web';
import { TituloApp } from '@/locales/f6/celular/entrega';
import { MarcoRifaApp } from '@/locales/f6/celular/marco-rifa';
import { DockApp, EstadoApp, FilaApp, GrupoApp, SeccionApp, sinCorte } from '@/locales/f6/celular/piezas';
import { rutasDeRifa } from '@/locales/kit';
import { rutaRegalo, rutaRegalos } from '../comun';
import { separar } from '../lista';
import { diaYHora, personas, soloDia } from '../logica';
import { Caja52, ComoFuncionaApp, DosCifrasApp, NotaRegaloApp, RondasApp } from './comun';
import { etiquetaRonda } from './logica';

export function ListaRegalosCelular({ rifa, de, balance }: { rifa: Rifa; de: RegalosDeRifa; /** Solo con las ventas cerradas. */ balance: { personas: number; aTiempo: number } | null }) {
  const { t } = useIdioma();
  const codigo = de.impedimento?.codigo;
  const cerradas = codigo === 'RIFA_NO_EN_VENTA';
  const nuevo = `${rutaRegalos(rifa.id)}/nuevo`;
  const marco = { rifa, tono: null, titulo: '', propio: true, aire: 24 } as const;

  if (codigo === 'REGALO_SIN_COMPRADORES')
    return (
      <MarcoRifaApp {...marco}>
        <EstadoApp nivel={1} icono="perfil" titulo="Primero necesitas compradores" texto="Cuando alguien compre, podrás hacerle un regalo." acciones={<Boton variante="compra" icono="compartir" href={rutasDeRifa(rifa).compartir} comoEnlace={Link}>{t('Compartir la rifa')}</Boton>} />
      </MarcoRifaApp>
    );
  if (!de.rondas.length)
    return (
      <MarcoRifaApp {...marco}>
        <EstadoApp
          nivel={1}
          icono="regalo"
          titulo={cerradas ? 'Esta rifa no tuvo regalos' : 'Regala algo a quienes te compran'}
          texto={de.impedimento?.mensaje ?? 'Dinero, un bono o un producto. Tú decides cuánto y cuándo; el sistema elige al azar.'}
          {...(de.puedeCrear ? { acciones: <Boton variante="compra" href={nuevo} comoEnlace={Link}>{t('Crear un regalo')}</Boton> } : {})}
        />
      </MarcoRifaApp>
    );

  const [proximo, siguen, anteriores] = separar(de.rondas);
  return (
    <MarcoRifaApp {...marco}>
      <TituloApp detalle={cerradas ? 'Las ventas cerraron. Ya no se pueden crear más.' : 'Sorpresas para quienes ya compraron.'}>Regalos</TituloApp>
      {proximo ? <Proximo r={proximo} rifa={rifa.id} /> : null}
      {siguen.length ? (
        <SeccionApp arriba={0} titulo="Los que siguen">
          <Rondas rondas={siguen} rifa={rifa.id} fecha={diaYHora} />
        </SeccionApp>
      ) : null}
      {balance ? <DosCifrasApp pares={[{ rotulo: 'Recibieron algo', valor: String(balance.personas) }, { rotulo: 'A tiempo', valor: `${balance.aTiempo} de ${balance.personas}` }]} /> : null}
      {codigo && !cerradas ? (
        <div className="rwa-junto">
          <RondasApp de={de} />
          <Aviso tono={codigo === 'REGALO_ATRASADO' ? 'alerta' : 'info'} icono={codigo === 'REGALO_ATRASADO' ? 'alerta' : 'info'}>
            {t(
              codigo === 'REGALOS_LIMITE'
                ? `Ya hiciste las ${de.maximo} rondas de esta rifa. En la próxima puedes hacer otras ${de.maximo}.`
                : codigo === 'REGALO_ATRASADO'
                  ? 'Tienes un regalo sin entregar. Cuando subas la prueba, podrás crear otro.'
                  : (de.impedimento?.mensaje ?? ''),
            )}
          </Aviso>
        </div>
      ) : null}
      {anteriores.length || de.puedeCrear ? (
        <SeccionApp arriba={0} {...(cerradas || !anteriores.length ? {} : { titulo: 'Rondas anteriores' })}>
          {anteriores.length ? <Rondas rondas={anteriores} rifa={rifa.id} fecha={soloDia} /> : null}
          {de.puedeCrear ? <RondasApp de={de} /> : null}
        </SeccionApp>
      ) : null}
      {de.puedeCrear ? (
        <SeccionApp arriba={0} titulo="Cómo funciona">
          <ComoFuncionaApp />
        </SeccionApp>
      ) : null}
      <NotaRegaloApp />
      {de.puedeCrear ? (
        <DockApp>
          <Boton variante="compra" icono="mas" href={nuevo} comoEnlace={Link}>{t('Nuevo regalo')}</Boton>
        </DockApp>
      ) : null}
    </MarcoRifaApp>
  );
}

function Rondas({ rondas, rifa, fecha }: { rondas: readonly RondaRegalo[]; rifa: string; fecha: (iso: string) => string }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-sinflecha">
      <GrupoApp>
        {rondas.map((r, i) => {
          const e = etiquetaRonda(r);
          return <FilaApp key={`${r.codigo}-${i}`} icono="regalo" titulo={r.nombre} detalle={`${sinCorte(r.que)} · ${fecha(r.elegirEn)}`} derecha={<Etiqueta tono={e.tono}>{t(e.texto)}</Etiqueta>} href={rutaRegalo(rifa, r.codigo)} />;
        })}
      </GrupoApp>
    </div>
  );
}

function Proximo({ r, rifa }: { r: RondaRegalo; rifa: string }) {
  const { t } = useIdioma();
  return (
    <Link className="rwa-proximo" href={rutaRegalo(rifa, r.codigo)}>
      <Bloque tono="pino" className="rwa-bloque rwa-bloque--4">
        <span className="rwa-entre rwa-regalo__alto">
          <Caja52 />
          <Icono nombre="adelante" tamano={24} />
        </span>
        <p className="rwa-pief is-menta">{t(r.estado === 'programado' ? 'Próximo regalo' : 'Eligiendo ahora')}</p>
        <p className="rwa-h1">{sinCorte(r.que)}</p>
        <p className="rwa-fuerte is-menta">{t(diaYHora(r.elegirEn))}</p>
        {r.participan ? <p className="rwa-fuerte is-menta">{t(`Participan ${personas(r.participan)}`)}</p> : null}
      </Bloque>
    </Link>
  );
}
