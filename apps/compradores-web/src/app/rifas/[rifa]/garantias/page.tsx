'use client';

/**
 * C3 · Garantías (tableros Garantias, GarantiasCinco, Comprobante y GarantiasT). Desde 768, la lista y el comprobante
 * juntos (`?ver=premio` abre ese; en tableta va debajo); en celular, cada garantía abre su página propia (GarantiasCelular).
 */
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { nivelDe } from '@clover/datos-compradores';
import { BotonIcono, FRASE_SIN_AUTORIZACION, Icono, InsigniaVerificado, TEXTO_NIVEL } from '@clover/ui-web';
import { Marco, Migas } from '@/locales';
import { Cargando, Dialogo, EsqueletoLista, EstadoCentrado } from '@/locales/kit';
import { useConsulta } from '@/datos/consulta';
import { ORDEN_GARANTIAS, VisorComprobante, comprobanteDePremio, garantiasDe, type TipoGarantia } from '@/locales/f1/garantias';
import { PestanasPremio, cuantosPremios, esCombo } from '@/locales/compra2026/combo';
import { TarjetaCompartir, useCompartir } from '@/locales/f1/capas';
import { EstadoCelular } from '@/locales/f1/celular-piezas';
import { useMedia } from '@/locales/f1/comun';
import { GarantiasCelular } from '@/locales/f1/garantias-celular';

