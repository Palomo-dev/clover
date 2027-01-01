'use client';

/**
 * R16 en un combo: los premios con su fecha y su estado, y los pasos de una vivienda (certificado de tradición, notaría,
 * escritura, registro y certificado nuevo). Las llaves y los demás premios siguen el camino normal de `entrega.tsx`.
 * Tableros: ComboEntrega, ComboEntregaInicio, ComboEntregaAtraso, ComboEntregaLista, ComboEntregaApto y ComboEscrituraSubida.
 */
import Link from 'next/link';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ErrorRepositorio,
  formatearFecha,
  numeroBoleto,
  sumarDias,
  tamanoDe,
  type Entrega,
  type EntregaPremio,
  type PasoVivienda,
  type ReglasRifa,
  type ResultadoSorteo,
  type Rifa,
  type TramiteVivienda,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Avatar, Bloque, Boton, Calendario, Campo, Casilla, Entrada, Etiqueta, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, Migas, useCelular } from '@/locales/kit';
import { conArticulo, enMayuscula, nombreCorto } from '../f5/combo';
import { DibujoPremio } from '../f5/combo-piezas';
import { SubirPdf, type ArchivoActa } from './acta-piezas';
import { primerNombre } from './comunes';
import { detallePremio, enOrden, etiquetaPremio, horaCorta, loQueSigue, plazosPorDia, quienResponde, rutaPremio } from './entrega-combo';
import { fechaDeTexto, normalizarFecha } from './fecha-texto';
import { Acciones, diaDe, Fila, Filas, LineaPasos, type PasoLinea } from './piezas-sorteo';
import { horaDeTexto, normalizarHora } from './proponer-fecha';

export interface QuienGano {
  nombre: string;
  ciudad: string;
  /** Conversación con esa persona. */
  chat: string;
}

/** El dibujo de un premio de la entrega. */
export const dibujoDe = (p: EntregaPremio, rifa: Pick<Rifa, 'combo'>) => ({ nombre: p.nombre, categoria: p.categoria, tipo: p.tipo, fotosRef: rifa.combo?.premios.find((x) => x.id === p.id)?.fotosRef });

// ---------------------------------------------------------------- la lista

