'use client';

/**
 * C3 · Garantías (diseno/cweb/f1/C3-1440.html y C3-390.html). En escritorio, lista y comprobante
 * juntos (`?ver=poliza` abre ese); por debajo de 1024, «Ver comprobante» abre su página propia.
 */
import Link from 'next/link';
import { useParams, usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { InsigniaVerificado } from '@clover/ui-web';
import { Icono, Marco, Migas } from '@/locales';
import { useConsulta } from '@/datos/consulta';
import { ORDEN_GARANTIAS, VisorComprobante, fichaGarantia, type TipoGarantia } from '@/locales/f1/garantias';
import { useCompartir } from '@/locales/f1/capas';
import { hrefGrupo } from '@/locales/f1/comun';

export default function PaginaGarantias() {
  const { rifa: id } = useParams<{ rifa: string }>();
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  const consulta = useConsulta(async (r) => {
    // Los porcentajes de la norma (derechos, premio mínimo) salen de los parámetros; si fallan, sin la cifra.
    const [ficha, comprobantes, parametros] = await Promise.all([r.rifa(id), r.comprobantes(id), r.parametros().catch(() => null)]);
    return { ...ficha, comprobantes, parametros };
  }, [id]);
  const pedido = params.get('ver') as TipoGarantia | null;
  const ver: TipoGarantia = pedido && ORDEN_GARANTIAS.includes(pedido) ? pedido : 'rifador';
  const tituloVisor = useRef<HTMLHeadingElement>(null);
  const elegidoAhora = useRef(false);

  useEffect(() => {
    if (elegidoAhora.current) {
      elegidoAhora.current = false;
      tituloVisor.current?.focus();
    }
  }, [ver]);

  const { compartir, dialogo } = useCompartir({
    titulo: 'Compartir esta rifa',
    texto: consulta.estado === 'listo' ? `Garantías de la rifa ${consulta.datos.rifa.nombre} en Clover.` : '',
    ruta: `/rifas/${id}/garantias`,
  });

  const abrir = (tipo: TipoGarantia) => {
    if (window.matchMedia('(max-width: 1023px)').matches) {
      router.push(`/rifas/${id}/garantias/${tipo}`);
      return;
    }
    elegidoAhora.current = true;
    router.replace(`${ruta}?ver=${tipo}`, { scroll: false });
    if (tipo === ver) tituloVisor.current?.focus();
  };

  let cuerpo: React.ReactNode;
  if (consulta.estado === 'error') {
    cuerpo = (
      <div className="cw-f1-estado-zona" role="alert">
        <span className="cl-icono-caja">
          <Icono nombre="alerta" />
        </span>
        <h2 className="cl-h3">No pudimos cargar las garantías</h2>
        <p className="cl-cuerpo cl-texto-2">Revisa tu conexión e inténtalo de nuevo.</p>
        <button className="cl-btn cl-btn--secundario" type="button" onClick={consulta.recargar}>
          Reintentar
        </button>
      </div>
    );
  } else if (consulta.estado === 'cargando') {
    cuerpo = (
      <div className="cw-reticula cw-f1-c3-reticula" aria-busy="true">
        <span className="cl-oculto" role="status">
          Cargando
        </span>
        <div className="cw-c5 cw-f1-col" style={{ gap: 12 }} aria-hidden="true">
          {ORDEN_GARANTIAS.map((t) => (
            <span key={t} className="cl-esqueleto" style={{ height: 120 }} />
          ))}
        </div>
        <div className="cw-c7 cw-f1-c3-ancha" aria-hidden="true">
          <span className="cl-esqueleto" style={{ display: 'block', height: 560 }} />
        </div>
      </div>
    );
  } else {
    const { rifa, rifador, comprobantes } = consulta.datos;
    const fichas = ORDEN_GARANTIAS.map((t) => fichaGarantia(t, rifa, rifador, consulta.datos.parametros));
    const abierta = fichas.find((f) => f.tipo === ver) ?? fichas[0];
    cuerpo = (
      <div className="cw-reticula cw-f1-c3-reticula">
        <div className="cw-c5 cw-f1-col">
          <ul className="cw-f1-col" style={{ gap: 12 }} aria-label="Garantías">
            {fichas.map((f) => (
              <li key={f.tipo} className="cw-f1-garantia" aria-current={f.tipo === ver ? 'true' : undefined}>
                <span className="cl-icono-caja">
                  {f.tipo === 'rifador' ? <InsigniaVerificado tamano={24} decorativo /> : <Icono nombre="verificado" />}
                </span>
                <div className="cw-f1-col">
                  <h2 className="cl-cuerpo-fuerte">{f.titulo}</h2>
                  <p className="cl-cuerpo cl-texto-2 cw-f1-m4">{f.descripcion}</p>
                  <p className="cl-dato cw-f1-m8">{f.dato}</p>
                  <button className="cl-btn cl-btn--texto cw-f1-m4" type="button" aria-controls="comprobante" onClick={() => abrir(f.tipo)}>
                    Ver comprobante
                    <span className="cl-oculto"> de {f.titulo}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <p className="cl-pie cl-texto-2 cw-f1-m24">¿Ves algo que no cuadra?</p>
          <Link
            className="cl-btn cl-btn--texto cw-f1-sin-relleno cw-f1-btn-corto"
            href={`${ruta}?${new URLSearchParams({ ...(pedido ? { ver } : {}), reportar: `rifa:${rifa.id}` }).toString()}`}
            style={{ alignSelf: 'flex-start' }}
          >
            Reportar esta rifa
          </Link>
        </div>
        {abierta && (
          <div className="cw-c7 cw-fija cw-f1-c3-ancha">
            <VisorComprobante
              key={abierta.tipo}
              ref={tituloVisor}
              id="comprobante"
              ficha={abierta}
              documento={comprobantes.find((c) => c.tipo === abierta.tipo)?.documento}
            />
          </div>
        )}
      </div>
    );
  }

  const nombre = consulta.estado === 'listo' ? consulta.datos.rifa.nombre : '';
  const categoria = consulta.estado === 'listo' ? consulta.datos.rifa.categoria : '';
  const enlaceGrupo = consulta.estado === 'listo' ? hrefGrupo(consulta.datos.rifa) : '/rifas';

  return (
    <Marco
      activa="rifas"
      pie
      invitacion
      celular={{
        acciones: (
          <button className="cl-btn-icono" type="button" aria-label="Compartir" onClick={compartir}>
            <Icono nombre="compartir" />
          </button>
        ),
      }}
    >
      <div className="cw-pagina cw-f1-c3">
        <div className="cw-contenedor">
          {consulta.estado === 'listo' && (
            <>
              <Migas
                pasos={[
                  { texto: 'Rifas', href: '/rifas' },
                  { texto: categoria, href: enlaceGrupo },
                  { texto: nombre, href: `/rifas/${id}` },
                  { texto: 'Garantías' },
                ]}
              />
              <Link className="cl-btn cl-btn--texto cw-f1-btn-corto cw-f1-volver cw-f1-c3-angosta" href={`/rifas/${id}`}>
                <Icono nombre="atras" tam={20} />
                {nombre}
              </Link>
            </>
          )}
          <h1 className="cl-h2">Garantías de esta rifa</h1>
          {consulta.estado === 'listo' && (
            <p className="cl-pie cl-texto-2 cw-f1-m4">
              {nombre} · {consulta.datos.rifador.nombre}
            </p>
          )}
          <p className="cl-cuerpo cl-texto-2 cw-f1-m8">Cada sello tiene su comprobante. Clover los revisa antes de publicar la rifa.</p>
          <div className="cw-f1-c3-cuerpo">{cuerpo}</div>
        </div>
      </div>
      {dialogo}
    </Marco>
  );
}
