'use client';

/**
 * C29 · Reportar. Diálogo de 588 (Dialogo de @/locales) que se abre con `?reportar=<objeto>:<id>`
 * desde cualquier pantalla del flujo 3. Al cerrar se quita el parámetro y el foco vuelve al control
 * que lo abrió. Variante «respuesta» para el asistente (C30).
 */
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fechaHora, trozos, type ObjetoReporte } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, Icono } from '@/locales';
import { avisar, Confirmar, useEstable } from './comunes';

export type ObjetoReportable = ObjetoReporte | 'respuesta' | 'rifa';

/** Abre C29 sobre la página actual. */
export function useReportar() {
  const router = useRouter();
  const ruta = usePathname();
  const params = useSearchParams();
  return useCallback(
    (objeto: ObjetoReportable, id: string) => {
      const p = new URLSearchParams(params.toString());
      p.set('reportar', `${objeto}:${id}`);
      router.replace(`${ruta}?${p.toString()}`, { scroll: false });
    },
    [params, ruta, router],
  );
}

const MOTIVOS = [
  'Pide pagar o hablar por fuera de Clover',
  'Parece una estafa o una rifa falsa',
  'Información engañosa del premio o del sorteo',
  'Insultos, acoso o amenazas',
  'Contenido sexual o violento',
  'Se dirige a menores de edad',
  'Se hace pasar por otra persona o empresa',
  'Publicidad o mensajes repetidos',
];
const EXTRA_VIDEO = 'El video no coincide con la rifa';
const EXTRA_GRUPO = 'Organiza compras por fuera de Clover';
const OTRO = 'Otro motivo';
const MOTIVOS_RESPUESTA = ['Tiene datos equivocados', 'No respondió lo que pregunté', 'Me empujó a comprar', OTRO];
const PELIGRO = new Set(['Insultos, acoso o amenazas', 'Se dirige a menores de edad']);

interface Descripcion {
  /** «Mensaje de Motos del Valle S.A.S. · 30/11/2026 · 10:45» */
  titulo: string;
  fecha?: string;
  cita?: string;
  icono?: 'video' | 'perfil';
  /** Casilla extra: bloquear a alguien o salir del grupo. */
  bloquear?: { id: string; nombre: string };
  salirGrupo?: boolean;
}

function leerParametro(valor: string | null): { objeto: ObjetoReportable; id: string } | null {
  if (!valor) return null;
  const i = valor.indexOf(':');
  if (i < 1) return null;
  const objeto = valor.slice(0, i) as ObjetoReportable;
  const id = valor.slice(i + 1);
  const validos: ObjetoReportable[] = ['video', 'perfil', 'mensaje', 'grupo', 'pregunta', 'conversacion', 'respuesta', 'rifa'];
  return validos.includes(objeto) && id ? { objeto, id } : null;
}

/* Solo pinta el primer `DialogoReportar` montado, por si la página y el marco lo montan los dos. */
const montados: string[] = [];
const oyentes = new Set<() => void>();
const avisarMontados = () => oyentes.forEach((o) => o());
function usePrimero(id: string): boolean {
  useEffect(() => {
    montados.push(id);
    avisarMontados();
    return () => {
      montados.splice(montados.indexOf(id), 1);
      avisarMontados();
    };
  }, [id]);
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => montados[0] === id,
    () => false,
  );
}

/**
 * C29 en cualquier pantalla: lee `?reportar=<objeto>:<id>` por sí mismo
 * (video, perfil, mensaje, grupo, pregunta, conversacion, rifa o respuesta).
 * La conversación (`/mensajes/<id>`) y la rifa (`/rifas/<id>`) salen de la ruta si no se pasan.
 */
export function DialogoReportar({ conversacionId, rifaId }: { conversacionId?: string; rifaId?: string } = {}) {
  const params = useSearchParams();
  const router = useRouter();
  const ruta = usePathname();
  const primero = usePrimero(useId());
  const pedido = useMemo(() => leerParametro(params.get('reportar')), [params]);
  const partes = ruta.split('/');
  const conv = conversacionId ?? (partes[1] === 'mensajes' && partes[2] && partes[2] !== 'nuevo-grupo' ? decodeURIComponent(partes[2]) : undefined);
  const rifa = rifaId ?? (partes[1] === 'rifas' && partes[2] ? decodeURIComponent(partes[2]) : undefined);

  const cerrar = useCallback(() => {
    const p = new URLSearchParams(params.toString());
    p.delete('reportar');
    const resto = p.toString();
    router.replace(resto ? `${ruta}?${resto}` : ruta, { scroll: false });
  }, [params, ruta, router]);

  if (!pedido || !primero) return null;
  return (
    <FormularioReporte
      key={`${pedido.objeto}:${pedido.id}`}
      objeto={pedido.objeto}
      id={pedido.id}
      alCerrar={cerrar}
      conversacionId={conv}
      rifaId={rifa}
    />
  );
}

