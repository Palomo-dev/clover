'use client';

/** «Así se eligió» (tablero RegaloPrueba). Es pública: cualquiera con el enlace puede repetir la cuenta. */
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorDatos, fechaHora, miles, unirNombres, type PruebaRegalo } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { guardarArchivo } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { Marco, Migas, Pagina } from '@/locales';
import { TituloGrande, useCelular } from '../f2/celular';
import { Avisos, avisar, compartir } from '../f3/comunes';
import { BarraAccion, Cargando, Columnas, Encabezado, Esqueleto, EsqueletoLista, EstadoCentrado, EstadoErrorCarga } from '../kit';
import { CentradoCelular, EsperandoCelular, NoCargoCelular, PantallaRegalo, PruebaCelular } from './regalo-celular';
import { FilaRegalo, Lista, mensajeError, rutaRegalo } from './regalo-piezas';

const ICONOS: NombreIcono[] = ['candado', 'azar', 'check'];

function Prueba({ prueba }: { prueba: PruebaRegalo }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [ocupado, setOcupado] = useState(false);
  const descargar = async (que: 'lista' | 'documento') => {
    setOcupado(true);
    try {
      guardarArchivo(await repo.descargarPruebaRegalo(prueba.id, que));
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos descargarla. Intenta otra vez.'), 'error');
    } finally {
      setOcupado(false);
    }
  };
  const alCompartir = () => void compartir(rutaRegalo(prueba.id, '/prueba'), `Así se eligió: ${prueba.nombre}`);
  if (celular)
    return (
      <>
        <PruebaCelular prueba={prueba} ocupado={ocupado} descargar={(que) => void descargar(que)} compartir={alCompartir} />
        <Avisos />
      </>
    );
  const lista = (texto: string, clase = '') => (
    <button type="button" className={`cl-btn ${clase}`} disabled={ocupado} onClick={() => void descargar('lista')}>
      <Icono nombre="descargar" tamano={20} />
      {texto}
    </button>
  );
  return (
    <>
      <Encabezado titulo="Así se eligió" apoyo={`${prueba.nombre} · ${prueba.rifa}`} />
      <Columnas
        className="cw-columnas--360"
        etiquetaLateral="Compruébalo tú"
        lateral={
          <div className="cw-tarjeta cw-prueba26">
            <h2>Compruébalo tú</h2>
            <p>La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.</p>
            {(prueba.numeroAleatorio || prueba.huellaLista || prueba.comoRepetir) && (
              <details className="cw-plegable">
                <summary>
                  Los dos datos
                  <Icono nombre="abajo" tamano={20} />
                </summary>
                {prueba.numeroAleatorio && (
                  <p>
                    <b>Número al azar</b>
                    <code>{prueba.numeroAleatorio}</code>
                  </p>
                )}
                {prueba.huellaLista && (
                  <p>
                    <b>Huella de la lista</b>
                    <code>{prueba.huellaLista}</code>
                  </p>
                )}
                {prueba.comoRepetir && <p>{prueba.comoRepetir}</p>}
              </details>
            )}
            <div className="cw-prueba26__botones cw-solo-escritorio">
              {lista('Descargar la lista sellada')}
              <button type="button" className="cl-btn cl-btn--secundario" onClick={alCompartir}>
                <Icono nombre="compartir" tamano={20} />
                Compartir la prueba
              </button>
            </div>
            <button type="button" className="cl-enlace" disabled={ocupado} onClick={() => void descargar('documento')}>
              Descargar la prueba en PDF
            </button>
          </div>
        }
      >
        <div className="cw-pila26">
          <div className="cw-prueba26__codigo cl-bloque cl-bloque--pino">
            <span>Código de la prueba</span>
            <b>{prueba.id}</b>
          </div>
          <Lista>
            {prueba.pasos.map((p, i) => (
              <FilaRegalo
                key={p.titulo}
                icono={ICONOS[i] ?? 'check'}
                titulo={p.titulo}
                apoyo={[p.cuando ? fechaHora(p.cuando) : '', p.texto ?? '', i === 0 && !p.texto ? `${miles(prueba.participantes)} personas` : ''].filter(Boolean).join(' · ')}
                derecha={p.hecho ? <Icono nombre="check" tamano={20} className="cw-garantias__ok" /> : <span />}
              />
            ))}
          </Lista>
          {prueba.daLoMismo === false && (
            <p className="cw-fallo26" role="alert">
              <Icono nombre="alerta" tamano={20} />
              La cuenta no dio lo mismo. Ya lo está mirando una persona de Clover.
            </p>
          )}
          {prueba.ganadores.some((g) => g.suplente) && (
            <p className="cw-regalo__aparte">
              {`${unirNombres(prueba.ganadores.filter((g) => g.suplente).map((g) => g.alias))} ${prueba.ganadores.filter((g) => g.suplente).length === 1 ? 'quedó' : 'quedaron'} de suplente, por si alguien no deja sus datos.`}
            </p>
          )}
        </div>
      </Columnas>
      <div className="cw-barra26">
        <BarraAccion
          etiqueta="La prueba"
          accion={
            <>
              {lista('Descargar', 'cl-btn--secundario')}
              <button type="button" className="cl-btn" onClick={alCompartir}>
                <Icono nombre="compartir" tamano={20} />
                Compartir
              </button>
            </>
          }
        />
      </div>
      <Avisos />
    </>
  );
}

