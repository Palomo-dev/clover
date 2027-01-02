'use client';

/**
 * El en vivo mientras alguien está al aire. En el celular el video llena la pantalla y lo demás va encima; en el computador,
 * el video a la izquierda y los comentarios a la derecha.
 */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { fecha, miles, nombreLoteria, type PaginaVivo, type PulsoAlAire, type Rifa } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { EnlaceDeVuelta } from '@/datos/camino';
import { useConsulta } from '@/datos/consulta';
import { obtenerRepositorio, useSesion } from '@/datos/proveedor';
import { Marco } from '@/locales';
import { useMedia } from '@/locales/f1/comun';
import { useAviso, useCompartirEnlace } from '@/locales/f2/comunes';
import { VideoEnVivo, usePresencia } from '@/locales/sorteo/video-en-vivo';
import { CampoComentario, ListaComentarios, PreguntaFijada } from './comentarios';
import { ElegirBoleto } from './elegir';
import { HojaEntrar, HojaReportar, type ParaQue } from './hojas';
import { IconoCorazon } from './iconos';
import { ChipViendo, ChipVivo, FotoVivo, Quien, TarjetaPremio, rutaVivo, textoLegal, useHoja, useMotivoSinCompra, useSinDesplazar } from './piezas';
import { motivoDe, presenciaVivo, type useEnVivo } from './usar-en-vivo';

/** La señal. Hasta que se ve de verdad, y mientras vuelve, va la foto del premio: nunca un cuadro negro. */
function Senal({ ahora, ficha, pagina, silencio }: { ahora: PulsoAlAire; ficha: Rifa | null; pagina: PaginaVivo; silencio: boolean }) {
  const [seVe, setSeVe] = useState(false);
  const [vertical, setVertical] = useState(true);
  const volviendo = ahora.estado === 'reconectando';
  const montado = Boolean(ahora.video) && (ahora.llegaVideo || volviendo);
  usePresencia(pagina.rifa.id, montado, presenciaVivo, ahora.unoDe);
  return (
    <div className={`cv-senal${vertical ? '' : ' is-horizontal'}`}>
      {montado && ahora.video && <VideoEnVivo fuente={ahora.video} respaldo={ahora.videoRespaldo} propio={ahora.videoPropio} sinSenal={ahora.sinSenal} silencio={silencio} alCambiar={setSeVe} alMedir={setVertical} className="cv-senal__video" etiqueta={`En vivo de ${pagina.rifador.nombre}`} />}
      {(!seVe || !ahora.llegaVideo || volviendo) && (
        <div className="cv-senal__tapa">
          <FotoVivo rifa={pagina.rifa} ficha={ficha} />
          <p role="status">{volviendo ? 'Reconectando…' : 'Ya casi empieza'}</p>
        </div>
      )}
    </div>
  );
}