export default function PaginaGarantias() {
  const { rifa: id } = useParams<{ rifa: string }>();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const [grande, setGrande] = useState(false);
  const [cualPremio, setCualPremio] = useState(0);
  const consulta = useConsulta(async (r) => {
    // Los porcentajes de la norma (derechos, premio mínimo) salen de los parámetros; si fallan, sin la cifra.
    const [ficha, comprobantes, parametros] = await Promise.all([r.rifa(id), r.comprobantes(id), r.parametros().catch(() => null)]);
    return { ...ficha, comprobantes, parametros };
  }, [id]);
  const celular = useMedia('(max-width:767px)');
  const pedido = params.get('ver') as TipoGarantia | null;
  const ver: TipoGarantia = pedido && ORDEN_GARANTIAS.includes(pedido) ? pedido : 'premio';
  const tituloVisor = useRef<HTMLHeadingElement>(null);
  const elegidoAhora = useRef(false);

  useEffect(() => {
    if (elegidoAhora.current) {
      elegidoAhora.current = false;
      tituloVisor.current?.focus();
    }
  }, [ver]);

  const datos = consulta.estado === 'listo' ? consulta.datos : null;
  const { compartir, dialogo } = useCompartir({
    titulo: 'Compartir esta rifa',
    texto: datos ? `Garantías de la rifa ${datos.rifa.nombre} en Clover.` : '',
    ruta: `/rifas/${id}/garantias`,
    ...(datos ? { tarjeta: <TarjetaCompartir rifa={datos.rifa} /> } : {}),
  });

  const abrir = (tipo: TipoGarantia) => {
    elegidoAhora.current = true;
    router.replace(`${ruta}?ver=${tipo}`, { scroll: false });
    if (tipo === ver) tituloVisor.current?.focus();
  };

  let cuerpo: ReactNode;
  if (celular) {
    cuerpo =
      consulta.estado === 'error' ? (
        <EstadoCelular error icono="alerta" titulo="No pudimos cargar esto" texto="Revisa tu conexión e inténtalo de nuevo.">
          <button className="cl-btn" type="button" onClick={consulta.recargar}>
            Reintentar
          </button>
        </EstadoCelular>
      ) : datos ? (
        <GarantiasCelular rifa={datos.rifa} rifador={datos.rifador} parametros={datos.parametros} comprobantes={datos.comprobantes} />
      ) : (
        <Cargando etiqueta="Cargando las garantías">
          <div className="ca-garantias">
            {[128, 120, 120, 120, 120].map((alto, i) => (
              <span key={i} className="cl-esqueleto" style={{ height: alto }} />
            ))}
          </div>
        </Cargando>
      );
  } else if (consulta.estado === 'error') {
    cuerpo = (
      <EstadoCentrado
        tono="error"
        titulo="No pudimos cargar las garantías"
        texto="Revisa tu conexión e inténtalo de nuevo."
        acciones={
          <button className="cl-btn" type="button" onClick={consulta.recargar}>
            Reintentar
          </button>
        }
      />
    );
  } else if (!datos) {
    cuerpo = (
      <Cargando etiqueta="Cargando las garantías">
        <div className="cw-garant">
          <EsqueletoLista filas={5} />
          <div className="cw-solo-escritorio">
            <span className="cl-esqueleto cw-c3__esq" />
          </div>
        </div>
      </Cargando>
    );
  } else {
    const { rifa, rifador, comprobantes, parametros } = datos;
    const cinco = nivelDe(rifa) === 'cinco';
    const fichas = garantiasDe(rifa, rifador, parametros, comprobantes);
    const cumplidas = fichas.filter((f) => f.cumplida);
    const abierta = cumplidas.find((f) => f.tipo === ver) ?? cumplidas[0];
    const premios = esCombo(rifa) ? (rifa.premios ?? []) : [];
    const premio = abierta?.tipo === 'premio' ? premios[cualPremio] : undefined;
    const mostrada = abierta && premio ? comprobanteDePremio(abierta, premio) : abierta;
    const archivo = abierta && comprobantes.find((c) => c.tipo === abierta.tipo)?.documento;
    const visor = (enDialogo: boolean) =>
      mostrada && (
        <VisorComprobante
          key={`${mostrada.tipo}-${premio?.id ?? ''}`}
          id={enDialogo ? 'comprobante-grande' : 'comprobante'}
          ficha={mostrada}
          {...(premio ? { antes: <PestanasPremio premios={premios} cual={cualPremio} alCambiar={setCualPremio} /> } : {})}
          {...(enDialogo ? { grande: true, sinTitulo: true } : { ref: tituloVisor })}
          {...(archivo ? { archivo } : {})}
          {...(enDialogo ? {} : { acciones: <BotonIcono icono="ojo" variante="relleno" tamanoIcono={20} etiqueta="Ver en grande" onClick={() => setGrande(true)} /> })}
        />
      );
    cuerpo = (
      <>
        <Migas pasos={[{ texto: 'Rifas', href: '/rifas' }, ...(premios.length ? [{ texto: 'Combos', href: '/rifas?grupo=combos' }] : []), { texto: rifa.nombre, href: `/rifas/${id}` }, { texto: 'Garantías' }]} />
        <div className="cw-garant">
          <div>
            <div className={`cw-c3__nivel cl-bloque cl-bloque--${cinco ? 'trebol' : 'pino'}`}>
              <h1>
                <InsigniaVerificado tamano={40} decorativo {...(cinco ? { tono: 'pino' as const } : {})} />
                {TEXTO_NIVEL[nivelDe(rifa)]}
              </h1>
              <p>{premios.length ? `Los ${cuantosPremios(rifa)} premios se revisan y se respaldan por aparte.${cinco ? '' : ` ${FRASE_SIN_AUTORIZACION}`}` : cinco ? 'Cada una tiene su comprobante. Clover los revisa antes de publicar la rifa.' : `Revisamos a quien rifa y el premio. ${FRASE_SIN_AUTORIZACION}`}</p>
            </div>
            <ul className="cw-c3__lista" aria-label="Garantías">
              {fichas.map((f) => {
                const contenido = (
                  <>
                    <span className={`cl-icono-caja${f.cumplida ? '' : ' cl-icono-caja--gris'}`}>
                      {!f.cumplida ? <Icono nombre="reloj" /> : f.tipo === 'rifador' ? <InsigniaVerificado tamano={24} tono="pino" decorativo /> : <Icono nombre={f.icono} />}
                    </span>
                    <span>
                      <b>{f.titulo}</b>
                      <small>{f.descripcion}</small>
                      {f.dato && <i>{f.dato.replaceAll('$ ', '$\u00a0')}</i>}
                    </span>
                    {f.cumplida && <Icono nombre="adelante" tamano={20} />}
                  </>
                );
                return (
                  <li key={f.tipo}>
                    {f.tipo === 'poliza' && rifa.garantias.respaldo ? (
                      <Link className="cw-c3__fila" href={`/respaldos/${rifa.garantias.respaldo}`}>
                        {contenido}
                      </Link>
                    ) : f.cumplida ? (
                      <button type="button" className="cw-c3__fila" aria-current={f.tipo === abierta?.tipo ? 'true' : undefined} onClick={() => abrir(f.tipo)}>
                        {contenido}
                      </button>
                    ) : (
                      <div className="cw-c3__fila">{contenido}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="cw-c3__reporte">
              ¿Ves algo que no cuadra?
              <Link className="cl-enlace" scroll={false} href={`${ruta}?${new URLSearchParams({ ...(pedido ? { ver } : {}), reportar: `rifa:${rifa.id}` }).toString()}`}>
                Reportar
              </Link>
            </p>
          </div>
          <div className="cw-solo-escritorio">{visor(false)}</div>
        </div>
        {abierta && (
          <Dialogo abierto={grande} alCerrar={() => setGrande(false)} titulo={mostrada?.documento ?? abierta.documento} className="cw-comprobante">
            {visor(true)}
          </Dialogo>
        )}
      </>
    );
  }

  return (
    <Marco
      activa="rifas"
      pie
      sinPestanas={celular}
      celular={{ titulo: 'Garantías', subtitulo: datos?.rifa.nombre, atras: `/rifas/${id}`, acciones: celular ? undefined : <BotonIcono icono="compartir" etiqueta="Compartir" onClick={compartir} /> }}
    >
      <div className="cw-pagina">
        <div className="cw-contenedor">{cuerpo}</div>
      </div>
      {dialogo}
    </Marco>
  );
}
