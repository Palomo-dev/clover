'use client';

/** La página del en vivo de una rifa. Un solo enlace para antes, durante y después. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ErrorDatos, frenoDe } from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Marco } from '@/locales';
import { RifaOculta } from '@/locales/control/en-compra';
import { Cargando, Esqueleto, EstadoCentrado, EstadoErrorCarga, EstadoSinConexion } from '@/locales/kit';
import { AlAire } from './al-aire';
import { SinAire } from './sin-aire';
import { useEnVivo } from './usar-en-vivo';

export function PaginaEnVivo({ rifaId }: { rifaId: string }) {
  const vivo = useEnVivo(rifaId);
  const { pagina, ahora, error } = vivo;
  const seVe = vivo.verRifa === 'si';
  // La ficha viene con la página. Si no vino, se pide aparte.
  const consulta = useConsulta((r) => r.rifa(rifaId), [rifaId], { activa: seVe && pagina !== null && !pagina.ficha });
  const ficha = seVe ? (pagina?.ficha ?? (consulta.estado === 'listo' ? consulta.datos.rifa : null)) : null;

  if (pagina && !(error instanceof ErrorDatos && error.codigo === 'no_encontrado'))
    return ahora.enVivo ? <AlAire vivo={vivo} pagina={pagina} ahora={ahora} ficha={ficha} /> : <SinAire pagina={pagina} estado={ahora.estado} ficha={ficha} />;

  // Con la autoexclusión activa no se ven las rifas: decide el servidor.
  if (error && frenoDe(error)?.tipo === 'autoexclusion') return <RifaOculta error={error} />;

  let cuerpo: ReactNode;
  if (error instanceof ErrorDatos && error.codigo === 'no_encontrado')
    cuerpo = (
      <EstadoCentrado
        tono="error"
        icono="buscar"
        titulo="Esta rifa ya no está"
        texto="El enlace está mal escrito o la rifa se retiró. Si compraste un boleto, sigue en Boletos."
        acciones={
          <>
            <Link className="cl-btn" href="/rifas">
              Ver rifas
            </Link>
            <Link className="cl-btn cl-btn--secundario" href="/boletos">
              Mis boletos
            </Link>
          </>
        }
      />
    );
  else if (error instanceof ErrorDatos && error.codigo === 'sin_conexion') cuerpo = <EstadoSinConexion alReintentar={vivo.recargar} />;
  else if (error) cuerpo = <EstadoErrorCarga alReintentar={vivo.recargar} />;
  else
    cuerpo = (
      <Cargando etiqueta="Cargando el en vivo">
        <div className="cv-espera is-solo">
          <span className="cl-esqueleto cv-espera__esqueleto" />
          <Esqueleto alto={72} />
        </div>
      </Cargando>
    );
  return (
    <Marco activa="rifas" pie celular={{ titulo: 'En vivo', atras: '/rifas' }}>
      <div className="cw-pagina">
        <div className="cw-contenedor">{cuerpo}</div>
      </div>
    </Marco>
  );
}