function FormularioReporte({
  objeto,
  id,
  alCerrar,
  conversacionId,
  rifaId,
}: {
  objeto: ObjetoReportable;
  id: string;
  alCerrar: () => void;
  conversacionId?: string;
  rifaId?: string;
}) {
  const repo = useRepositorio();
  const idCampo = useId();
  const idError = useId();
  const esRespuesta = objeto === 'respuesta';
  const [desc, setDesc] = useState<Descripcion | null>(null);
  const [motivo, setMotivo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [capturas, setCapturas] = useState<{ nombre: string; url: string }[]>([]);
  const [errorCarga, setErrorCarga] = useState(false);
  const [sinMotivo, setSinMotivo] = useState(false);
  const [marcado, setMarcado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState(false);
  const [enviado, setEnviado] = useState<{ codigo: string; bloqueo: boolean } | null>(null);
  const [descartar, setDescartar] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);

  // Qué se reporta
  useEffect(() => {
    let vigente = true;
    async function describir(): Promise<Descripcion> {
      if (objeto === 'respuesta') return { titulo: 'Respuesta del Asistente de Clover' };
      if (objeto === 'perfil') {
        try {
          const p = await repo.perfilComprador(id);
          return { titulo: `Perfil de ${p.alias}`, icono: 'perfil', bloquear: { id, nombre: p.alias } };
        } catch {
          const r = await repo.rifador(id);
          return { titulo: `Perfil de ${r.nombre}`, icono: 'perfil', bloquear: { id, nombre: r.nombre } };
        }
      }
      if (objeto === 'grupo') {
        const g = await repo.grupo(id);
        const c = await repo.conversacion(id).catch(() => null);
        const n = c?.miembros ?? g.miembros.length;
        return { titulo: `Grupo ${g.nombre} · ${n} miembros`, salirGrupo: true };
      }
      if (objeto === 'conversacion') {
        const c = await repo.conversacion(id);
        if (c.tipo === 'canal') return { titulo: `Canal ${c.nombre}` };
        return {
          titulo: `Conversación con ${c.nombre}`,
          bloquear: c.contraparteId ? { id: c.contraparteId, nombre: c.nombre } : undefined,
        };
      }
      if (objeto === 'rifa') {
        const { rifa, rifador } = await repo.rifa(id);
        return { titulo: `Rifa ${rifa.nombre} · ${rifador.nombre}`, bloquear: { id: rifador.id, nombre: rifador.nombre } };
      }
      if (objeto === 'video') {
        const lista = await repo.descubrir();
        const el = lista.find((x) => x.video.id === id);
        if (!el) return { titulo: 'Video' };
        return {
          titulo: `Video “${el.video.titulo}” · ${el.rifador.nombre}`,
          icono: 'video',
          bloquear: { id: el.rifador.id, nombre: el.rifador.nombre },
        };
      }
      if (objeto === 'pregunta') {
        if (!rifaId) return { titulo: 'Pregunta' };
        const p = (await repo.preguntas(rifaId)).find((x) => x.id === id);
        return p ? { titulo: `Pregunta de ${p.alias}`, fecha: fechaHora(p.fecha), cita: p.texto } : { titulo: 'Pregunta' };
      }
      // mensaje
      if (!conversacionId) return { titulo: 'Mensaje' };
      const [conv, lista] = await Promise.all([repo.conversacion(conversacionId), repo.mensajes(conversacionId)]);
      const m = lista.find((x) => x.id === id);
      if (!m) return { titulo: 'Mensaje' };
      const autor = m.nombreAutor ?? conv.nombre;
      let bloquear: Descripcion['bloquear'];
      if (conv.tipo === 'grupo') {
        const g = await repo.grupo(conv.id).catch(() => null);
        const miembro = g?.miembros.find((x) => x.alias === autor);
        if (miembro) bloquear = { id: miembro.id, nombre: miembro.alias };
      } else if (conv.contraparteId && conv.tipo !== 'canal') bloquear = { id: conv.contraparteId, nombre: conv.nombre };
      return { titulo: `Mensaje de ${autor}`, fecha: fechaHora(m.fecha), cita: m.texto, bloquear };
    }
    describir()
      .then((d) => vigente && setDesc(d))
      .catch(() => vigente && setDesc({ titulo: objeto === 'mensaje' ? 'Mensaje' : 'Contenido' }));
    return () => {
      vigente = false;
    };
  }, [repo, objeto, id, conversacionId, rifaId]);

  const motivos = esRespuesta
    ? MOTIVOS_RESPUESTA
    : [...MOTIVOS, ...(objeto === 'video' ? [EXTRA_VIDEO] : []), ...(objeto === 'grupo' ? [EXTRA_GRUPO] : []), OTRO];
  const conDatos = Boolean(motivo || detalle.trim() || capturas.length > 0);

  const intentarCerrar = useEstable(() => {
    if (enviado || !conDatos) alCerrar();
    else setDescartar(true);
  });

  const enviar = async () => {
    if (!motivo) {
      setSinMotivo(true);
      return;
    }
    setEnviando(true);
    setErrorEnvio(false);
    try {
      const r = await repo.reportar({
        // `rifa` entra en ObjetoReporte con el cambio de la sesión principal.
        objeto: (esRespuesta ? 'mensaje' : objeto) as ObjetoReporte,
        objetoId: id,
        motivo,
        detalle: detalle.trim() || undefined,
        evidencia: capturas.map((c) => c.nombre),
      });
      let bloqueo = false;
      if (marcado && desc?.bloquear) {
        await repo.bloquear(desc.bloquear.id).catch(() => undefined);
        bloqueo = true;
      }
      if (esRespuesta) {
        avisar('Gracias. El equipo de Clover revisa esta respuesta.');
        alCerrar();
        return;
      }
      setEnviado({ codigo: r.id, bloqueo });
    } catch {
      setErrorEnvio(true);
    } finally {
      setEnviando(false);
    }
  };

  const agregarCaptura = (lista: FileList | null) => {
    const f = lista?.[0];
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type) || f.size > 10 * 1024 * 1024) {
      setErrorCarga(true);
      return;
    }
    setErrorCarga(false);
    setCapturas((c) => [...c, { nombre: f.name, url: URL.createObjectURL(f) }].slice(0, 3));
  };

  if (enviado) {
    return (
      <Dialogo abierto alCerrar={alCerrar} titulo="Recibimos tu reporte" sinCerrar>
        <div className="cw-f3-exito">
          <span className="cl-icono-caja cl-icono-caja--l cl-icono-caja--verde">
            <Icono nombre="verificado" />
          </span>
          <p className="cl-h2" aria-hidden="true">
            Recibimos tu reporte
          </p>
          <p className="cl-cuerpo cl-texto-2">Una persona del equipo de Clover lo revisa. Te contamos el resultado por notificación.</p>
          <p className="cl-dato">Código del reporte: {enviado.codigo}</p>
          {enviado.bloqueo && desc?.bloquear && <p className="cl-cuerpo">También bloqueaste a {desc.bloquear.nombre}.</p>}
          <button type="button" className="cl-btn" style={{ marginTop: 8 }} onClick={alCerrar}>
            Listo
          </button>
        </div>
      </Dialogo>
    );
  }

  return (
    <>
      <Dialogo
        abierto
        alCerrar={intentarCerrar}
        titulo={esRespuesta ? '¿Qué está mal en esta respuesta?' : 'Reportar'}
        pie={
          <>
            {errorEnvio && (
              <p className="cl-campo__error cw-f3-error-pie" role="alert">
                <Icono nombre="alerta" tam={16} />
                No pudimos enviar el reporte. Lo que escribiste sigue aquí; intenta de nuevo.
              </p>
            )}
            <button
              type="button"
              className={`cl-btn${motivo ? '' : ' cw-f3-inactivo'}`}
              aria-disabled={!motivo || enviando}
              disabled={enviando}
              onClick={() => void enviar()}
            >
              {enviando ? 'Enviando…' : 'Enviar el reporte'}
            </button>
          </>
        }
      >
        <div className={`cw-f3-modal__cuerpo${esRespuesta ? '' : ' cw-f3-modal__cuerpo--alto'}`}>
          {!esRespuesta && (
            <div className="cw-f3-reportado">
              {desc ? (
                <>
                  <p className="cl-pie">
                    {desc.titulo}
                    {desc.fecha && (
                      <>
                        {' · '}
                        <span className="cl-mono">{desc.fecha}</span>
                      </>
                    )}
                  </p>
                  {desc.cita && (
                    <blockquote className="cl-cuerpo">
                      {trozos(desc.cita).map((t, i) =>
                        t.oculto ? (
                          <span key={i} className="cl-dato-oculto">
                            {t.texto}
                          </span>
                        ) : (
                          <span key={i}>{t.texto}</span>
                        ),
                      )}
                    </blockquote>
                  )}
                </>
              ) : (
                <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: '60%' }} />
              )}
            </div>
          )}
          <fieldset className="cw-f3-motivos" aria-describedby={sinMotivo && !motivo ? idError : undefined}>
            <legend className="cl-h3">{esRespuesta ? 'Motivo' : '¿Qué pasa?'}</legend>
            {sinMotivo && !motivo && (
              <p className="cl-campo__error" id={idError} role="alert">
                <Icono nombre="alerta" tam={16} />
                Elige un motivo para continuar.
              </p>
            )}
            {motivos.map((m) => (
              <label key={m} className="cl-casilla">
                <input type="radio" name={`motivo-${idCampo}`} checked={motivo === m} onChange={() => setMotivo(m)} />
                <span className="cl-casilla__texto">{m}</span>
              </label>
            ))}
          </fieldset>
          {PELIGRO.has(motivo) && (
            <div className="cl-aviso cl-aviso--exito" role="status">
              <Icono nombre="info" />
              <p className="cl-cuerpo">Si alguien está en peligro, llama a la línea de emergencias 123.</p>
            </div>
          )}
          <div className="cl-campo">
            <div className="cw-f3-fila cw-f3-fila--entre">
              <label className="cl-campo__etiqueta" htmlFor={idCampo}>
                Cuéntanos más (opcional)
              </label>
              <span className="cl-pie cl-mono cl-texto-2">{detalle.length}/500</span>
            </div>
            <div className="cl-entrada">
              <textarea
                id={idCampo}
                rows={4}
                maxLength={500}
                value={detalle}
                onChange={(e) => setDetalle(e.target.value)}
                placeholder="¿Qué pasó? Fechas, montos o lo que nos ayude a revisar."
                style={{ resize: 'none' }}
              />
            </div>
          </div>
          {!esRespuesta && (
            <>
              <div className="cw-f3-pila">
                <h3 className="cl-h3">Evidencia (opcional)</h3>
                <div
                  className="cw-f3-cargas"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    agregarCaptura(e.dataTransfer.files);
                  }}
                >
                  {[0, 1, 2].map((i) => {
                    const c = capturas[i];
                    return c ? (
                      <button
                        key={i}
                        type="button"
                        className="cw-f3-carga cw-f3-carga--llena"
                        aria-label={`Quitar ${c.nombre}`}
                        onClick={() => setCapturas((l) => l.filter((_, j) => j !== i))}
                        style={{ backgroundImage: `url(${c.url})` }}
                      >
                        <Icono nombre="cerrar" tam={16} />
                      </button>
                    ) : (
                      <button
                        key={i}
                        type="button"
                        className="cw-f3-carga"
                        aria-label="Agregar captura"
                        aria-describedby={errorCarga ? `${idError}-carga` : undefined}
                        onClick={() => archivo.current?.click()}
                      >
                        <Icono nombre="mas" />
                      </button>
                    );
                  })}
                  <input
                    ref={archivo}
                    type="file"
                    accept="image/jpeg,image/png"
                    hidden
                    onChange={(e) => {
                      agregarCaptura(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
                {errorCarga && (
                  <p className="cl-campo__error" id={`${idError}-carga`} role="alert">
                    <Icono nombre="alerta" tam={16} />
                    No pudimos subir la imagen. Usa JPG o PNG de hasta 10 MB.
                  </p>
                )}
                <p className="cl-campo__ayuda">Hasta 3 capturas de pantalla.</p>
                {objeto === 'mensaje' && (
                  <p className="cl-pie cl-texto-2">Incluimos este mensaje y los 10 anteriores de la conversación.</p>
                )}
              </div>
              {desc?.bloquear && (
                <label className="cl-casilla">
                  <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />
                  <span className="cl-casilla__texto">Bloquear también a {desc.bloquear.nombre}</span>
                </label>
              )}
              {desc?.salirGrupo && (
                <label className="cl-casilla">
                  <input type="checkbox" checked={marcado} onChange={(e) => setMarcado(e.target.checked)} />
                  <span className="cl-casilla__texto">Salir también del grupo</span>
                </label>
              )}
              <p className="cw-f3-nota">
                <Icono nombre="candado" />
                No le decimos a nadie que fuiste tú.
              </p>
            </>
          )}
        </div>
      </Dialogo>
      <Confirmar
        abierto={descartar}
        alCerrar={() => setDescartar(false)}
        titulo="¿Descartar el reporte?"
        texto="Perderás lo que escribiste."
        confirmar={{
          texto: 'Descartar',
          alElegir: () => {
            setDescartar(false);
            alCerrar();
          },
        }}
        cancelar="Seguir reportando"
      />
    </>
  );
}
