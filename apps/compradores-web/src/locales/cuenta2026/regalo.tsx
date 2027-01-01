'use client';

/**
 * Un regalo, en el paso en que va (tableros Regalo*). El paso sale de `etapaRegalo`: lo decide el servidor con sus
 * plazos y aquí solo se pinta. Diálogos: cómo se elige, reglas, la prueba del envío, confirmar y «No me ha llegado».
 */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cadaTanto } from '@clover/tokens/red';
import {
  ErrorDatos,
  MAXIMO_DETALLE_REGALO,
  MAXIMO_INFORMACION_REGALO,
  arreglarHasta,
  confirmarHasta,
  etapaRegalo,
  fecha,
  fechaHora,
  hora,
  miles,
  nombreMedioRegalo,
  pasaAPersonaEn,
  pesos,
  respondeCloverHasta,
  validarInformacion,
  validarNoLlego,
  PLAZOS_REGALO,
  type MiRegalo,
  type MotivoNoLlego,
  type Regalo,
} from '@clover/datos-compradores';
import { AreaTexto, Campo, Icono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useDescargar } from '@/datos/documentos';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Marco, Migas, Pagina } from '@/locales';
import { Avisos, Modal, avisar } from '../f3/comunes';
import { errorDeArchivo } from '../f2/carga';
import { DatosCelular, EnlaceCelular, useCelular } from '../f2/celular';
import { Historia, type PasoHistoria } from '../f2/comunes';
import { HojaArchivo } from '../f2/entrega-celular';
import { useRequiereSesion } from '../f2/piezas';
import { InvitaCelular, useInvitar } from '../f2/sin-sesion';
import { BarraAccion, Cargando, Columnas, Esqueleto, EstadoCentrado, EstadoErrorCarga } from '../kit';
import { CentradoCelular, EsperandoCelular, NoCargoCelular, PantallaRegalo, RegaloCelular } from './regalo-celular';
import {
  BloqueRegalo,
  DialogoAzar,
  DialogoReglas,
  FilaRegalo,
  FotoPrivada,
  Lista,
  NotaRegalo,
  TarjetaRifaRegalo,
  cuando,
  diaSemana,
  enFrase,
  mensajeError,
  nombreCorto,
  rutaEscribir,
  rutaRegalo,
  tituloMio,
  useRifaDelRegalo,
} from './regalo-piezas';

type Capa = 'azar' | 'reglas' | 'prueba' | 'confirmar' | 'no-llego' | 'informacion' | null;

const diaHora = (iso: string) => `${fecha(iso)} · ${hora(iso)}`;

/** Dónde tiene que mirar la persona antes de responder. */
export function dondeMirar(r: Regalo): string {
  if (r.tipo === 'bono') return 'Mira tu correo antes de responder.';
  if (r.tipo === 'producto') return 'Revisa que esté completo antes de responder.';
  const m = r.mio?.datos?.medio;
  return m === 'nequi' || m === 'daviplata' ? `Mira tu ${nombreMedioRegalo(m)} antes de responder.` : 'Mira tu cuenta antes de responder.';
}

/** «*** 3333», «lau***@ejemplo.com» o la ciudad: nunca el dato completo. */
export function destinoTapado(m: MiRegalo | undefined): string {
  const d = m?.datos;
  if (!d) return '';
  if (d.correo) return d.correo.replace(/^(.{1,3})[^@]*/, '$1***');
  if (d.numero) return `*** ${d.numero.slice(-4)}`;
  if (d.llave) return `*** ${d.llave.slice(-4)}`;
  return d.ciudad ?? '';
}

/** La imagen que subió el rifador o, si no hay o no carga, la constancia con lo mínimo. */
function PapelPrueba({ regalo }: { regalo: Regalo }) {
  const m = regalo.mio;
  const archivo = m?.prueba?.archivo;
  const papel = (
    <span className="cw-papel">
      <span>
        <Icono nombre="check" tamano={24} />
        <b>{regalo.tipo === 'producto' ? tituloMio(m?.que ?? regalo.que) : pesos(regalo.valor)}</b>
        {m?.prueba && <small>{diaHora(m.prueba.subidaEn)}</small>}
        {destinoTapado(m) && <small>Para {destinoTapado(m)}</small>}
      </span>
    </span>
  );
  return archivo?.esImagen ? <FotoPrivada ruta={archivo.ruta} etiqueta="Lo que subió el rifador como prueba del envío" siFalla={papel} /> : papel;
}

/** RegaloConfirmar */
function DialogoConfirmar({ regalo, abierto, alCerrar, alListo }: { regalo: Regalo; abierto: boolean; alCerrar: () => void; alListo: (r: Regalo) => void }) {
  const repo = useRepositorio();
  const [mensaje, setMensaje] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const enviar = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      alListo(await repo.confirmarRegalo(regalo.id, { ...(mensaje.trim() ? { mensaje: mensaje.trim() } : {}), mostrar }));
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos guardar tu respuesta. Intenta otra vez.'));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="¿Llegó completo?"
      pie={
        <div className="cw-pie26">
          <button type="button" className="cl-btn cl-btn--compra" disabled={ocupado} onClick={() => void enviar()}>
            Sí, lo recibí completo
          </button>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alCerrar}>
            Volver
          </button>
        </div>
      }
    >
      <p>Al confirmar, el regalo queda cerrado y no se puede deshacer.</p>
      <Campo etiqueta="Déjale unas palabras" opcional>
        <AreaTexto valor={mensaje} alCambiar={setMensaje} maxLength={200} filas={2} />
      </Campo>
      <div className="cw-caja26">
        <span>
          <b>Mostrarlo en su perfil</b>
          <small>Sale como {regalo.mio?.alias ?? 'tu alias'}, sin el valor</small>
        </span>
        <input type="checkbox" role="switch" className="cl-interruptor" aria-label="Mostrarlo en su perfil" checked={mostrar} onChange={(e) => setMostrar(e.target.checked)} />
      </div>
      {fallo && <Fallo>{fallo}</Fallo>}
    </Modal>
  );
}

