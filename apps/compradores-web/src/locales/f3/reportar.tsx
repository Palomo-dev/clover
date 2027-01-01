'use client';

/**
 * C29 · Reportar. Diálogo de 680 que se abre con `?reportar=<objeto>:<id>`
 * desde cualquier pantalla del flujo 3. Al cerrar se quita el parámetro y el foco vuelve al control
 * que lo abrió. Variante «respuesta» para el asistente (C30).
 */
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { fechaHora, type ObjetoReporte } from '@clover/datos-compradores';
import { useRepositorio } from '@/datos/proveedor';
import { AreaTexto, Campo, Casilla } from '@clover/ui-web';
import { Esqueleto, Icono } from '@/locales';
import { avisar, Confirmar, conPunto, miembrosDe, Modal, useEstable } from './comunes';
import { TextoChat } from './chat';
import { useCelular } from './celular';
import { GraciasCelular, ReporteCelular } from './reportar-celular';
import { ReporteRespuesta } from './asistente-celular';

export type ObjetoReportable = ObjetoReporte | 'respuesta' | 'rifa';

const BLOQUEO = 'cw-bloqueo';

/** La pantalla de abajo se entera de que en el reporte también se bloqueó a la persona. */
export function useAlBloquear(id: string | undefined, alBloquear: () => void) {
  const llamar = useRef(alBloquear);
  useEffect(() => {
    llamar.current = alBloquear;
  });
  useEffect(() => {
    const oir = (e: Event) => {
      if (id && (e as CustomEvent<string>).detail === id) llamar.current();
    };
    window.addEventListener(BLOQUEO, oir);
    return () => window.removeEventListener(BLOQUEO, oir);
  }, [id]);
}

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

const ACOSO = 'Acoso o insultos';
const MENOR = 'Creo que es menor de edad';
const MOTIVOS = [
  'Pide pagar por fuera de Clover',
  'Pide datos personales o claves',
  'Se hace pasar por otra persona',
  'La rifa o el premio no son reales',
  ACOSO,
  'Contenido sexual o violento',
  'Es publicidad',
  MENOR,
];
const EXTRA_VIDEO = 'El video no coincide con la rifa';
const EXTRA_GRUPO = 'Organiza compras por fuera de Clover';
const OTRO = 'Otro motivo';
const MOTIVOS_RESPUESTA = ['Tiene datos equivocados', 'No respondió lo que pregunté', 'Me empujó a comprar', OTRO];
const PELIGRO = new Set([ACOSO, MENOR]);

