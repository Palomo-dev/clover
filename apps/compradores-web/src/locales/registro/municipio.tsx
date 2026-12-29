'use client';

/**
 * «Dónde vives» (norma §3.3.2.1 y plan Coljuegos A-05: municipio de residencia con código DANE y dirección). Primero explica para qué es la
 * ubicación y la pide; con ella propone el municipio («Estás en Medellín, Antioquia») y deja cambiarlo
 * («No es mi municipio» → buscador). Sin permiso o sin resultado, el buscador de municipios.
 */
import { useEffect, useRef, useState } from 'react';
import { textoMunicipio, type Municipio } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { BuscadorMunicipios } from './campos';
import { pedirUbicacion, permisoUbicacion } from './ubicacion';

type Estado = 'revisando' | 'explicar' | 'ubicando' | 'propuesto' | 'buscador';

// [pendiente de comp/] textos nuevos de esta sección, salvo «Estás en …» y «No es mi municipio» (del usuario).
// El municipio es el de residencia (plan Coljuegos A-05); «La norma pide saber desde qué municipio compras.»
// queda para la ubicación de cada compra (C6).
const TEXTOS = {
  titulo: 'Municipio de residencia',
  explicacion: 'La norma pide tu municipio de residencia. Podemos proponerlo con tu ubicación.',
  usar: 'Usar mi ubicación',
  buscar: 'Prefiero buscarlo',
  ubicando: 'Buscando tu municipio…',
  negado: 'No tenemos permiso para ver tu ubicación. Busca tu municipio aquí.',
  sinResultado: 'No encontramos tu municipio con tu ubicación. Búscalo aquí.',
  elegido: 'Vives en',
};

export function SeccionMunicipio({
  id,
  valor,
  alCambiar,
  error,
  deshabilitado,
}: {
  id: string;
  valor: Municipio | undefined;
  alCambiar: (m: Municipio | undefined) => void;
  error?: string;
  deshabilitado?: boolean;
}) {
  const repo = useRepositorio();
  const [estado, setEstado] = useState<Estado>(valor ? 'propuesto' : 'revisando');
  const [porUbicacion, setPorUbicacion] = useState(false);
  const [nota, setNota] = useState<string | null>(null);
  const [enfocar, setEnfocar] = useState(false);
  const alCambiarRef = useRef(alCambiar);
  useEffect(() => {
    alCambiarRef.current = alCambiar;
  }, [alCambiar]);

  const ubicar = async () => {
    setEstado('ubicando');
    const { ubicacion, negado } = await pedirUbicacion();
    if (!ubicacion) {
      setNota(negado ? TEXTOS.negado : TEXTOS.sinResultado);
      setEstado('buscador');
      return;
    }
    const m = await repo.municipioPorUbicacion(ubicacion).catch(() => null);
    if (!m) {
      setNota(TEXTOS.sinResultado);
      setEstado('buscador');
      return;
    }
    setPorUbicacion(true);
    alCambiarRef.current(m);
    setEstado('propuesto');
  };
  const ubicarRef = useRef(ubicar);
  useEffect(() => {
    ubicarRef.current = ubicar;
  });

  // Sin municipio: si el permiso ya está dado, ubica sin preguntar; si se negó, directo al buscador.
  useEffect(() => {
    if (estado !== 'revisando') return;
    let vigente = true;
    void permisoUbicacion().then((p) => {
      if (!vigente) return;
      if (p === 'concedido') void ubicarRef.current();
      else if (p === 'preguntar') setEstado('explicar');
      else {
        if (p === 'negado') setNota(TEXTOS.negado);
        setEstado('buscador');
      }
    });
    return () => {
      vigente = false;
    };
  }, [estado]);

  const aBuscador = () => {
    alCambiar(undefined);
    setNota(null);
    setEnfocar(true);
    setEstado('buscador');
  };

  return (
    <div className="cl-campo cw-reg-municipio" role="group" aria-labelledby={`${id}-titulo`}>
      <p className={estado === 'buscador' ? 'cl-oculto' : 'cl-campo__etiqueta'} id={`${id}-titulo`} tabIndex={-1}>
        {TEXTOS.titulo}
      </p>

      <p className="cw-reg-municipio__caja" role="status" hidden={estado !== 'ubicando'}>
        <Icono nombre="ubicacion" tamano={20} />
        {estado === 'ubicando' ? TEXTOS.ubicando : ''}
      </p>

      {estado === 'explicar' && (
        <>
          <button type="button" className="cl-btn cl-btn--secundario" disabled={deshabilitado} onClick={() => void ubicar()}>
            <Icono nombre="ubicacion" tamano={20} />
            {TEXTOS.usar}
          </button>
          <button type="button" className="cl-enlace" disabled={deshabilitado} onClick={aBuscador}>
            {TEXTOS.buscar}
          </button>
        </>
      )}

      {estado === 'propuesto' && valor && (
        <>
          <p className="cw-reg-municipio__caja" role="status">
            <span>
              {porUbicacion ? 'Estás en ' : `${TEXTOS.elegido} `}
              <b>{textoMunicipio(valor)}</b>
              <span className="cl-oculto">, código DANE {valor.codigoDane}</span>
            </span>
          </p>
          <button type="button" className="cl-enlace" disabled={deshabilitado} onClick={aBuscador}>
            No es mi municipio
          </button>
        </>
      )}

      {estado === 'buscador' && (
        <BuscadorMunicipios
          id={id}
          etiqueta={TEXTOS.titulo}
          valor={valor ?? null}
          alCambiar={(m) => alCambiar(m ?? undefined)}
          error={error}
          deshabilitado={deshabilitado}
          enfocar={enfocar}
          ayuda={valor ? `Departamento: ${valor.departamento} · código DANE ${valor.codigoDane}` : undefined}
        />
      )}
      {nota && estado === 'buscador' && <p className="cl-campo__ayuda">{nota}</p>}
      {(estado === 'explicar' || (estado === 'buscador' && !nota && !valor)) && <p className="cl-campo__ayuda">{TEXTOS.explicacion}</p>}
      {error && estado !== 'buscador' && (
        <p className="cl-campo__error" id={`${id}-nota`}>
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      )}
    </div>
  );
}