const Fallo = ({ children }: { children: ReactNode }) => (
  <p className="cw-fallo26" role="alert">
    <Icono nombre="alerta" tamano={20} />
    {children}
  </p>
);

/** Qué pudo pasar, según el tipo de regalo. */
export function motivosNoLlego(r: Regalo): { id: MotivoNoLlego; texto: string; apoyo?: string }[] {
  const m = r.mio?.datos?.medio;
  const donde = r.tipo === 'bono' ? 'tu correo' : m === 'nequi' || m === 'daviplata' ? nombreMedioRegalo(m) : 'tu cuenta';
  return [
    r.tipo === 'producto'
      ? { id: 'no_veo', texto: 'No me ha llegado', apoyo: 'Nadie lo entregó en mi dirección' }
      : { id: 'no_veo', texto: r.tipo === 'bono' ? 'No veo el bono' : 'No veo la plata', apoyo: `Revisé ${donde} y no aparece` },
    { id: 'llego_menos', texto: 'Llegó menos de lo prometido' },
    { id: 'datos_mal', texto: 'Mis datos estaban mal' },
    { id: 'otra', texto: 'Otra cosa' },
  ];
}

/** RegaloNoLlego */
function DialogoNoLlego({ regalo, abierto, alCerrar, alListo }: { regalo: Regalo; abierto: boolean; alCerrar: () => void; alListo: (r: Regalo) => void }) {
  const celular = useCelular();
  const repo = useRepositorio();
  const [motivo, setMotivo] = useState<MotivoNoLlego | null>('no_veo');
  const [detalle, setDetalle] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const enviar = async () => {
    const falta = validarNoLlego(motivo, detalle);
    if (falta || !motivo) return setFallo(falta);
    setOcupado(true);
    setFallo(null);
    try {
      alListo(await repo.avisarRegaloNoLlego(regalo.id, { motivo, ...(detalle.trim() ? { detalle: detalle.trim() } : {}) }));
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos enviar tu aviso. Intenta otra vez.'));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="¿Qué pasó?"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" disabled={ocupado} onClick={() => void enviar()}>
          Avisar
        </button>
      }
    >
      <div role="radiogroup" aria-label="¿Qué pasó?" className="cw-opciones26">
        {motivosNoLlego(regalo).map((o) => (
          <label key={o.id} className="cw-pop__fila">
            <span className="cw-pop__texto">
              <b>{o.texto}</b>
              {o.apoyo && <small>{o.apoyo}</small>}
            </span>
            <input type="radio" name="motivo" className="cw-radio" checked={motivo === o.id} onChange={() => setMotivo(o.id)} />
          </label>
        ))}
      </div>
      <Campo etiqueta="Cuéntanos" opcional={motivo !== 'otra'} {...(detalle || !celular ? { ayuda: `${detalle.length} de ${MAXIMO_DETALLE_REGALO}` } : {})}>
        <AreaTexto valor={detalle} alCambiar={setDetalle} maxLength={MAXIMO_DETALLE_REGALO} filas={2} placeholder="Máximo 200 caracteres" />
      </Campo>
      {fallo && <Fallo>{fallo}</Fallo>}
    </Modal>
  );
}

