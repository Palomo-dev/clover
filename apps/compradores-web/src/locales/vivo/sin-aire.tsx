'use client';

/** El mismo enlace cuando nadie está al aire: sale tal día, ya terminó, Clover lo cerró o no hay nada programado. */
import { useCallback, useState } from 'react';
import { fichaGrabacion, tituloEspera, type GrabacionVivo, type PaginaVivo, type Rifa } from '@clover/datos-compradores';
import { BotonIcono, Icono } from '@clover/ui-web';
import { useSesion } from '@/datos/proveedor';
import { Marco } from '@/locales';
import { useAhora, useMedia } from '@/locales/f1/comun';
import { useAviso, useCompartirEnlace } from '@/locales/f2/comunes';
import { VideoEnVivo } from '@/locales/sorteo/video-en-vivo';
import { HojaEntrar, type ParaQue } from './hojas';
import { FotoVivo, Quien, TarjetaPremio, VerLaRifa, rutaVivo, textoLegal } from './piezas';
import { useRecordarVivo } from './usar-en-vivo';

const TITULO = { terminado: 'El en vivo terminó', cortado: 'Clover cerró este en vivo', nada: 'No hay nadie en vivo' } as const;

function Anterior({ grabacion, pagina, ficha }: { grabacion: GrabacionVivo; pagina: PaginaVivo; ficha: Rifa | null }) {
  const [viendo, setViendo] = useState(false);
  const [seVe, setSeVe] = useState(false);
  const texto = fichaGrabacion(grabacion.fecha, grabacion.duracionSegundos);
  return (
    <section className="cv-anterior" aria-labelledby="cv-anterior">
      <h2 id="cv-anterior">El anterior</h2>
      <div className={`cv-anterior__video${viendo ? ' is-viendo' : ''}`}>
        {!seVe && <FotoVivo rifa={pagina.rifa} ficha={ficha} />}
        {viendo ? (
          <VideoEnVivo fuente={grabacion.video} silencio={false} alCambiar={setSeVe} className="cv-senal__video" etiqueta="Grabación del en vivo anterior" controles />
        ) : (
          <>
            <button type="button" className="cl-btn-icono cv-redondo" aria-label="Ver la grabación" onClick={() => setViendo(true)}>
              <Icono nombre="reproducir" tamano={24} />
            </button>
            <p>{texto}</p>
          </>
        )}
      </div>
    </section>
  );
}

export function SinAire({ pagina, estado, ficha }: { pagina: PaginaVivo; estado: 'terminado' | 'cortado' | 'nada'; ficha: Rifa | null }) {
  const { rifa, rifador, mio, programadoPara, anterior } = pagina;
  const ruta = rutaVivo(rifa.id);
  const { comprador } = useSesion();
  const ahora = useAhora(30_000);
  const celular = useMedia('(max-width: 767px)');
  const recordar = useRecordarVivo(rifa.id, mio?.recordar ?? false);
  const [entrar, setEntrar] = useState<ParaQue | null>(null);
  const cerrar = useCallback(() => setEntrar(null), []);
  const { mostrar, aviso } = useAviso();
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir este en vivo',
    nombre: rifa.nombre,
    apoyo: `En vivo con ${rifador.nombre}`,
    ruta,
    texto: `${rifa.nombre}, en vivo con ${rifador.nombre} en Clover:`,
  });
  const alRecordar = async () => {
    if (!comprador) return setEntrar('recordar');
    const fallo = await recordar.alternar();
    if (fallo) mostrar(fallo, 'alerta');
  };
  return (
    <Marco
      activa="rifas"
      {...(celular ? { sinPestanas: true } : {})}
      celular={{ titulo: 'En vivo', atras: `/rifas/${encodeURIComponent(rifa.id)}`, acciones: <BotonIcono icono="compartir" etiqueta="Compartir este en vivo" onClick={() => void compartir()} /> }}
    >
      <div className="cw-pagina">
        <div className={`cw-contenedor cv-espera${anterior ? '' : ' is-solo'}`}>
          <section className="cv-espera__bloque">
            <Quien rifador={rifador} />
            <h1>{programadoPara ? tituloEspera(programadoPara, ahora) : TITULO[estado]}</h1>
            <p translate="no">{rifa.nombre}</p>
            {programadoPara && !mio?.esMio && (
              <button type="button" className="cl-btn cl-btn--compra cl-btn--bloque" aria-pressed={recordar.activo} disabled={recordar.ocupado} onClick={() => void alRecordar()}>
                <Icono nombre={recordar.activo ? 'check' : 'notificaciones'} tamano={20} />
                {recordar.activo ? 'Te lo recordamos' : 'Recordarme'}
              </button>
            )}
            <button type="button" className="cl-btn cl-btn--secundario cw-solo-escritorio" onClick={() => void compartir()}>
              <Icono nombre="compartir" tamano={20} />
              Compartir
            </button>
          </section>
          {anterior && <Anterior grabacion={anterior} pagina={pagina} ficha={ficha} />}
          <TarjetaPremio rifa={rifa} ficha={ficha}>
            <VerLaRifa rifaId={rifa.id} principal={!programadoPara || Boolean(mio?.esMio)} />
          </TarjetaPremio>
          <p className="cv-legal">{textoLegal(ficha)}</p>
        </div>
      </div>
      {dialogo}
      {aviso}
      <HojaEntrar para={entrar} volver={ruta} alCerrar={cerrar} />
    </Marco>
  );
}
