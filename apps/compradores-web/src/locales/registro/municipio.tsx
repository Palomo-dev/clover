'use client';

/**
 * «Dónde vives» (norma §3.3.2.1 y plan Coljuegos A-05: municipio de residencia con código DANE y dirección). Primero explica para qué es la
 * ubicación y la pide; con ella propone el municipio («Estás en Medellín, Antioquia») y deja cambiarlo
 * («No es mi municipio» → buscador). Sin permiso o sin resultado, el buscador de municipios.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { textoMunicipio, type Municipio } from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { useRepositorio } from '@/datos/proveedor';
import { BuscadorMunicipios } from './campos';
import { pedirUbicacion, permisoUbicacion } from './ubicacion';

type Estado = 'revisando' | 'explicar' | 'ubicando' | 'propuesto' | 'buscador';

// [pendiente de comp/] textos nuevos de esta sección, salvo «Estás en …» y «No es mi municipio» (del usuario).
// El municipio es el de residencia (plan Coljuegos A-05); «La norma pide saber desde qué municipio compras.»
// queda para la ubicación de cada compra (C6).
const TEXTOS = {
  titulo: 'Dónde vives',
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
  children,
}: {
  id: string;
  valor: Municipio | undefined;
  alCambiar: (m: Municipio | undefined) => void;
  error?: string;
  deshabilitado?: boolean;
  /** Lo que va después del municipio en la misma sección (la dirección de residencia). */
  children?: ReactNode;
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
    <section className="cw-reg-grupo" aria-labelledby={`${id}-titulo`}>
      <h3 className="cl-h3 cw-reg-titulo" id={`${id}-titulo`} tabIndex={-1}>
        {TEXTOS.titulo}
      </h3>
      <p className="cl-cuerpo cl-texto-2 cw-f1-m4">{TEXTOS.explicacion}</p>

      <p className="cw-reg-ubicando cw-f1-m16" role="status" hidden={estado !== 'ubicando'}>
        <Icono nombre="ubicacion" />
        {estado === 'ubicando' ? TEXTOS.ubicando : ''}
      </p>

      {estado === 'explicar' && (
        <div className="cw-f1-fila cw-f1-envuelve cw-f1-m16" style={{ gap: 8 }}>
          <button type="button" className="cl-btn cl-btn--secundario" disabled={deshabilitado} onClick={() => void ubicar()}>
            <Icono nombre="ubicacion" />
            {TEXTOS.usar}
          </button>
          <button type="button" className="cl-btn cl-btn--texto" disabled={deshabilitado} onClick={aBuscador}>
            {TEXTOS.buscar}
          </button>
        </div>
      )}

      {estado === 'propuesto' && valor && (
        <div className="cw-reg-propuesto cw-f1-m16">
          <Icono nombre="ubicacion" />
          <p className="cl-cuerpo" role="status">
            {porUbicacion ? 'Estás en ' : `${TEXTOS.elegido} `}
            <b>{textoMunicipio(valor)}</b>
            <span className="cl-oculto">, código DANE </span>
            <span className="cl-dato cl-texto-2 cw-reg-dane">{valor.codigoDane}</span>
          </p>
          <button type="button" className="cl-btn cl-btn--texto cw-f1-btn-corto" disabled={deshabilitado} onClick={aBuscador}>
            No es mi municipio
          </button>
        </div>
      )}

      {estado === 'buscador' && (
        <div className="cw-f1-m16 cw-f1-col">
          {nota && <p className="cl-pie cl-texto-2 cw-reg-nota">{nota}</p>}
          <div className={nota ? 'cw-f1-m12' : undefined}>
            <BuscadorMunicipios
              id={id}
              etiqueta="Municipio de residencia"
              valor={valor ?? null}
              alCambiar={(m) => alCambiar(m ?? undefined)}
              error={error}
              deshabilitado={deshabilitado}
              enfocar={enfocar}
              ayuda={valor ? `Departamento: ${valor.departamento} · código DANE ${valor.codigoDane}` : undefined}
            />
          </div>
        </div>
      )}
      {error && estado !== 'buscador' && (
        <p className="cl-campo__error cw-f1-m8" id={`${id}-nota`}>
          <Icono nombre="alerta" tam={16} />
          {error}
        </p>
      )}
      {children}
    </section>
  );
}