export function AlAire({ vivo, pagina, ahora, ficha }: { vivo: ReturnType<typeof useEnVivo>; pagina: PaginaVivo; ahora: PulsoAlAire; ficha: Rifa | null }) {
  const { rifador, mio } = pagina;
  const rifa = { ...pagina.rifa, disponibles: ahora.disponibles, vendidos: ahora.vendidos, enVenta: ahora.enVenta ?? pagina.rifa.enVenta };
  const ruta = rutaVivo(rifa.id);
  const { comprador } = useSesion();
  const conCuenta = comprador !== null;
  const ancho = useMedia('(min-width:1024px)');
  const celular = useMedia('(max-width: 767px)');
  useSinDesplazar(!ancho);
  const [silencio, setSilencio] = useState(true);
  const { hoja, abrir, cerrar } = useHoja<'reportar' | 'elegir'>();
  const [entrar, setEntrar] = useState<ParaQue | null>(null);
  const cerrarEntrar = useCallback(() => setEntrar(null), []);
  const { mostrar, aviso } = useAviso();
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir este en vivo',
    nombre: rifa.nombre,
    apoyo: `En vivo con ${rifador.nombre}`,
    ruta,
    texto: `${rifa.nombre}, en vivo con ${rifador.nombre} en Clover:`,
  });

  // Sin cuenta, a quién sigue está en este navegador: llega con la página, o lo sabe el perfil del rifador.
  const perfil = useConsulta((r) => r.rifador(rifador.id), [rifador.id], { activa: !mio && !pagina.mioPendiente && pagina.loSigo === undefined });
  const [siguiendo, setSiguiendo] = useState<boolean | null>(null);
  const sigue = siguiendo ?? mio?.sigue ?? pagina.loSigo ?? perfil.datos?.loSigo ?? false;
  const seguir = async () => {
    setSiguiendo(!sigue);
    try {
      await obtenerRepositorio().seguir(rifador.id, !sigue);
    } catch (e) {
      setSiguiendo(sigue);
      mostrar(motivoDe(e, 'No pudimos guardarlo. Inténtalo de nuevo.'), 'alerta');
    }
  };
  const conMeGusta = async () => {
    if (!conCuenta) return setEntrar('me_gusta');
    if (vivo.leGusta) return;
    try {
      await vivo.darMeGusta();
    } catch (e) {
      mostrar(motivoDe(e, 'No pudimos guardarlo. Inténtalo de nuevo.'), 'alerta');
    }
  };

  const motivo = useMotivoSinCompra(rifa, ficha, ahora.disponibles);
  const comprar = motivo ? (
    <span className="cv-sin-compra">{motivo}</span>
  ) : vivo.verRifa !== 'si' ? null : ficha ? (
    <button type="button" className="cl-btn cl-btn--compra" onClick={() => abrir('elegir')}>
      Elegir boleto
    </button>
  ) : (
    // Sin la ficha no hay con qué armar la hoja: se elige en la página de siempre.
    <Link className="cl-btn cl-btn--compra" href={`/rifas/${encodeURIComponent(rifa.id)}/numeros?desde=${encodeURIComponent(ruta)}`}>
      Elegir boleto
    </Link>
  );

  const fijado = ahora.fijado ? ahora.comentarios.find((c) => c.id === ahora.fijado) : undefined;
  const legal = textoLegal(ficha);
  const chips = (
    <div className="cv-chips">
      {vivo.sinSenal || ahora.estado === 'reconectando' ? <span className="cv-chip">Reconectando…</span> : <ChipVivo />}
      <ChipViendo cuantos={miles(ahora.conectados)} texto={`${miles(ahora.conectados)} viendo`} />
    </div>
  );
  const sonido = (
    <button type="button" className="cl-btn-icono cv-redondo" aria-label={silencio ? 'Activar el sonido' : 'Silenciar'} onClick={() => setSilencio(!silencio)}>
      <Icono nombre={silencio ? 'silencio' : 'volumen'} tamano={24} />
    </button>
  );
  const corazon = (
    <button type="button" className="cl-btn-icono cv-redondo" aria-label="Me gusta" aria-pressed={vivo.leGusta} onClick={() => void conMeGusta()}>
      <IconoCorazon lleno={vivo.leGusta} />
    </button>
  );
  const campo = <CampoComentario conCuenta={conCuenta} puede={mio?.puedeComentar ?? true} alEnviar={vivo.comentar} alPedirCuenta={() => setEntrar('comentar')} botonSiempre={ancho} />;
  const reportar = () => (conCuenta ? abrir('reportar') : setEntrar('reportar'));
  const botonSeguir = !mio?.esMio && (
    <button type="button" className={`cl-btn cl-btn--secundario${ancho ? '' : ' cl-btn--compacto cv-arriba__seguir'}`} aria-pressed={sigue} onClick={() => void seguir()}>
      {sigue ? 'Siguiendo' : 'Seguir'}
    </button>
  );
  const senal = <Senal ahora={ahora} ficha={ficha} pagina={pagina} silencio={silencio} />;
  const encima = (
    <>
      {dialogo}
      {aviso}
      <HojaEntrar para={entrar} volver={ruta} alCerrar={cerrarEntrar} />
      <HojaReportar
        abierta={hoja === 'reportar'}
        rifaId={rifa.id}
        motivos={pagina.motivosReporte}
        alCerrar={cerrar}
        alEnviar={() => {
          cerrar();
          mostrar('Recibimos tu reporte');
        }}
      />
      {hoja === 'elegir' && ficha && !motivo && <ElegirBoleto rifa={ficha} disponibles={ahora.disponibles} ruta={ruta} legal={legal} alCerrar={cerrar} />}
    </>
  );

  if (ancho)
    return (
      <Marco activa="rifas">
        <div className="cw-pagina">
          <div className="cw-contenedor cv-ancho">
            <header className="cv-ancho__cabeza">
              <div>
                <h1 translate="no">{rifa.nombre}</h1>
                <p>
                  En vivo con <span translate="no">{rifador.nombre}</span>
                </p>
              </div>
              <div>
                {botonSeguir}
                <button type="button" className="cl-btn cl-btn--secundario" onClick={() => void compartir()}>
                  <Icono nombre="compartir" tamano={20} />
                  Compartir
                </button>
                {!mio?.esMio && (
                  <button type="button" className="cl-btn-icono cl-btn-icono--relleno" aria-label="Reportar este en vivo" onClick={reportar}>
                    <Icono nombre="mas-opciones" tamano={24} />
                  </button>
                )}
              </div>
            </header>
            <div className="cv-ancho__video">
              {senal}
              {chips}
              {sonido}
              <div className="cv-megusta">
                {corazon}
                <span>{miles(vivo.meGusta)}</span>
              </div>
            </div>
            <section className="cv-ancho__lado" aria-labelledby="cv-comentarios">
              <h2 id="cv-comentarios">Comentarios</h2>
              {fijado && <PreguntaFijada comentario={fijado} />}
              <ListaComentarios comentarios={vivo.comentarios} />
              {campo}
            </section>
            <TarjetaPremio
              rifa={rifa}
              ficha={ficha}
              titulo={ficha?.loteria ? `Sortea el ${fecha(rifa.fechaSorteo)} con la ${nombreLoteria(ficha.loteria)}` : `Sortea el ${fecha(rifa.fechaSorteo)}`}
              apoyo={
                <>
                  <span>por boleto</span> · <span>{`${miles(ahora.disponibles)} disponibles`}</span>
                </>
              }
            >
              {comprar}
            </TarjetaPremio>
            <p className="cv-legal">{legal}</p>
          </div>
        </div>
        {encima}
      </Marco>
    );

  return (
    <div className="cw-raiz cv-pantalla">
      <main id="contenido">
        <h1 className="cl-oculto">
          En vivo con <span translate="no">{rifador.nombre}</span>
        </h1>
        {senal}
        <div className="cv-velo" aria-hidden="true" />
        <div className="cv-arriba">
          <Quien rifador={rifador} apoyo={hoja === 'elegir' ? 'Te sigue hablando' : <span translate="no">{rifa.nombre}</span>} />
          {(hoja === null || (celular && hoja === 'reportar')) && botonSeguir}
          <EnlaceDeVuelta className="cl-btn-icono cv-redondo" aria-label="Salir del en vivo" href={`/rifas/${encodeURIComponent(rifa.id)}`}>
            <Icono nombre="cerrar" tamano={24} />
          </EnlaceDeVuelta>
        </div>
        {chips}
        <div className="cv-sonido">{sonido}</div>
        <div className="cv-abajo">
          <div className="cv-abajo__charla">
            <div>
              {fijado && <PreguntaFijada comentario={fijado} />}
              <ListaComentarios comentarios={vivo.comentarios} />
            </div>
            <div className="cv-acciones">
              <div className="cv-megusta">
                {corazon}
                <span>{miles(vivo.meGusta)}</span>
              </div>
              <button type="button" onClick={() => void compartir()}>
                <span className="cl-btn-icono cv-redondo">
                  <Icono nombre="compartir" tamano={24} />
                </span>
                Enviar
              </button>
              {!mio?.esMio && (
                <button type="button" onClick={reportar}>
                  <span className="cl-btn-icono cv-redondo">
                    <Icono nombre="mas-opciones" tamano={24} />
                  </span>
                  Más
                </button>
              )}
            </div>
          </div>
          {campo}
          <TarjetaPremio rifa={rifa} ficha={ficha}>
            {comprar}
          </TarjetaPremio>
          <p className="cv-legal">{legal}</p>
        </div>
      </main>
      {encima}
    </div>
  );
}
