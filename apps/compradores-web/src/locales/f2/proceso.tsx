'use client';

/**
 * Columna del proceso (nuevo, cweb/f2): premio, barra «N de 3 pasos», pasos con avance y ayuda.
 * Es la misma en C12, C13 y C14 para que se lean como un solo trámite.
 */
import type { ReactNode } from 'react';
import { fecha, type Reclamo, type Rifa, type Rifador } from '@clover/datos-compradores';
import { Cargando, Esqueleto, Icono } from '@/locales';
import { minuscula, premioCorto } from './formato';
import { pasosHechos } from './premio';

type EstadoVisual = 'disponible' | 'en-curso' | 'bloqueado' | 'hecho';

interface PasoVista {
  num: 1 | 2 | 3;
  titulo: string;
  estado: EstadoVisual;
  estadoTexto: ReactNode;
  texto: ReactNode;
}

export function pasosDelPremio(r: Reclamo, rifa: Rifa, rifador: Rifador, pantalla: 'premio' | 'identidad' | 'entrega'): PasoVista[] {
  const e = r.entrega;
  const { identidad, entrega, declaracion } = r.pasos;
  const detalle = pantalla === 'premio';

  const p1: PasoVista = {
    num: 1,
    titulo: 'Verifica tu identidad',
    estado: identidad === 'hecho' ? 'hecho' : pantalla === 'identidad' ? 'en-curso' : 'disponible',
    estadoTexto:
      identidad === 'hecho' && r.fechas?.identidad ? (
        <>
          Hecho · <span className="cl-mono">{fecha(r.fechas.identidad)}</span>
        </>
      ) : (
        { pendiente: 'Por hacer', en_revision: 'En revisión', rechazado: 'Rechazada', hecho: 'Hecho' }[identidad]
      ),
    texto: 'Foto de tu cédula por ambas caras y una selfie. Toma unos 3 minutos.',
  };
  if (detalle && identidad === 'en_revision') p1.texto = 'Recibimos tus fotos. Te avisamos en menos de 24 horas.';
  if (detalle && identidad === 'rechazado') p1.texto = 'La foto del respaldo de la cédula está borrosa y no se leen los datos.';

  const p2: PasoVista = {
    num: 2,
    titulo: 'Coordina la entrega',
    estado: 'bloqueado',
    estadoTexto: 'Después del paso 1',
    texto: `Acuerda fecha, hora y lugar con ${rifador.nombre}${rifador.nombre.endsWith('.') ? '' : '.'}`,
  };
  if (identidad === 'hecho') {
    if (entrega === 'hecho' && e) {
      p2.estado = 'hecho';
      p2.estadoTexto = (
        <>
          Hecho · Entrega el <span className="cl-mono">{fecha(e.fecha)}</span>, {minuscula(e.franja)}.
        </>
      );
    } else {
      p2.estado = pantalla === 'entrega' ? 'en-curso' : 'disponible';
      p2.estadoTexto = e && !e.acordada ? 'Propuesta nueva' : 'Por hacer';
      if (detalle && e && !e.acordada)
        p2.texto = (
          <>
            {rifador.nombre} propuso entregarte {premioCorto(rifa)} el <span className="cl-mono">{fecha(e.fecha)}</span>, {minuscula(e.franja)}.
          </>
        );
    }
  }

  const p3: PasoVista = {
    num: 3,
    titulo: 'Firma la declaración jurada',
    estado: 'bloqueado',
    estadoTexto: 'Después del paso 2',
    texto: 'Declaras que recibiste el premio y que eres la titular del boleto. Se firma el día de la entrega.',
  };
  if (entrega === 'hecho') {
    p3.estado = declaracion === 'hecho' ? 'hecho' : pantalla === 'entrega' ? 'en-curso' : 'disponible';
    p3.estadoTexto =
      declaracion === 'hecho' && r.fechas?.declaracion ? (
        <>
          Hecho · <span className="cl-mono">{fecha(r.fechas.declaracion)}</span>
        </>
      ) : declaracion === 'hecho' ? (
        'Hecho'
      ) : declaracion === 'en_revision' ? (
        'En revisión'
      ) : (
        'Por hacer'
      );
  }
  return [p1, p2, p3];
}

export function ColumnaProceso({
  rifa,
  rifador,
  reclamo,
  pantalla,
  ayuda,
}: {
  rifa: Rifa;
  rifador: Rifador;
  reclamo: Reclamo;
  pantalla: 'premio' | 'identidad' | 'entrega';
  ayuda: ReactNode;
}) {
  const hechos = pasosHechos(reclamo);
  const pct = hechos === 3 ? 100 : hechos * 33;
  const pasos = pasosDelPremio(reclamo, rifa, rifador, pantalla);
  return (
    <aside className="cw-c4 cw-f2-proceso cw-fija" aria-label="Pasos para reclamar tu premio">
      <div className="cl-foto" aria-hidden="true">
        <Icono nombre="premio" tam={48} />
        <span className="cl-foto__nota">Foto del premio</span>
      </div>
      <div className="cw-f2-proceso__premio">
        <h2 className="cl-h3">{rifa.nombre}</h2>
        <span className="cl-etiqueta cl-etiqueta--ganador">
          <Icono nombre="ganador" />
          Ganador
        </span>
      </div>
      <div className="cw-f2-proceso__avance">
        <div className="cl-progreso">
          <div
            className="cl-progreso__barra"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={3}
            aria-valuenow={hechos}
            aria-label={`${hechos} de 3 pasos`}
          >
            <span style={{ ['--valor' as string]: `${pct}%` }} />
          </div>
          <div className="cl-progreso__texto">
            <span>
              <b>{hechos}</b> de 3 pasos
            </span>
          </div>
        </div>
      </div>
      <ol className="cw-f2-pasos">
        {pasos.map((p) => (
          <li
            key={p.num}
            className={`cw-f2-paso${p.estado === 'disponible' ? '' : ` is-${p.estado}`}`}
            aria-current={p.estado === 'en-curso' ? 'step' : undefined}
          >
            <span className="cw-f2-paso__num" aria-hidden="true">
              {p.estado === 'hecho' ? <Icono nombre="check" /> : p.num}
            </span>
            <div>
              <p className="cw-f2-paso__titulo">
                <span className="cl-oculto">Paso {p.num}: </span>
                {p.titulo}
              </p>
              <p className="cw-f2-paso__estado">{p.estadoTexto}</p>
              <p className="cw-f2-paso__texto">{p.texto}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="cw-f2-proceso__ayuda">{ayuda}</div>
    </aside>
  );
}

export function EsqueletoProceso() {
  return (
    <Cargando etiqueta="Cargando">
      <div className="cw-reticula" aria-hidden="true">
        <div className="cw-c4 cl-pila cl-pila--5">
          <Esqueleto ancho="100%" alto={172} />
          <Esqueleto ancho={240} alto={20} />
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '32px 1fr', gap: 16 }}>
              <Esqueleto ancho={32} alto={32} />
              <div className="cl-pila" style={{ gap: 8 }}>
                <Esqueleto ancho={180} alto={16} />
                <Esqueleto ancho="90%" alto={12} />
              </div>
            </div>
          ))}
        </div>
        <div className="cw-f2-panel cl-pila cl-pila--5">
          <Esqueleto ancho={480} alto={43} />
          <Esqueleto ancho={420} alto={16} />
          <Esqueleto ancho={360} alto={16} />
        </div>
      </div>
    </Cargando>
  );
}