interface Descripcion {
  /** «Mensaje de Motos del Valle S.A.S. · 30/11/2026 · 10:45» */
  titulo: string;
  fecha?: string;
  cita?: string;
  icono?: 'video' | 'perfil';
  /** Casilla extra: bloquear a alguien o salir del grupo. */
  bloquear?: { id: string; nombre: string };
  salirGrupo?: boolean;
  /** Para el avatar, en celular. */
  quien?: { nombre: string; foto?: string | null; rifador?: boolean };
  grupo?: { nombre: string; foto?: string };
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
  const celular = useCelular();
  const esRespuesta = objeto === 'respuesta';
  const [desc, setDesc] = useState<Descripcion | null>(null);
  const [motivo, setMotivo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [capturas, setCapturas] = useState<{ nombre: string; url: string; archivo: File }[]>([]);
  const [errorCarga, setErrorCarga] = useState(false);
  const [sinMotivo, setSinMotivo] = useState(false);
  const [marcado, setMarcado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState(false);
  const [enviado, setEnviado] = useState<{ codigo: string; bloqueo: boolean; ademas: string | null } | null>(null);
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
          return { titulo: `Perfil de ${p.alias}`, icono: 'perfil', bloquear: { id, nombre: p.alias }, quien: { nombre: p.alias, foto: p.foto ?? null } };
        } catch {
          const r = await repo.rifador(id);
          return { titulo: `Perfil de ${r.nombre}`, icono: 'perfil', bloquear: { id, nombre: r.nombre }, quien: { nombre: r.nombre, foto: r.foto ?? null, rifador: true } };
        }
      }
      if (objeto === 'grupo') {
        const g = await repo.grupo(id);
        const c = await repo.conversacion(id).catch(() => null);
        const n = c?.miembros ?? g.miembros.length;
        return { titulo: `Grupo ${g.nombre} · ${miembrosDe(n)}`, salirGrupo: true, grupo: { nombre: g.nombre } };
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
        const el = await repo.videoDescubrir(id).catch(() => null);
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
        evidencia: capturas.map((c) => c.archivo),
      });
      let bloqueo = false;
      if (marcado && desc?.bloquear) {
        bloqueo = await repo.bloquear(desc.bloquear.id).then(() => true, () => false);
        if (bloqueo) window.dispatchEvent(new CustomEvent(BLOQUEO, { detail: desc.bloquear.id }));
      }
      // En celular, «Salir también del grupo» sale de verdad, como en la app.
      let ademas = bloqueo && desc?.bloquear ? conPunto(`También bloqueaste a ${desc.bloquear.nombre}`) : null;
      if (celular && marcado && desc?.salirGrupo) {
        const nombre = desc.grupo?.nombre ?? 'el grupo';
        const salio = await repo.salirDeGrupo(id).then(() => true, () => false);
        if (salio) window.dispatchEvent(new CustomEvent(BLOQUEO, { detail: id }));
        ademas = salio ? conPunto(`También saliste de ${nombre}`) : `No pudimos sacarte de ${nombre}. Sal desde el menú del grupo.`;
      }
      if (esRespuesta) {
        avisar('Gracias. El equipo de Clover revisa esta respuesta.');
        alCerrar();
        return;
      }
      setEnviado({ codigo: r.id, bloqueo, ademas });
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
    setCapturas((c) => [...c, { nombre: f.name, url: URL.createObjectURL(f), archivo: f }].slice(0, 3));
  };

  const preguntaDescartar = (
    <Confirmar
      abierto={descartar}
      alCerrar={() => setDescartar(false)}
      titulo="¿Descartar el reporte?"
      texto="Perderás lo que escribiste."
      peligro
      confirmar={{
        texto: 'Descartar',
        alElegir: () => {
          setDescartar(false);
          alCerrar();
        },
      }}
      cancelar="Seguir reportando"
    />
  );

  if (celular && enviado) return <GraciasCelular codigo={enviado.codigo} ademas={enviado.ademas} alCerrar={alCerrar} />;
  if (celular) {
    const comunes = { motivos, motivo, setMotivo, detalle, setDetalle, enviando, error: errorEnvio, alEnviar: () => void enviar(), alCerrar: intentarCerrar };
    return (
      <>
        {esRespuesta ? (
          <ReporteRespuesta {...comunes} />
        ) : (
          <ReporteCelular
            {...comunes}
            lo={desc}
            peligro={PELIGRO.has(motivo)}
            capturas={capturas}
            alAgregar={agregarCaptura}
            alQuitar={(i) => setCapturas((l) => l.filter((_, j) => j !== i))}
            errorCarga={errorCarga}
            incluyeMensajes={objeto === 'mensaje'}
            casilla={desc?.bloquear ? `Bloquear también a ${desc.bloquear.nombre}` : desc?.salirGrupo ? 'Salir también del grupo' : null}
            marcado={marcado}
            setMarcado={setMarcado}
          />
        )}
        {preguntaDescartar}
      </>
    );
  }

  if (enviado) {
    return (
      <Modal
        abierto
        alCerrar={alCerrar}
        titulo="Gracias por avisar"
        ancho={480}
        pie={
          <button type="button" className="cl-btn" onClick={alCerrar}>
            Listo
          </button>
        }
      >
        <p>
          Lo revisa una persona del equipo de Clover. Tu reporte es el {enviado.codigo}.
          {enviado.bloqueo && desc?.bloquear && ` ${conPunto(`También bloqueaste a ${desc.bloquear.nombre}`)}`}
        </p>
      </Modal>
    );
  }

  return (
    <>
      <Modal
        abierto
        ancho={680}
        alCerrar={intentarCerrar}
        titulo={esRespuesta ? '¿Qué está mal en esta respuesta?' : '¿Qué está mal?'}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={intentarCerrar}>
              Cancelar
            </button>
            <button type="button" className="cl-btn" aria-disabled={!motivo || enviando} disabled={enviando} onClick={() => void enviar()}>
              {enviando ? 'Enviando…' : 'Enviar reporte'}
            </button>
          </>
        }
      >
        <div className="cw-r">
          {!esRespuesta && <p>No le decimos a nadie que fuiste tú.</p>}
          {!esRespuesta && (
            <div className="cw-r__cita">
              {desc ? (
                <>
                  <small>
                    {desc.titulo}
                    {desc.fecha && ` · ${desc.fecha}`}
                  </small>
                  {desc.cita && (
                    <blockquote>
                      <TextoChat texto={desc.cita} />
                    </blockquote>
                  )}
                </>
              ) : (
                <Esqueleto ancho="60%" />
              )}
            </div>
          )}
          <fieldset className="cw-r__motivos" aria-describedby={sinMotivo && !motivo ? idError : undefined}>
            <legend className="cl-oculto">Motivo</legend>
            {sinMotivo && !motivo && (
              <p className="cl-campo__error" id={idError} role="alert">
                <Icono nombre="alerta" tam={16} />
                Elige un motivo para continuar.
              </p>
            )}
            {motivos.map((m) => (
              <label key={m}>
                {m}
                <input className="cw-radio" type="radio" name={`motivo-${idCampo}`} checked={motivo === m} onChange={() => setMotivo(m)} />
              </label>
            ))}
          </fieldset>
          <Campo etiqueta="Cuéntanos más" opcional>
            <AreaTexto valor={detalle} alCambiar={setDetalle} filas={2} maxLength={500} placeholder="Máximo 500 caracteres" />
          </Campo>
          {!esRespuesta && (
            <>
              <div
                className="cw-r__capturas"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  agregarCaptura(e.dataTransfer.files);
                }}
              >
                {capturas.map((c, i) => (
                  <button
                    key={c.url}
                    type="button"
                    className="cw-r__captura"
                    aria-label={`Quitar ${c.nombre}`}
                    onClick={() => setCapturas((l) => l.filter((_, j) => j !== i))}
                    style={{ backgroundImage: `url(${c.url})` }}
                  >
                    <Icono nombre="cerrar" tam={16} />
                  </button>
                ))}
                {capturas.length < 3 && (
                  <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => archivo.current?.click()}>
                    <Icono nombre="imagen" tam={20} />
                    Agregar capturas
                  </button>
                )}
                Hasta 3, JPG o PNG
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
                <p className="cl-campo__error" role="alert">
                  <Icono nombre="alerta" tam={16} />
                  No pudimos subir la imagen. Usa JPG o PNG de hasta 10 MB.
                </p>
              )}
              {desc?.bloquear && (
                <Casilla marcada={marcado} alCambiar={setMarcado}>
                  Bloquear también a {desc.bloquear.nombre}
                </Casilla>
              )}
              {desc?.salirGrupo && (
                <Casilla marcada={marcado} alCambiar={setMarcado}>
                  Salir también del grupo
                </Casilla>
              )}
              <p className="cw-m-letra" role={PELIGRO.has(motivo) ? 'status' : undefined}>
                {objeto === 'mensaje' && 'Incluimos este mensaje y los 10 anteriores. '}
                {PELIGRO.has(motivo) ? <b>Si alguien corre peligro, llama a la línea 123.</b> : 'Si alguien corre peligro, llama a la línea 123.'}
              </p>
            </>
          )}
          {errorEnvio && (
            <p className="cl-campo__error" role="alert">
              <Icono nombre="alerta" tam={16} />
              No pudimos enviar el reporte. Lo que escribiste sigue aquí; intenta de nuevo.
            </p>
          )}
        </div>
      </Modal>
      {preguntaDescartar}
    </>
  );
}