/** RegaloComprobante */
function DialogoPrueba({ regalo, abierto, alCerrar }: { regalo: Regalo; abierto: boolean; alCerrar: () => void }) {
  const celular = useCelular();
  const m = regalo.mio;
  const archivo = m?.prueba?.archivo;
  const { descargar, ocupado } = useDescargar();
  const [fallo, setFallo] = useState<string | null>(null);
  const datos: [string, string][] = [
    ['Enviado', m?.prueba ? diaHora(m.prueba.subidaEn) : ''],
    ['Valor', pesos(regalo.valor)],
    ['Desde', m?.datos?.medio ? nombreMedioRegalo(m.datos.medio) : nombreCorto(regalo.rifador)],
    ['Para', destinoTapado(m)],
  ];
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Prueba del envío"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
          Cerrar
        </button>
      }
    >
      <PapelPrueba regalo={regalo} />
      {celular ? (
        <DatosCelular pares={datos.filter(([, v]) => v).map(([rotulo, valor]) => ({ rotulo, valor }))} />
      ) : (
        <dl className="cw-datos26">
          {datos
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
      )}
      {archivo && !archivo.esImagen && (
        <button type="button" className="cl-enlace" disabled={ocupado} onClick={() => void descargar(archivo.ruta).then(setFallo)}>
          {ocupado ? 'Bajando…' : 'Abrir el archivo'}
        </button>
      )}
      {fallo && <Fallo>{fallo}</Fallo>}
      {(m?.prueba?.revisado.length ?? 0) > 0 && (
        <ul className="cw-revisado">
          {m?.prueba?.revisado.map((x) => (
            <li key={x.texto} className={x.cumplido ? '' : 'is-no'}>
              <Icono nombre={x.cumplido ? 'check' : 'alerta'} tamano={20} />
              {x.texto}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** «Agregar información»: algo más sobre un regalo en revisión, con texto, foto o los dos. */
function DialogoInformacion({ regalo, abierto, alCerrar, alListo }: { regalo: Regalo; abierto: boolean; alCerrar: () => void; alListo: (r: Regalo) => void }) {
  const celular = useCelular();
  const [eligiendo, setEligiendo] = useState(false);
  const repo = useRepositorio();
  const entrada = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [foto, setFoto] = useState<{ archivo: File; url: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const quedan = regalo.mio?.informacionQuedan;
  const elegir = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type) || errorDeArchivo(f)) return setFallo('Usa una foto JPG o PNG de hasta 10 MB.');
    setFallo(null);
    setFoto({ archivo: f, url: URL.createObjectURL(f) });
  };
  const enviar = async () => {
    const falta = validarInformacion(texto, foto !== null);
    if (falta) return setFallo(falta);
    setOcupado(true);
    setFallo(null);
    try {
      const limpio = texto.trim();
      const r = await repo.agregarInformacionRegalo(regalo.id, {
        ...(limpio ? { texto: limpio } : {}),
        ...(foto ? { archivo: { nombre: foto.archivo.name, tamano: foto.archivo.size, contenido: foto.archivo } } : {}),
      });
      setTexto('');
      setFoto(null);
      alListo(r);
      avisar(celular ? 'Listo. Ya lo pueden ver.' : 'Listo. Quien revisa tu caso ya lo ve.');
    } catch (e) {
      setFallo(mensajeError(e, 'No pudimos enviarlo. Intenta otra vez.'));
    } finally {
      setOcupado(false);
    }
  };
  if (celular && eligiendo)
    return (
      <HojaArchivo
        abierta={abierto}
        titulo="Agregar una foto"
        soloFotos
        alCerrar={() => setEligiendo(false)}
        alElegir={(f) => {
          setEligiendo(false);
          elegir(f);
        }}
      />
    );
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Agregar información"
      pie={
        <button type="button" className="cl-btn cl-btn--bloque" disabled={ocupado} onClick={() => void enviar()}>
          {ocupado ? 'Enviando…' : 'Enviar'}
        </button>
      }
    >
      <div className="cw-rgl__campos">
      <p>
        Lo ven el rifador y la persona de Clover que revisa tu caso.
        {quedan ? ` Puedes agregar ${quedan === 1 ? 'una vez más' : `${quedan} veces más`}.` : ''}
      </p>
      <Campo etiqueta="Cuéntanos" {...(texto || !celular ? { ayuda: `${texto.length} de ${MAXIMO_INFORMACION_REGALO}` } : {})}>
        <AreaTexto valor={texto} alCambiar={setTexto} maxLength={MAXIMO_INFORMACION_REGALO} filas={3} />
      </Campo>
      {foto && <FotoPrivada ruta={foto.url} etiqueta="La foto que vas a enviar" />}
      {celular && foto ? (
        <EnlaceCelular alTocar={() => setFoto(null)}>Quitar la foto</EnlaceCelular>
      ) : (
        <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={() => (foto ? setFoto(null) : celular ? setEligiendo(true) : entrada.current?.click())}>
          <Icono nombre={foto ? 'eliminar' : celular ? 'camara' : 'imagen'} tamano={20} />
          {foto ? 'Quitar la foto' : 'Agregar una foto'}
        </button>
      )}
      <input
        ref={entrada}
        type="file"
        accept="image/jpeg,image/png"
        aria-label="Agregar una foto"
        hidden
        onChange={(e) => {
          elegir(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {fallo && <Fallo>{fallo}</Fallo>}
      </div>
    </Modal>
  );
}

/** Mientras se elige: una luz distinta cada segundo, sin decir nada de quién va ganando. */
function Rejilla() {
  const [luz, setLuz] = useState([13, 48]);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const i = window.setInterval(() => setLuz(([a = 0, b = 0]) => [(a * 5 + 17) % 112, (b * 3 + 41) % 112]), 900);
    return () => window.clearInterval(i);
  }, []);
  return (
    <span className="cw-rgl__rejilla" aria-hidden="true">
      {Array.from({ length: 112 }, (_, i) => (
        <i key={i} className={luz.includes(i) ? 'is-luz' : undefined} />
      ))}
    </span>
  );
}

function Contenido({ regalo, poner }: { regalo: Regalo; poner: (r: Regalo) => void }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const ahora = new Date();
  const etapa = etapaRegalo(regalo, ahora);
  const de = useRifaDelRegalo(regalo);
  const [capa, setCapa] = useState<Capa>(null);
  const cerrar = () => setCapa(null);
  const m = regalo.mio;
  const quien = nombreCorto(regalo.rifador);
  const boleto = de.boleto ? `/boletos/${de.boleto.id}` : '/boletos';
  const datos = rutaRegalo(regalo.id, '/datos');
  const escribir = rutaEscribir(de.rifadorId);

  // Mientras se elige, se vuelve a preguntar cada 5 segundos.
  useEffect(() => {
    if (etapa !== 'eligiendo') return;
    return cadaTanto(() => void repo.regalo(regalo.id).then(poner, () => undefined), 5000);
  }, [etapa, repo, regalo.id, poner]);

  const listo = (r: Regalo) => {
    cerrar();
    poner(r);
    window.scrollTo?.({ top: 0 });
  };
  const [avisando, setAvisando] = useState(false);
  const pedirAviso = async (si: boolean) => {
    setAvisando(true);
    try {
      poner(await repo.avisarmeRegalo(regalo.id, si));
      avisar(si ? `Te avisamos el ${diaSemana(regalo.eligeEn)}${celular ? ', cuando elijan' : ` a las ${hora(regalo.eligeEn)}`}.` : 'Listo, ya no te avisamos de este regalo.');
    } catch (e) {
      avisar(mensajeError(e, 'No pudimos guardarlo. Intenta otra vez.'), 'error');
    } finally {
      setAvisando(false);
    }
  };
  const capas = (
    <>
      <DialogoAzar abierto={capa === 'azar'} alCerrar={cerrar} />
      <DialogoReglas abierto={capa === 'reglas'} alCerrar={cerrar} />
      {m && (
        <>
          <DialogoPrueba regalo={regalo} abierto={capa === 'prueba'} alCerrar={cerrar} />
          <DialogoConfirmar regalo={regalo} abierto={capa === 'confirmar'} alCerrar={cerrar} alListo={listo} />
          <DialogoNoLlego regalo={regalo} abierto={capa === 'no-llego'} alCerrar={cerrar} alListo={listo} />
          <DialogoInformacion regalo={regalo} abierto={capa === 'informacion'} alCerrar={cerrar} alListo={listo} />
        </>
      )}
      <Avisos />
    </>
  );

  if (celular)
    return <RegaloCelular regalo={regalo} de={de} abrir={setCapa} avisando={avisando} pedirAviso={(si) => void pedirAviso(si)} mirar={dondeMirar(regalo)} papel={<PapelPrueba regalo={regalo} />} hojas={capas} />;

  /* Los que son una sola cosa, en el centro. */
  if (etapa === 'no_saliste' || etapa === 'vencio' || etapa === 'cancelado' || etapa === 'recibido' || etapa === 'sin_participar') {
    const verBoleto = (clase = '') => (
      <Link className={`cl-btn ${clase}`} href={boleto}>
        Ver mi boleto
      </Link>
    );
    const juega = de.boleto && de.rifa ? `Tu boleto ${de.boleto.numero} sigue jugando por ${regalo.rifa.nombre} el ${fecha(de.rifa.fechaSorteo)}.` : 'Tu boleto sigue jugando.';
    return (
      <Marco activa="boletos" pie celular={{ atras: '/perfil/regalos' }}>
        <Pagina className={`cw-llena cw-regalo-fin${etapa === 'recibido' ? ' cw-regalo-fin--trebol' : ''}`}>
          {etapa === 'recibido' && m ? (
            <EstadoCentrado
              icono="regalo"
              titulo="Que lo disfrutes"
              texto={`${m.cerradoEn ? `Confirmaste tu ${enFrase(m.que)} el ${fecha(m.cerradoEn)}.` : `Ya recibiste tu ${enFrase(m.que)}.`}${m.datosSeBorranEn ? ` Tus datos se borran el ${fecha(m.datosSeBorranEn)}.` : ''}`}
              acciones={
                <>
                  <Link className="cl-btn" href="/perfil/regalos">
                    Ver mis regalos
                  </Link>
                  {verBoleto('cl-btn--secundario')}
                </>
              }
            />
          ) : etapa === 'no_saliste' ? (
            <EstadoCentrado
              icono="regalo"
              titulo="Esta vez no saliste"
              texto={`${regalo.cantidad === 1 ? 'El regalo fue para otra persona.' : `Los ${regalo.cantidad} ${regalo.tipo === 'bono' ? 'bonos' : 'regalos'} fueron para otras personas.`} ${juega}`}
              acciones={
                <>
                  {verBoleto()}
                  {regalo.conPrueba && (
                    <Link className="cl-btn cl-btn--secundario" href={rutaRegalo(regalo.id, '/prueba')}>
                      Cómo se eligió
                    </Link>
                  )}
                </>
              }
            />
          ) : etapa === 'vencio' ? (
            <EstadoCentrado
              tono="error"
              icono="reloj"
              titulo="Este regalo pasó a otra persona"
              texto={`Te avisamos 3 veces y no recibimos tus datos ${m?.datosHasta ? `antes del ${fecha(m.datosHasta)}` : 'a tiempo'}. Tu boleto sigue jugando.`}
              acciones={
                <>
                  {verBoleto()}
                  <Link className="cl-btn cl-btn--secundario" href="/perfil/cuenta#notificaciones">
                    Revisar mis avisos
                  </Link>
                </>
              }
            />
          ) : etapa === 'cancelado' ? (
            <EstadoCentrado
              tono="error"
              icono="regalo"
              titulo="Este regalo ya no se hace"
              texto={`${quien} lo canceló antes de elegir. Tu boleto y tus opciones de ganar ${regalo.rifa.nombre} no cambian.`}
              acciones={
                <>
                  {verBoleto()}
                  <Link className="cl-btn cl-btn--secundario" href={escribir}>
                    Escribirle al rifador
                  </Link>
                </>
              }
            />
          ) : (
            <EstadoCentrado
              icono="regalo"
              titulo={regalo.que}
              texto={`Es para quienes ya compraron un boleto de ${regalo.rifa.nombre}.`}
              acciones={
                <Link className="cl-btn" href={`/rifas/${regalo.rifa.id}`}>
                  Ver la rifa
                </Link>
              }
            />
          )}
        </Pagina>
        {capas}
      </Marco>
    );
  }

  const filaEscribir = <FilaRegalo icono="mensajes" titulo="Escribirle al rifador" href={escribir} />;
  const filaPrueba = regalo.conPrueba && <FilaRegalo icono="azar" titulo="Cómo se eligió" apoyo={regalo.id} href={rutaRegalo(regalo.id, '/prueba')} />;
  const aparte = <p className="cw-regalo__aparte">Es un regalo aparte. No es el premio de la rifa ni cambia tus opciones de ganarlo.</p>;
  const historia: PasoHistoria[] = m
    ? [
        { titulo: 'Te salió el regalo', texto: diaHora(m.elegidoEn), estado: 'hecho' },
        { titulo: 'Dejaste tus datos', estado: 'hecho' },
      ]
    : [];

  let bloque: ReactNode;
  let resto: ReactNode = null;
  /** En celular van en la barra de abajo. */
  let acciones: ReactNode = null;
  let barra: ReactNode = undefined;
  let lateral: ReactNode = (
    <>
      <TarjetaRifaRegalo regalo={regalo} de={de} />
      <Lista>
        {filaEscribir}
        {filaPrueba}
      </Lista>
      {aparte}
    </>
  );

  switch (etapa) {
    case 'pronto':
      bloque = (
        <BloqueRegalo
          tono="pino"
          etiqueta={{ texto: 'Ya participas', icono: 'check' }}
          sobre={regalo.nombre}
          titulo={regalo.que}
          texto={`Se eligen el ${diaSemana(regalo.eligeEn)} ${fecha(regalo.eligeEn)} a las ${hora(regalo.eligeEn)} entre las ${miles(regalo.participan)} personas que ya compraron.`.replace('Se eligen', regalo.cantidad === 1 ? 'Se elige' : 'Se eligen')}
        />
      );
      resto = (
        <>
          {regalo.avisame?.pedido && <NotaRegalo icono="notificaciones" tono="menta">{`Te avisamos cuando elijan, salgas o no.`}</NotaRegalo>}
          <div className="cw-tres26 cw-solo-escritorio">
            {(
              [
                ['check', 'No haces nada', 'Participas por tener un boleto'],
                ['perfil', 'Una por persona', 'Compres uno o varios boletos'],
                ['notificaciones', 'Si te sale, te avisamos', 'Aquí, al correo y al celular'],
              ] as const
            ).map(([i, t, a]) => (
              <div className="cw-tarjeta" key={t}>
                <span className="cl-icono-caja">
                  <Icono nombre={i} tamano={20} />
                </span>
                <h2>{t}</h2>
                <p>{a}</p>
              </div>
            ))}
          </div>
          <div className="cw-tarjeta cw-regalo__nada cw-solo-celular">
            <h2>No tienes que hacer nada</h2>
            <p>Participas por tener un boleto. Es una oportunidad por persona, compres uno o varios.</p>
          </div>
        </>
      );
      barra = regalo.avisame?.pedido ? (
        <button type="button" className="cl-btn cl-btn--secundario" disabled={avisando} onClick={() => void pedirAviso(false)}>
          <Icono nombre="check" tamano={20} />
          Ya no me avises
        </button>
      ) : regalo.avisame?.disponible ? (
        <button type="button" className="cl-btn" disabled={avisando} onClick={() => void pedirAviso(true)}>
          <Icono nombre="notificaciones" tamano={20} />
          Avísame cuando elijan
        </button>
      ) : undefined;
      acciones = (
        <>
          {barra}
          <Link className="cl-btn cl-btn--secundario" href={boleto}>
            Ver mi boleto
          </Link>
        </>
      );
      lateral = (
        <>
          <TarjetaRifaRegalo regalo={regalo} de={de} />
          <Lista>
            <FilaRegalo icono="azar" titulo="Cómo se elige" apoyo="Al azar, con una lista cerrada" alElegir={() => setCapa('azar')} />
            <FilaRegalo icono="perfil" titulo="Quién lo entrega" apoyo={`${quien}, directo a ti`} {...(de.rifadorId ? { href: `/rifadores/${de.rifadorId}` } : {})} />
            <FilaRegalo icono="info" titulo="Reglas de los regalos" alElegir={() => setCapa('reglas')} />
          </Lista>
          {aparte}
        </>
      );
      break;
    case 'eligiendo':
      bloque = (
        <BloqueRegalo
          tono="negro"
          etiqueta={{ texto: 'Ahora', icono: 'reloj' }}
          sobre={regalo.nombre}
          titulo={`Eligiendo entre ${miles(regalo.participan)} personas`}
          texto={`La lista quedó cerrada${regalo.listaCerradaEn ? ` a las ${hora(regalo.listaCerradaEn)}` : ''}. En unos segundos te decimos si saliste.`}
        >
          <Rejilla />
        </BloqueRegalo>
      );
      lateral = <TarjetaRifaRegalo regalo={regalo} de={de} />;
      break;
    case 'ganaste':
      barra = (
        <Link className="cl-btn" href={datos}>
          Dejar mis datos
          <Icono nombre="adelante" tamano={20} />
        </Link>
      );
      bloque = (
        <section className="cw-ganaste cl-bloque cl-bloque--trebol">
          <span className="cw-ganaste__icono" aria-hidden="true">
            <Icono nombre="regalo" tamano={48} />
          </span>
          <h1>Te salió un regalo</h1>
          <p className={`cw-ganaste__valor${regalo.tipo === 'producto' ? ' is-largo' : ''}`}>{regalo.tipo === 'producto' ? tituloMio(m?.que ?? regalo.que) : pesos(regalo.valor)}</p>
          <p className="cw-ganaste__de">
            {regalo.nombre} de {quien}
          </p>
          <div className="cw-solo-escritorio">{barra}</div>
        </section>
      );
      lateral = (
        <>
          <Lista>
            <FilaRegalo icono="perfil" titulo={regalo.tipo === 'producto' ? 'Dinos a dónde te lo llevan' : 'Dinos a dónde te lo envían'} apoyo={`Tienes hasta el ${fecha(m?.datosHasta ?? regalo.eligeEn)}`} />
            <FilaRegalo icono="banco" titulo={`${quien} te lo envía`} apoyo={`Tiene ${PLAZOS_REGALO.entrega} días`} />
            <FilaRegalo icono="check" titulo="Confirmas que te llegó" />
          </Lista>
          <Link className="cw-rifa26" href={boleto}>
            <span className="cl-icono-caja">
              <Icono nombre="boleto" tamano={20} />
            </span>
            <span className="cw-fila26__texto">
              <b>Tu boleto sigue jugando</b>
              {de.rifa && <small>{`${regalo.rifa.nombre} se sortea el ${fecha(de.rifa.fechaSorteo)}`}</small>}
            </span>
          </Link>
          <NotaRegalo>Recibirlo no cuesta nada. Nadie de Clover te pide claves ni códigos.</NotaRegalo>
        </>
      );
      break;
    case 'falta':
      barra = (
        <Link className="cl-btn" href={datos}>
          Dejar mis datos
        </Link>
      );
      bloque = (
        <BloqueRegalo
          tono="ambar"
          etiqueta={{ texto: 'Último aviso', icono: 'reloj' }}
          sobre={regalo.nombre}
          titulo={`Tu ${regalo.tipo === 'bono' ? 'bono' : 'regalo'} te está esperando`}
          texto={`Déjanos tus datos antes del ${fecha(m?.datosHasta ?? regalo.eligeEn)}. Después se elige a otra persona de la misma lista.`}
        >
          <div className="cw-rgl__botones cw-solo-escritorio">{barra}</div>
        </BloqueRegalo>
      );
      break;
    case 'espera':
    case 'tarde': {
      const tarde = etapa === 'tarde';
      const hasta = fecha(m?.entregarHasta ?? regalo.eligeEn);
      bloque = (
        <BloqueRegalo
          tono={tarde ? 'ambar' : 'menta'}
          etiqueta={tarde ? { texto: 'Atrasado', icono: 'reloj' } : { texto: 'En camino', icono: 'reloj' }}
          sobre={regalo.nombre}
          titulo={tarde ? 'Se pasó del plazo' : tituloMio(m?.que ?? regalo.que)}
          texto={
            tarde
              ? `${quien} debía enviarte ${regalo.tipo === 'bono' ? 'el bono' : 'el regalo'} antes del ${hasta}. Ya le avisamos y no puede crear regalos ni rifas nuevas hasta que cumpla.`
              : `${quien} ya tiene tus datos. Tiene hasta el ${hasta} para enviártelo.`
          }
        />
      );
      resto = (
        <div className="cw-tarjeta">
          <Historia
            etiqueta="Cómo va tu regalo"
            pasos={[
              ...historia,
              { titulo: `${quien} te lo envía`, texto: tarde ? `Venció el ${hasta}` : `Máximo el ${hasta}`, estado: 'actual' },
              { titulo: 'Confirmas que te llegó', texto: 'Te preguntamos aquí', estado: 'pendiente' },
            ]}
          />
        </div>
      );
      if (tarde) {
        const pasa = m && pasaAPersonaEn(m);
        lateral = (
          <>
            <TarjetaRifaRegalo regalo={regalo} de={de} />
            <Lista>{filaPrueba}</Lista>
            <p className="cw-regalo__aparte">{`Si no lo entrega${pasa ? `, el ${fecha(pasa)}` : ' en los próximos días,'} lo revisa una persona de Clover. No tienes que hacer nada.`}</p>
          </>
        );
        barra = (
          <Link className="cl-btn" href={escribir}>
            <Icono nombre="mensajes" tamano={20} />
            Escribirle al rifador
          </Link>
        );
        acciones = barra;
      } else if (m?.puede.dejarDatos) {
        barra = (
          <Link className="cl-btn cl-btn--secundario" href={datos}>
            Cambiar mis datos
          </Link>
        );
        acciones = barra;
      }
      break;
    }
    case 'llego': {
      const si = (
        <button type="button" className="cl-btn" onClick={() => setCapa('confirmar')}>
          Sí, lo recibí
        </button>
      );
      const no = m?.puede.noLlego && (
        <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setCapa('no-llego')}>
          No me ha llegado
        </button>
      );
      const cierra = m && confirmarHasta(m);
      barra = (
        <>
          {si}
          {no}
        </>
      );
      bloque = (
        <BloqueRegalo
          tono="trebol"
          etiqueta={{ texto: 'Enviado', icono: 'check' }}
          sobre={regalo.nombre}
          titulo="¿Ya te llegó?"
          texto={`${m?.enviadoEn ? `${quien} subió la prueba ${cuando(m.enviadoEn, ahora)}. ` : ''}${dondeMirar(regalo)}`}
        >
          <div className="cw-rgl__botones cw-solo-escritorio">{barra}</div>
        </BloqueRegalo>
      );
      resto = (
        <>
          {m?.prueba && (
            <section className="cw-tarjeta" aria-labelledby="regalo-prueba">
              <h2 id="regalo-prueba" className="cw-titulo26">
                La prueba del envío
              </h2>
              <button type="button" className="cw-papel-boton" aria-label="Ver la prueba del envío" onClick={() => setCapa('prueba')}>
                <PapelPrueba regalo={regalo} />
              </button>
            </section>
          )}
          {cierra && (
            <NotaRegalo icono="reloj">{`Responde antes del ${fecha(cierra)}. Si no lo haces y la prueba está bien, el regalo se cierra solo.`}</NotaRegalo>
          )}
        </>
      );
      break;
    }
    case 'revision':
    case 'persona': {
      const conClover = etapa === 'persona';
      const reclamo = m?.reclamo;
      const hasta = m && arreglarHasta(m);
      const responde = m && respondeCloverHasta(m);
      const puedeAgregar = m?.puede.agregarInformacion === true;
      // Clover puede entrar antes del plazo (por ejemplo, si la prueba no coincide): ahí no se dice que se venció.
      const seVencio = !hasta || new Date(hasta) <= ahora;
      bloque = conClover ? (
        <BloqueRegalo
          tono="negro"
          etiqueta={{ texto: 'Con Clover', icono: 'perfil' }}
          sobre={regalo.nombre}
          titulo="Lo tomamos nosotros"
          texto={`${reclamo && seVencio ? `${quien} no lo resolvió a tiempo. ` : ''}Una persona de Clover revisa las pruebas y te responde${responde ? ` antes del ${fecha(responde)}` : ' en 2 días'}.`}
        />
      ) : (
        <BloqueRegalo
          tono="menta"
          etiqueta={{ texto: 'En revisión', icono: 'reloj' }}
          sobre={regalo.nombre}
          titulo="Ya le avisamos"
          texto={`${quien} tiene ${hasta ? `hasta el ${fecha(hasta)}` : `${PLAZOS_REGALO.arreglo} días`} para arreglarlo contigo. Si no, entra una persona de Clover.`}
        />
      );
      const pasos: PasoHistoria[] = reclamo
        ? conClover
          ? [
              { titulo: 'Avisaste que no te llegó', texto: diaHora(reclamo.cuando), estado: 'hecho' },
              ...(seVencio ? [{ titulo: `${quien} no lo resolvió a tiempo`, ...(hasta ? { texto: diaHora(hasta) } : {}), estado: 'hecho' as const }] : []),
              { titulo: 'Clover lo revisa', ...(responde ? { texto: `Respuesta antes del ${fecha(responde)}` } : {}), estado: 'actual' },
            ]
          : [
              { titulo: 'Avisaste que no te llegó', texto: diaHora(reclamo.cuando), estado: 'hecho' },
              { titulo: `${quien} lo revisa`, ...(hasta ? { texto: `Hasta el ${diaHora(hasta)}` } : {}), estado: 'actual' },
              { titulo: 'Una persona de Clover decide', texto: 'Solo si no se arregla', estado: 'pendiente' },
            ]
        : [...historia, { titulo: 'Clover lo revisa', texto: 'Miramos la prueba del envío', estado: 'actual' }];
      const llego = m?.puede.confirmar && (
        <button type="button" className={`cl-btn${conClover ? ' cl-btn--secundario' : ''}`} onClick={() => setCapa('confirmar')}>
          Ya me llegó
        </button>
      );
      resto = (
        <>
          <div className="cw-tarjeta">
            <Historia etiqueta="Cómo va tu aviso" pasos={pasos} />
          </div>
          {reclamo?.respuestaRifador && (
            <div className="cw-tarjeta">
              <h2 className="cw-titulo26">Lo que respondió {quien}</h2>
              <p className="cw-regalo__respuesta">{reclamo.respuestaRifador}</p>
              {reclamo.respuestaEn && <small className="cw-regalo__cuando">{fechaHora(reclamo.respuestaEn)}</small>}
            </div>
          )}
          {m?.respuestaClover && <NotaRegalo>{m.respuestaClover}</NotaRegalo>}
          {(reclamo?.informacion?.length ?? 0) > 0 && (
            <div className="cw-tarjeta">
              <h2 className="cw-titulo26">Lo que agregaste</h2>
              {reclamo?.informacion?.map((x) => (
                <div className="cw-regalo__info" key={x.id}>
                  {x.texto && <p>{x.texto}</p>}
                  {x.foto && <FotoPrivada ruta={x.foto} etiqueta="La foto que agregaste" />}
                  <small className="cw-regalo__cuando">{fechaHora(x.cuando)}</small>
                </div>
              ))}
            </div>
          )}
          {reclamo && m?.informacionQuedan === 0 && <p className="cw-regalo__aparte">Ya agregaste toda la información que se puede. Con eso resolvemos tu caso.</p>}
          {puedeAgregar && !conClover && (
            <Lista>
              <FilaRegalo icono="subir" titulo="Agregar información" apoyo="Un texto, una foto o los dos" alElegir={() => setCapa('informacion')} />
            </Lista>
          )}
        </>
      );
      if (conClover) {
        const agregar = puedeAgregar && (
          <button type="button" className="cl-btn" onClick={() => setCapa('informacion')}>
            Agregar información
          </button>
        );
        barra = agregar || llego;
        acciones = (
          <>
            {agregar}
            {llego}
          </>
        );
        lateral = (
          <>
            <TarjetaRifaRegalo regalo={regalo} de={de} />
            <NotaRegalo icono="candado">{`Mientras tanto, ${quien} no puede crear regalos ni rifas nuevas.`}</NotaRegalo>
          </>
        );
      } else {
        acciones = (
          <>
            {llego}
            <Link className="cl-btn cl-btn--secundario" href={escribir}>
              Escribirle al rifador
            </Link>
          </>
        );
        barra = (
          <>
            <Link className="cl-btn cl-btn--secundario" href={escribir}>
              Escribirle
            </Link>
            {llego}
          </>
        );
      }
      break;
    }
  }

  return (
    <Marco activa="boletos" pie sinPestanas={Boolean(barra)} celular={{ atras: '/perfil/regalos' }}>
      <Pagina className={`cw-regalo${etapa === 'ganaste' ? ' cw-regalo--ganaste' : ''}`}>
        <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: regalo.rifa.nombre, href: boleto }, { texto: regalo.nombre }]} />
        <Columnas className="cw-columnas--360" etiquetaLateral="Sobre este regalo" lateral={<div className="cw-pila26">{lateral}</div>}>
          <div className="cw-pila26">
            {bloque}
            {regalo.foto && <FotoPrivada ruta={regalo.foto} etiqueta={`Foto del regalo: ${regalo.que}`} siFalla={null} />}
            {resto}
            {acciones && <div className="cw-botones26 cw-solo-escritorio">{acciones}</div>}
          </div>
        </Columnas>
      </Pagina>
      {barra && (
        <div className={`cw-barra26${etapa === 'llego' ? ' cw-barra26--pila' : ''}`}>
          <BarraAccion etiqueta="Qué hacer" accion={barra} />
        </div>
      )}
      {capas}
    </Marco>
  );
}