export function ListaEntregas({ rifa, entrega, resultado, reglas, quien, escena, pago }: { rifa: Rifa; entrega: Entrega; resultado: ResultadoSorteo; reglas: ReglasRifa; quien: QuienGano; escena: boolean; pago?: { texto: string; estado: PasoLinea['estado'] } | undefined }) {
  const combo = entrega.combo;
  if (!combo) return null;
  const corto = primerNombre(quien.nombre);
  const premios = enOrden(combo.premios);
  const todo = combo.entregados === combo.total;
  const atraso = premios.find((p) => p.estado === 'atrasado');
  const sigue = loQueSigue(premios);
  const responde = quienResponde(rifa);
  const boleto = numeroBoleto(resultado.boletoGanador, tamanoDe(rifa.boletos, reglas.tamanos).cifras);
  const vencio = atraso?.vence?.slice(0, 10);

  const pasosAtraso: PasoLinea[] = !atraso || !vencio
    ? []
    : [
        { titulo: 'Se acabó el plazo de entrega', detalle: formatearFecha(vencio), estado: 'hecho' },
        ...(escena
          ? ([
              { titulo: `${corto} pidió que respondiera ${responde}`, detalle: formatearFecha(sumarDias(vencio, 1)), estado: 'hecho' },
              { titulo: `Comprobamos que falta ${conArticulo(atraso)}`, detalle: formatearFecha(sumarDias(vencio, 2)), estado: 'hecho' },
              { titulo: `Lo entrega ${responde}`, detalle: `Máximo el ${formatearFecha(sumarDias(vencio, 31))}`, estado: 'actual' },
            ] satisfies PasoLinea[])
          : ([{ titulo: `Entrega ${conArticulo(atraso)}`, detalle: `Si no, responde ${responde}`, estado: 'actual' }] satisfies PasoLinea[])),
      ];
  const cuando = (p: EntregaPremio) => (p.acta ?? p.validada)?.slice(0, 10);
  const pasosListo: PasoLinea[] = !todo ? [] : [
    ...premios.map((p): PasoLinea => ({ titulo: enMayuscula(nombreCorto(p)), detalle: cuando(p) ? formatearFecha(cuando(p) ?? '') : undefined, estado: 'hecho' })),
    { titulo: 'Tu pago', detalle: pago?.texto ?? 'En camino', estado: pago?.estado ?? 'actual' },
  ];
  const lado = todo ? pasosListo : pasosAtraso;

  return (
    <div className="rw-dos rw-dos--ancho">
      <div className="rw-dos__principal">
        <BloqueAvance tono={atraso ? 'atraso' : todo ? 'trebol' : 'pino'}>
          <Etiqueta tono={todo || atraso ? 'activa' : 'exito'} {...(todo ? { icono: 'check' as const } : atraso ? { icono: 'reloj' as const } : {})}>
            {todo ? 'Todo entregado' : atraso ? 'Atrasado' : `Ganó el ${boleto}`}
          </Etiqueta>
          <h2>{atraso ? `${enMayuscula(conArticulo(atraso))} se venció` : combo.texto}</h2>
          <p>{atraso && vencio ? `Tenías hasta el ${formatearFecha(vencio)}. ${escena ? `${corto} pidió que respondiera ${responde}.` : 'Entrégalo cuanto antes.'}` : !todo && !sigue ? 'Ya registraste las actas. Clover las está revisando.' : combo.ayuda}</p>
          <div className="rw-ec-barra" role="progressbar" aria-label="Premios entregados" aria-valuemin={0} aria-valuemax={combo.total} aria-valuenow={combo.entregados} aria-valuetext={`${combo.entregados} de ${combo.total}`}>
            {premios.map((p) => (
              <i key={p.id} className={p.estado === 'validada' ? 'is-hecho' : p.estado === 'atrasado' ? 'is-atraso' : undefined} />
            ))}
          </div>
        </BloqueAvance>
        <nav className="rw-c-tarjeta rw-ec-lista" aria-label="Los premios">
          {premios.map((p) => {
            const e = etiquetaPremio(p);
            const texto = escena && p.estado === 'atrasado' ? `Responde ${responde}` : e.texto;
            return (
              <Link key={p.id} href={rutaPremio(rifa.id, p.id)}>
                <DibujoPremio premio={dibujoDe(p, rifa)} className="rw-co-foto rw-co-foto--64" />
                <span className="rw-co-fila__texto">
                  <span className="rw-co-nombre">{p.nombre}</span>
                  <span className="rw-co-detalle">{detallePremio(p)}</span>
                  <Etiqueta tono={e.tono} {...(e.icono ? { icono: escena && p.estado === 'atrasado' ? ('poliza' as const) : e.icono } : {})}>
                    {texto}
                  </Etiqueta>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </Link>
            );
          })}
        </nav>
        {atraso && vencio ? (
          <div className="rw-c-tarjeta rw-ec-aviso">
            <Icono nombre="info" tamano={20} />
            <p>{escena ? `Todavía puedes entregarlo tú antes del ${formatearFecha(sumarDias(vencio, 8))}. Después lo entrega ${responde} y te cobra lo que cueste.` : `Todavía puedes entregarlo tú. Si ${corto} lo pide, lo entrega ${responde} y te cobra lo que cueste.`}</p>
          </div>
        ) : null}
        {todo ? (
          <Acciones>
            <Boton href={`/rifas/${encodeURIComponent(rifa.id)}/liquidacion`} comoEnlace={Link}>
              Ver mi pago
            </Boton>
          </Acciones>
        ) : sigue ? (
          <Acciones>
            <Boton {...(sigue.urgente ? {} : { variante: 'compra' as const })} href={rutaPremio(rifa.id, sigue.premio.id)} comoEnlace={Link}>
              {sigue.texto}
            </Boton>
          </Acciones>
        ) : null}
      </div>
      <div className="rw-dos__lateral">
        {lado.length ? (
          <section aria-label="Cómo va">
            <h2 className="rw-h2">Cómo va</h2>
            <LineaPasos etiqueta="Cómo va" pasos={lado} />
          </section>
        ) : null}
        {todo ? null : (
          <>
            <section className={`rw-persona${lado.length ? ' rw-aire-20' : ''}`} aria-label="Quién ganó">
              <Avatar nombre={quien.nombre} tamano={72} decorativo />
              <div>
                <h3>{quien.nombre}</h3>
                <p>
                  Boleto {boleto} · {quien.ciudad}
                </p>
              </div>
              <Link className="cl-btn-icono cl-btn-icono--tinta" aria-label={`Escribirle a ${corto}`} href={quien.chat}>
                <Icono nombre="mensajes" />
              </Link>
            </section>
            {atraso ? null : (
              <Filas className="rw-aire-12">
                {plazosPorDia(premios, rifa.fechaSorteo).map((x) => (
                  <Fila key={x.titulo} icono="reloj" titulo={x.titulo} detalle={x.detalle} />
                ))}
                <Fila icono="candado" titulo="La plata sigue guardada" detalle={`Sale cuando estén los ${combo.total}`} />
                <FilaGarantia rifa={rifa} valor={rifa.premio.valor} />
              </Filas>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** Pino mientras faltan, Trébol con todo entregado y ámbar si uno se venció. */
function BloqueAvance({ tono, children }: { tono: 'pino' | 'trebol' | 'atraso'; children: ReactNode }) {
  if (tono === 'atraso')
    return (
      <section className="cl-bloque rw-ec-bloque rw-ec-bloque--atraso" aria-label="Cómo va la entrega">
        {children}
      </section>
    );
  return (
    <Bloque tono={tono} className="rw-ec-bloque" aria-label="Cómo va la entrega">
      {children}
    </Bloque>
  );
}

const pesos = new Intl.NumberFormat('es-CO');
function FilaGarantia({ rifa, valor }: { rifa: Rifa; valor: number }) {
  const cubre = rifa.poliza?.valorAsegurado ?? valor;
  const detalle = cubre ? `Cubre $\u00a0${pesos.format(cubre)}` : undefined;
  return rifa.nivelGarantias === 'verificada' ? <Fila icono="verificado" titulo="Respaldo activo" detalle={detalle} /> : <Fila icono="poliza" titulo="Póliza activa" detalle={detalle} />;
}

// ---------------------------------------------------------------- la vivienda

/** El paso que falta antes de entregar las llaves; `null` si ya se puede coordinar. */
export function pasoVivienda(v: TramiteVivienda): PasoVivienda | null {
  const hecho = (c: PasoVivienda) => v.pasos.some((p) => p.codigo === c && p.estado === 'hecho') || v.documentos.some((d) => d.tipo === c && !d.falta);
  if (!hecho('tradicion')) return 'tradicion';
  if (!hecho('escritura')) return v.cita ? 'escritura' : 'cita';
  if (!hecho('registro')) return 'registro';
  return hecho('certificado') ? null : 'certificado';
}

interface Formulario {
  boton: string;
  titulo: string;
  fecha: string;
  icono?: NombreIcono;
}
export const FORMULARIOS: Record<PasoVivienda, Formulario> = {
  tradicion: { boton: 'Subir el certificado de tradición', titulo: 'Certificado de tradición', fecha: 'Fecha del certificado', icono: 'subir' },
  cita: { boton: 'Poner la cita', titulo: 'Cita en la notaría', fecha: 'Fecha' },
  escritura: { boton: 'Subir la escritura firmada', titulo: 'Escritura firmada', fecha: 'Fecha de la firma', icono: 'subir' },
  registro: { boton: 'Subir el recibo de registro', titulo: 'Recibo de registro', fecha: 'Fecha del recibo', icono: 'subir' },
  certificado: { boton: 'Subir el certificado nuevo', titulo: 'Certificado nuevo', fecha: 'Fecha del certificado', icono: 'subir' },
};

/** Los textos de cada paso, con el nombre de quien ganó. Un paso que no se conoce queda como lo dice el servidor. */
function textoPaso(p: TramiteVivienda['pasos'][number], corto: string): string {
  const textos: Record<string, string> = {
    identidad: `Identidad de ${corto} verificada`,
    escritura: p.estado === 'hecho' ? 'Firmaron la escritura' : 'Firman la escritura',
    registro: p.estado === 'hecho' ? 'En registro' : `La registras a nombre de ${corto}`,
    certificado: `Certificado nuevo a nombre de ${corto}`,
    llaves: 'Entregas las llaves',
  };
  return textos[p.codigo] ?? p.texto;
}

/** La línea de los pasos. Con la escritura firmada, lo de antes ya no hace falta. */
export function pasosDeVivienda(v: TramiteVivienda, { corto, limite, enMenta, enRegistro = 'Sube el recibo de registro' }: { corto: string; limite?: string | undefined; enMenta: boolean; enRegistro?: string }): PasoLinea[] {
  return v.pasos
    .filter((p) => !enMenta || !['identidad', 'tradicion'].includes(p.codigo))
    .filter((p) => p.codigo !== 'cita')
    .map((p): PasoLinea => {
      const detalle =
        p.codigo === 'registro' && p.estado === 'hecho' && p.fecha
          ? `Desde el ${formatearFecha(p.fecha)}`
          : p.codigo === 'escritura' && p.estado !== 'hecho'
            ? v.cita ? formatearFecha(v.cita.fecha) : 'Cuando tengan la cita'
            : p.codigo === 'registro' && p.estado !== 'hecho'
              ? enRegistro
              : p.codigo === 'llaves'
                ? `Con acta y fotos${limite ? `, máximo el ${formatearFecha(limite)}` : ''}`
                : p.fecha ? formatearFecha(p.fecha) : p.detalle;
      return { titulo: textoPaso(p, corto), detalle, estado: p.estado };
    });
}

/** Los papeles ya subidos que se muestran en este paso. */
export const subidosDe = (v: TramiteVivienda, paso: PasoVivienda) => v.documentos.filter((d) => !d.falta && (paso === 'certificado' ? ['escritura', 'registro'].includes(d.tipo) : paso === 'registro' ? d.tipo === 'escritura' : paso === 'cita' && d.tipo === 'tradicion'));

export function EntregaVivienda({ rifa, premio, entrega, quien, escena, dialogo, alCambiar }: { rifa: Rifa; premio: EntregaPremio; entrega: Entrega; quien: QuienGano; escena: boolean; dialogo?: boolean; alCambiar: (e: Entrega) => void }) {
  const v = entrega.vivienda;
  const paso = v ? pasoVivienda(v) : null;
  const [abierto, setAbierto] = useState<PasoVivienda | null>(dialogo ? paso : null);
  const cerrar = useCallback(() => setAbierto(null), []);
  if (!v || !paso) return null;
  const corto = primerNombre(quien.nombre);
  const limite = premio.vence?.slice(0, 10);
  const f = FORMULARIOS[paso];
  const enMenta = paso === 'registro' || paso === 'certificado';
  const cita = v.cita ? [formatearFecha(v.cita.fecha), horaCorta(v.cita.hora), v.cita.notaria].join(' · ') : '';
  const textos: Record<PasoVivienda, [string, string]> = {
    tradicion: ['Empieza por el certificado', 'Súbelo reciente: la notaría lo pide para hacer la escritura.'],
    cita: ['Pide la cita en la notaría', `Acuérdala con ${corto}${limite ? `, antes del ${formatearFecha(limite)}` : ''}.`],
    escritura: ['Firma en la notaría', cita],
    registro: ['Ya firmaron la escritura', 'Llévala a la oficina de registro y sube el recibo.'],
    certificado: ['Ya está en registro', 'Tarda unos 10 días hábiles. Cuando salga, sube el certificado y entregas las llaves.'],
  };
  const [titulo, apoyo] = textos[paso];
  const pasos = pasosDeVivienda(v, { corto, limite, enMenta });
  const subidos = subidosDe(v, paso);

  return (
    <>
      <Migas className="rw-ec-migas" pasos={[{ texto: 'Entrega del combo', href: `/rifas/${encodeURIComponent(rifa.id)}/entrega` }, { texto: premio.nombre }]} />
      <div className="rw-dos rw-dos--ancho">
        <div className="rw-dos__principal">
          {enMenta ? (
            <Bloque tono="menta" role="status">
              <h2 className="rw-bloque-t">{titulo}</h2>
              <p className="rw-bloque-p">{apoyo}</p>
            </Bloque>
          ) : (
            <>
              <h2 className="rw-titulo">{titulo}</h2>
              <p className="rw-titulo__apoyo">{apoyo}</p>
            </>
          )}
          {subidos.map((d) => (
            <div key={d.tipo} className="rw-c-tarjeta rw-ec-archivo">
              <span className="cl-icono-caja">
                <Icono nombre="check" />
              </span>
              <span className="rw-c-fila__texto">
                <b>{d.texto}</b>
                {d.subido ? <small>Subido el {formatearFecha(d.subido.slice(0, 10))}</small> : null}
              </span>
              {v.puedeEditar ? (
                <button type="button" className="cl-enlace" aria-label={`Cambiar: ${d.texto}`} onClick={() => setAbierto(d.tipo)}>
                  Cambiar
                </button>
              ) : null}
            </div>
          ))}
          <div className="rw-aire-12">
            <LineaPasos etiqueta={`Entrega de ${premio.nombre}`} pasos={pasos} />
          </div>
          {v.puedeEditar ? (
            <Acciones {...(paso === 'escritura' ? { className: 'rw-ec-dos' } : {})}>
              {paso === 'escritura' ? (
                <Boton variante="secundario" onClick={() => setAbierto('cita')}>
                  Cambiar la cita
                </Boton>
              ) : null}
              <Boton {...(f.icono ? { icono: f.icono } : {})} onClick={() => setAbierto(paso)}>
                {f.boton}
              </Boton>
            </Acciones>
          ) : (
            <p className="rw-nota rw-aire-12">{entrega.ayuda ?? 'Por ahora no puedes cambiar estos papeles.'}</p>
          )}
        </div>
        <div className="rw-dos__lateral">
          <DibujoPremio premio={dibujoDe(premio, rifa)} className="rw-ec-foto" />
          {enMenta ? null : v.queLlevar.length ? <h2 className="rw-h2 rw-aire-20">Qué llevar</h2> : null}
          <Filas className={enMenta ? 'rw-aire-20' : ''}>
            {enMenta ? null : v.queLlevar.map((x, i) => <Fila key={x.titulo} icono={i ? 'documento' : 'perfil'} titulo={x.titulo} detalle={x.detalle} />)}
            {!enMenta && v.gastos ? <Fila icono="finanzas" titulo="Gastos de la escritura" detalle={v.gastos.replace(/\.$/, '')} /> : null}
            {enMenta && limite ? <Fila icono="reloj" titulo={`Máximo el ${formatearFecha(limite)}`} detalle="El plazo corre desde que Clover verificó a quien ganó" /> : null}
            <Fila icono={enMenta ? 'perfil' : 'mensajes'} titulo={enMenta ? quien.nombre : `Escribirle a ${corto}`} detalle={enMenta ? 'Ya firmó la escritura' : undefined} href={quien.chat} />
          </Filas>
        </div>
      </div>
      {abierto ? <DialogoPaso key={abierto} paso={abierto} rifa={rifa} premio={premio} tramite={v} corto={corto} escena={escena} alCerrar={cerrar} alGuardar={(e) => { cerrar(); alCambiar(e); }} /> : null}
    </>
  );
}

type Campos = 'fecha' | 'hora' | 'notaria' | 'numero' | 'archivo' | 'nombre';

/** Un paso de la vivienda: su fecha, lo que pide y el documento en PDF. */
export function DialogoPaso({ paso, rifa, premio, tramite, corto, escena, alCerrar, alGuardar }: { paso: PasoVivienda; rifa: Rifa; premio: EntregaPremio; tramite: TramiteVivienda; corto: string; escena: boolean; alCerrar: () => void; alGuardar: (e: Entrega) => void }) {
  const celular = useCelular();
  const repo = useRepositorio();
  const cita = tramite.cita;
  const conCita = paso === 'cita';
  const [f, setF] = useState({
    fecha: cita && (conCita || paso === 'escritura') ? formatearFecha(cita.fecha) : '',
    hora: conCita ? (cita?.hora ?? '') : '',
    notaria: conCita || paso === 'escritura' ? (cita?.notaria ?? '') : '',
    numero: '',
  });
  const [archivo, setArchivo] = useState<ArchivoActa | undefined>();
  const [aNombre, setANombre] = useState(false);
  const [errores, setErrores] = useState<Partial<Record<Campos, string>>>({});
  const [fallo, setFallo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [calendario, setCalendario] = useState(false);
  // La escena de ejemplo pasa en otra fecha: solo con el servidor se compara con hoy.
  const [hoy] = useState(() => (escena ? '' : diaDe(Date.now())));
  const limite = premio.vence?.slice(0, 10);
  const cambiar = (k: 'fecha' | 'hora' | 'notaria' | 'numero', normalizar?: (v: string) => string) => (v: string) => {
    setF((x) => ({ ...x, [k]: normalizar ? normalizar(v) : v }));
    setErrores((x) => ({ ...x, [k]: '' }));
  };
  const conError = (k: Campos) => (errores[k] ? { error: errores[k] } : {});

  const guardar = async () => {
    const e: typeof errores = {};
    const fecha = fechaDeTexto(f.fecha);
    const hora = conCita ? horaDeTexto(f.hora) : null;
    if (!fecha) e.fecha = 'Escribe la fecha así: dd/mm/aaaa.';
    else if (conCita && hoy && fecha < hoy) e.fecha = 'Elige una fecha a partir de hoy.';
    else if (conCita && limite && fecha > limite) e.fecha = `Debe ser a más tardar el ${formatearFecha(limite)}.`;
    else if (!conCita && hoy && fecha > hoy) e.fecha = 'La fecha del documento no puede ser futura.';
    if (conCita && !hora) e.hora = 'Escribe la hora así: hh:mm.';
    if ((conCita || paso === 'escritura') && f.notaria.trim().length < 5) e.notaria = 'Escribe la notaría, con su ciudad.';
    if (paso === 'registro' && !f.numero.trim()) e.numero = 'Escribe el número que trae el recibo.';
    if (!conCita && !archivo) e.archivo = 'Sube el documento en PDF.';
    if (paso === 'certificado' && !aNombre) e.nombre = `Debe estar a nombre de ${corto}.`;
    setErrores(e);
    setFallo('');
    if (Object.keys(e).length || !fecha) return;
    setGuardando(true);
    try {
      alGuardar(
        await repo.guardarPasoVivienda(
          rifa.id,
          paso,
          {
            fecha,
            ...(archivo?.referencia ? { archivoRef: archivo.referencia } : {}),
            ...(f.notaria.trim() ? { notaria: f.notaria.trim() } : {}),
            ...(hora ? { hora } : {}),
            ...(f.numero.trim() ? { numero: f.numero.trim() } : {}),
            ...(paso === 'certificado' ? { aNombreDeQuienGano: true } : {}),
          },
          premio.id,
        ),
      );
    } catch (x) {
      setFallo(x instanceof ErrorRepositorio && x.codigo !== 'red' ? x.message : 'No pudimos guardarlo. Revisa tu conexión e intenta de nuevo.');
      setGuardando(false);
    }
  };
  const elegida = fechaDeTexto(f.fecha);

  if (calendario)
    return (
      <Dialogo abierto alCerrar={() => setCalendario(false)} titulo={FORMULARIOS[paso].fecha} ancho={440} {...(celular ? { className: 'rwa-hoja' } : {})}>
        <Calendario
          {...(celular ? { className: 'rwa-solo' } : {})}
          etiqueta={FORMULARIOS[paso].fecha}
          {...(elegida ? { valor: elegida } : {})}
          {...(conCita ? { minimo: hoy || rifa.fechaSorteo, ...(limite ? { maximo: limite } : {}) } : hoy ? { maximo: hoy } : {})}
          alElegir={(x) => {
            cambiar('fecha')(formatearFecha(x));
            setCalendario(false);
          }}
        />
      </Dialogo>
    );
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={FORMULARIOS[paso].titulo}
      ancho={520}
      {...(celular ? { className: 'rwa-hoja' } : {})}
      pie={
        <>
          {celular ? null : (
            <Boton variante="secundario" onClick={alCerrar}>
              Cancelar
            </Boton>
          )}
          <Boton cargando={guardando} onClick={() => void guardar()}>
            Guardar
          </Boton>
        </>
      }
    >
      <form
        className={celular ? 'rwa-form rwa-form--16' : 'rw-form'}
        noValidate
        aria-label={FORMULARIOS[paso].titulo}
        onSubmit={(ev) => {
          ev.preventDefault();
          void guardar();
        }}
      >
        <DosCampos dos={conCita && !celular}>
          <Campo etiqueta={FORMULARIOS[paso].fecha} {...conError('fecha')}>
            <Entrada
              valor={f.fecha}
              alCambiar={cambiar('fecha', normalizarFecha)}
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              autoComplete="off"
              final={
                <button type="button" className="rw-entrada-boton" aria-label="Abrir el calendario" onClick={() => setCalendario(true)}>
                  <Icono nombre="fecha" tamano={20} />
                </button>
              }
            />
          </Campo>
          {conCita ? (
            <Campo etiqueta="Hora" {...conError('hora')}>
              <Entrada valor={f.hora} alCambiar={cambiar('hora', normalizarHora)} inputMode="numeric" placeholder="hh:mm" autoComplete="off" iconoFinal="reloj" />
            </Campo>
          ) : null}
        </DosCampos>
        {conCita || paso === 'escritura' ? (
          <Campo etiqueta="Notaría" {...conError('notaria')}>
            <Entrada valor={f.notaria} alCambiar={cambiar('notaria')} placeholder="Número y ciudad" autoComplete="off" />
          </Campo>
        ) : null}
        {paso === 'escritura' || paso === 'registro' ? (
          <Campo etiqueta={paso === 'registro' ? 'Número de radicado' : 'Número de la escritura (opcional)'} {...conError('numero')}>
            <Entrada valor={f.numero} alCambiar={cambiar('numero')} autoComplete="off" />
          </Campo>
        ) : null}
        {conCita ? (
          <p className={celular ? 'rwa-pie is-2' : 'rw-nota'}>Le avisamos a {corto} apenas la guardes.</p>
        ) : (
          <div>
            <SubirPdf
              etiqueta={`${FORMULARIOS[paso].titulo} en PDF`}
              proposito="acta_entrega"
              archivo={archivo}
              alCambiar={(a) => {
                setArchivo(a);
                setErrores((x) => ({ ...x, archivo: '' }));
              }}
            />
            {errores.archivo ? (
              <p className="rw-error" role="alert">
                <Icono nombre="alerta" tamano={16} />
                {errores.archivo}
              </p>
            ) : null}
          </div>
        )}
        {paso === 'certificado' ? (
          <Casilla
            marcada={aNombre}
            alCambiar={(x: boolean) => {
              setANombre(x);
              setErrores((y) => ({ ...y, nombre: '' }));
            }}
            {...conError('nombre')}
          >
            Está a nombre de {corto}
          </Casilla>
        ) : null}
        {fallo ? (
          <p className="rw-error" role="alert">
            <Icono nombre="alerta" tamano={16} />
            {fallo}
          </p>
        ) : null}
      </form>
    </Dialogo>
  );
}

const DosCampos = ({ dos, children }: { dos: boolean; children: ReactNode }) => (dos ? <div className="rw-form__dos">{children}</div> : <>{children}</>);