export function PaginaPruebaRegalo() {
  const { regalo } = useParams<{ regalo: string }>();
  const id = decodeURIComponent(regalo);
  const c = useConsulta((r) => r.pruebaRegalo(id), [id]);
  const celular = useCelular();
  const codigo = c.estado === 'error' && c.error instanceof ErrorDatos ? c.error.codigo : null;
  if (celular)
    return (
      <PantallaRegalo atras={rutaRegalo(id)} conDock={c.estado === 'listo'} centrada={c.estado === 'error'}>
        {c.estado === 'listo' ? (
          <Prueba prueba={c.datos} />
        ) : c.estado !== 'error' ? (
          <>
            <TituloGrande>Así se eligió</TituloGrande>
            <EsperandoCelular etiqueta="Cargando la prueba" altos={[110, 240]} />
          </>
        ) : codigo === 'no_encontrado' ? (
          <CentradoCelular icono="buscar" tono="gris" titulo="No encontramos esa prueba" texto="Revisa que el código esté completo." />
        ) : codigo === 'paso_no_disponible' ? (
          <CentradoCelular icono="reloj" tono="gris" titulo="Todavía no se elige" texto="La prueba sale aquí apenas se elija el regalo.">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={c.recargar}>
              Volver a mirar
            </button>
          </CentradoCelular>
        ) : (
          <NoCargoCelular titulo="No pudimos cargar la prueba" alReintentar={c.recargar} />
        )}
      </PantallaRegalo>
    );
  return (
    <Marco activa="boletos" pie sinPestanas={c.estado === 'listo'} celular={{ atras: rutaRegalo(id) }}>
      <Pagina className={c.estado === 'error' ? 'cw-llena' : 'cw-regalo'}>
        {c.estado !== 'error' && <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: c.estado === 'listo' ? c.datos.nombre : 'Regalo', href: rutaRegalo(id) }, { texto: 'Cómo se eligió' }]} />}
        {c.estado === 'listo' ? (
          <Prueba prueba={c.datos} />
        ) : c.estado === 'error' ? (
          codigo === 'paso_no_disponible' || codigo === 'no_encontrado' ? (
            <EstadoCentrado
              tono="error"
              icono="reloj"
              titulo={codigo === 'no_encontrado' ? 'No encontramos esa prueba' : 'Todavía no se elige'}
              texto={codigo === 'no_encontrado' ? 'Revisa que el código esté completo.' : 'La prueba sale aquí apenas se elija el regalo.'}
            />
          ) : (
            <EstadoErrorCarga titulo="No pudimos cargar la prueba" alReintentar={c.recargar} />
          )
        ) : (
          <Cargando etiqueta="Cargando la prueba">
            <Columnas className="cw-columnas--360" lateral={<Esqueleto alto={240} className="cw-esq-bloque" />}>
              <Esqueleto alto={160} className="cw-esq-bloque" />
              <EsqueletoLista filas={3} />
            </Columnas>
          </Cargando>
        )}
      </Pagina>
    </Marco>
  );
}