/** Espera y error de las páginas de un regalo. */
export function EsperaRegalo({ consulta, invita = 'Este regalo está en la cuenta de quien compró.' }: { consulta: { estado: string; error?: unknown; recargar: () => void }; /** Para qué ingresar, si no hay cuenta. En celular. */ invita?: string }) {
  const celular = useCelular();
  const invitar = useInvitar();
  const noEsta = consulta.estado === 'error' && consulta.error instanceof ErrorDatos && consulta.error.codigo === 'no_encontrado';
  if (invitar) return <InvitaCelular texto={invita} />;
  if (celular)
    return (
      <PantallaRegalo centrada={consulta.estado === 'error'}>
        {noEsta ? (
          <CentradoCelular icono="buscar" tono="gris" titulo="No encontramos ese regalo" texto="Mira en Tus regalos: ahí están todos los que te salieron y los que vienen.">
            <Link className="cl-btn" href="/perfil/regalos">
              Ver mis regalos
            </Link>
          </CentradoCelular>
        ) : consulta.estado === 'error' ? (
          <NoCargoCelular titulo="No pudimos cargar tu regalo" alReintentar={consulta.recargar} />
        ) : (
          <EsperandoCelular etiqueta="Cargando tu regalo" altos={[264, 90, 220]} />
        )}
      </PantallaRegalo>
    );
  return (
    <Marco activa="boletos" pie celular={{ atras: '/perfil/regalos' }}>
      <Pagina className={consulta.estado === 'error' ? 'cw-llena' : 'cw-regalo'}>
        {noEsta ? (
          <EstadoCentrado
            tono="error"
            icono="buscar"
            titulo="No encontramos ese regalo"
            texto="Mira en Tus regalos: ahí están todos los que te salieron y los que vienen."
            acciones={
              <Link className="cl-btn" href="/perfil/regalos">
                Ver mis regalos
              </Link>
            }
          />
        ) : consulta.estado === 'error' ? (
          <EstadoErrorCarga titulo="No pudimos cargar tu regalo" alReintentar={consulta.recargar} />
        ) : (
          <Cargando etiqueta="Cargando tu regalo">
            <Columnas className="cw-columnas--360" lateral={<Esqueleto alto={220} className="cw-esq-bloque" />}>
              <Esqueleto alto={300} className="cw-esq-bloque" />
            </Columnas>
          </Cargando>
        )}
      </Pagina>
    </Marco>
  );
}

export function useRegalo() {
  const { regalo: codigo } = useParams<{ regalo: string }>();
  const id = decodeURIComponent(codigo);
  useRequiereSesion(useCelular());
  const { comprador } = useSesion();
  return useConsulta((r) => r.regalo(id), [id, comprador?.id], { activa: Boolean(comprador) });
}

export function PaginaRegalo() {
  const c = useRegalo();
  return c.estado === 'listo' ? <Contenido regalo={c.datos} poner={c.poner} /> : <EsperaRegalo consulta={c} />;
}

export { Fallo };
