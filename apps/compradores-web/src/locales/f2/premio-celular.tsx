'use client';

/**
 * C12 · Ganaste, en celular y como en la app: la foto con el número, los tres pasos con su avance y su plazo y, en un
 * combo con la identidad lista, los premios. Aquí están también la carga y los avisos comunes de premio y entrega.
 */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { fecha, identidadEnPersona, numeroBoleto, pesos, type PremioRifa, type Reclamo } from '@clover/datos-compradores';
import { Etiqueta, Icono, useIdioma } from '@clover/ui-web';
import { DialogoPremio } from '@/locales/compra2026/combo';
import { FotoDePremio } from '@/locales/compra2026/dibujos';
import { FotoRifa } from '@/locales/kit/rifa';
import { AvisoCelular, Columna, DatosCelular, DockCelular, EnlaceCelular, EnlacesCelular, EstadoCelular, Fila, Grupo, PasosAvance, TituloGrande, type PasoAvance } from './celular';
import { conPunto, minuscula } from './formato';
import { enlaceReclamoPremio, type DatosPremio } from './proceso';

const DIA = 24 * 60 * 60 * 1000;
const MOTIVO_RECHAZO = 'No pudimos confirmar que eres tú con esas fotos.';

/** Pasos, avance y acción principal según el estado del reclamo. Igual que en la app. */
export function estadoPremio(reclamo: Reclamo, rifador: string, ahora: Date) {
  const { identidad, entrega, declaracion } = reclamo.pasos;
  const e = reclamo.entrega;
  const recibido = e?.recibido ?? false;
  const vencido = identidad !== 'hecho' && ahora.getTime() > Date.parse(reclamo.plazo);
  const franja = e ? minuscula(e.franja) : '';

  const uno = 'Verifica tu identidad';
  const enPersona = identidadEnPersona(reclamo);
  const paso1: PasoAvance = enPersona
    ? { titulo: uno, estado: 'En persona', forma: 'disponible', texto: `${enPersona.texto}.` }
    : identidad === 'hecho'
      ? { titulo: uno, estado: 'Hecho', forma: 'hecho' }
      : identidad === 'en_revision'
        ? { titulo: uno, estado: 'En revisión', forma: 'disponible', texto: 'Recibimos tus fotos. Te avisamos en menos de 24 horas.' }
        : identidad === 'rechazado'
          ? { titulo: uno, estado: 'Rechazada', forma: 'disponible', destacado: true, texto: reclamo.rechazo?.motivo ?? MOTIVO_RECHAZO }
          : { titulo: uno, estado: 'Por hacer', forma: 'disponible', destacado: true, texto: 'Foto de tu cédula por ambas caras y una selfie. Toma unos 3 minutos.' };

  const dos = 'Coordina la entrega';
  const acuerda = conPunto(`Acuerda fecha, hora y lugar con ${rifador}`);
  const paso2: PasoAvance =
    identidad !== 'hecho'
      ? { titulo: dos, estado: 'Después del paso 1', forma: 'bloqueado', texto: acuerda }
      : entrega === 'hecho' && e
        ? { titulo: dos, estado: 'Hecho', forma: 'hecho', texto: `Entrega el ${fecha(e.fecha)}, ${franja}.` }
        : entrega === 'en_revision'
          ? { titulo: dos, estado: 'Propuesta enviada', forma: 'disponible', texto: `Te avisamos cuando ${rifador} responda.` }
          : e && !e.acordada
            ? { titulo: dos, estado: 'Propuesta nueva', forma: 'disponible', destacado: true, texto: `${rifador} propuso entregarte tu premio el ${fecha(e.fecha)}, ${franja}.` }
            : { titulo: dos, estado: 'Por hacer', forma: 'disponible', destacado: true, texto: acuerda };

  const tres = { titulo: 'Firma la declaración jurada', texto: 'Declaras que recibiste el premio y que el boleto es tuyo. Se firma el día de la entrega.' };
  const paso3: PasoAvance =
    entrega !== 'hecho'
      ? { ...tres, estado: 'Después del paso 2', forma: 'bloqueado' }
      : declaracion === 'hecho' || recibido
        ? { ...tres, estado: 'Hecho', forma: 'hecho' }
        : declaracion === 'en_revision'
          ? { ...tres, estado: 'En revisión', forma: 'disponible' }
          : { ...tres, estado: 'Por hacer', forma: 'disponible', destacado: true };

  let pasos = [paso1, paso2, paso3];
  if (vencido) pasos = pasos.map((p) => ({ ...p, forma: 'bloqueado' as const, destacado: false }));

  const accion: { texto: string; destino: 'identidad' | 'entrega' | 'reclamo' } = vencido
    ? { texto: 'Abrir un reclamo', destino: 'reclamo' }
    : identidad === 'pendiente'
      ? { texto: 'Verificar mi identidad', destino: 'identidad' }
      : identidad === 'en_revision'
        ? { texto: 'Ver el estado', destino: 'identidad' }
        : identidad === 'rechazado'
          ? { texto: 'Corregir mi verificación', destino: 'identidad' }
          : recibido
            ? { texto: 'Ver el acta de entrega', destino: 'entrega' }
            : entrega === 'hecho'
              ? { texto: 'Ver la entrega', destino: 'entrega' }
              : e && !e.acordada && entrega === 'pendiente'
                ? { texto: 'Revisar la propuesta', destino: 'entrega' }
                : { texto: 'Coordinar la entrega', destino: 'entrega' };

  const dias = Math.max(0, Math.floor((Date.parse(reclamo.plazo) - ahora.getTime()) / DIA));
  const plazo = identidad === 'hecho' || vencido ? null : `Son tres pasos. Hazlo antes del ${fecha(reclamo.plazo)}.`;
  const quedan = plazo === null ? null : dias === 1 ? 'Te queda 1 día' : `Te quedan ${dias} días`;
  return { pasos, accion, plazo, quedan, vencido, recibido };
}

export function PremioCelular({ datos, reclamo, ahora }: { datos: DatosPremio; reclamo: Reclamo; ahora: Date }) {
  const { t } = useIdioma();
  const { boleto, rifa, rifador } = datos.actual;
  const base = `/boletos/${boleto.id}/premio`;
  const estado = estadoPremio(reclamo, rifador.nombre, ahora);
  const { combo } = reclamo;
  const enPersona = identidadEnPersona(reclamo) !== undefined;
  const verificado = reclamo.pasos.identidad === 'hecho';
  // Un combo se entrega premio por premio: con la identidad lista, todo sigue en «Tus premios».
  const p = combo && !estado.vencido && verificado ? { ...estado, recibido: combo.entregados >= combo.total, accion: { texto: 'Ver mis premios', destino: 'entrega' as const } } : estado;
  const atrasada = !p.recibido && Boolean(reclamo.venceEntrega && ahora.getTime() > Date.parse(reclamo.venceEntrega));
  const destino = p.accion.destino === 'reclamo' ? enlaceReclamoPremio(boleto.id) : `${base}/${p.accion.destino}`;
  const [titulo, detalle] = p.vencido
    ? ['Se venció el plazo', `El plazo para reclamar terminó el ${fecha(reclamo.plazo)}. Si tuviste un problema para hacerlo, cuéntanos y lo revisamos.`]
    : combo
      ? p.recibido
        ? [`Ya son tuyos los ${combo.total}`, `Guardamos las ${combo.total} actas en tu boleto.`]
        : [`Son tuyos los ${combo.total}. Ahora reclámalos`, p.plazo ?? (enPersona ? 'Cada premio tiene su fecha y su acta. Al recibir, muestra tu cédula original.' : 'Ya verificamos tu identidad. Cada premio tiene su fecha y su acta.')]
      : p.recibido && reclamo.entrega
        ? ['Ya es tuyo', `Entregado el ${fecha(reclamo.entrega.fecha)}. Guardamos el acta y tu declaración.`]
        : ['Es tuyo. Ahora reclámalo', p.plazo ?? (enPersona ? 'Falta la entrega. Ese día muestras tu cédula original.' : 'Ya verificamos tu identidad. Falta la entrega.')];
  return (
    <>
      <Columna>
        <div className="cb-fotopremio">
          <FotoRifa rifa={rifa} />
          <span className="cb-ficha cb-ficha--ganador">{numeroBoleto(boleto.numero, rifa.cifras)}</span>
        </div>
        <div className="cb-junto">
          <TituloGrande nivel={2} detalle={detalle}>{titulo}</TituloGrande>
          {p.quedan && (
            <Etiqueta tono="pendiente" icono="reloj">
              {t(p.quedan)}
            </Etiqueta>
          )}
        </div>
        {atrasada && !combo && <FilaPlazoVencido boletoId={boleto.id} clover={Boolean(rifa.garantias.respaldo)} />}
        {combo && verificado ? <TarjetaPremios premios={rifa.premios ?? []} /> : <PasosAvance pasos={p.pasos} href={destino} />}
        <DatosCelular
          pares={[
            { rotulo: combo ? 'Premios' : 'Premio', valor: rifa.nombre },
            { rotulo: 'Valor', valor: pesos(rifa.valorPremio, rifa.moneda) },
            { rotulo: 'Rifador', valor: rifador.nombre },
            { rotulo: 'Se sorteó', valor: fecha(rifa.fechaSorteo) },
          ]}
        />
        <AvisoCelular icono="candado">Reclamar no tiene costo. Nadie de Clover ni del rifador te va a pedir dinero, claves ni códigos.</AvisoCelular>
        <EnlacesCelular>
          <EnlaceCelular href={`/mensajes/asistente?pregunta=${encodeURIComponent(`¿Cómo reclamo mi premio de la rifa ${rifa.nombre}?`)}`}>Preguntas sobre tu premio</EnlaceCelular>
          <EnlaceCelular href={enlaceReclamoPremio(boleto.id)}>Abrir un reclamo</EnlaceCelular>
        </EnlacesCelular>
      </Columna>
      <DockCelular>
        <Link className={`cl-btn${p.accion.destino === 'identidad' ? ' cl-btn--compra' : ''}`} href={destino}>
          {t(p.accion.texto)}
        </Link>
      </DockCelular>
    </>
  );
}

/** El rifador no cumplió su plazo: lleva a lo que se puede hacer. */
export function FilaPlazoVencido({ boletoId, premioId, clover }: { boletoId: string; premioId?: string; clover: boolean }) {
  return (
    <Grupo>
      <Fila icono="poliza" titulo="El plazo del rifador ya venció" detalle={clover ? 'Clover responde por la entrega' : 'Mira qué puedes hacer'} href={`/boletos/${boletoId}/premio/respaldo${premioId ? `?premio=${encodeURIComponent(premioId)}` : ''}`} />
    </Grupo>
  );
}

const conDetalle = (p: PremioRifa) => Boolean(p.descripcion || p.datos?.length || p.tipo !== 'articulo');

/** Los premios de un combo en una tarjeta; cada uno abre lo suyo si hay más que contar. */
export function TarjetaPremios({ premios }: { premios: readonly PremioRifa[] }) {
  const [abierto, setAbierto] = useState<PremioRifa | null>(null);
  return (
    <>
      <ul className="ca-tarjeta cb-premios">
        {premios.map((p) => {
          const dentro = (
            <>
              <span className="cb-premios__foto">
                <FotoDePremio premio={p} medida="64px" />
              </span>
              <span className="cb-premios__texto">
                <b>{p.nombre}</b>
                {p.detalle && <small>{p.detalle}</small>}
                <strong>{pesos(p.valor, p.moneda)}</strong>
              </span>
              {conDetalle(p) && <Icono nombre="adelante" tamano={20} className="ca-fila__flecha" />}
            </>
          );
          return (
            <li key={p.id}>
              {conDetalle(p) ? (
                <button type="button" aria-haspopup="dialog" onClick={() => setAbierto(p)}>
                  {dentro}
                </button>
              ) : (
                <div>{dentro}</div>
              )}
            </li>
          );
        })}
      </ul>
      <DialogoPremio premio={abierto} alCerrar={() => setAbierto(null)} />
    </>
  );
}

/** Mientras llega el premio, si falló o si ese boleto no ganó. */
export function PremioCelularEnEspera({ estado, boletoId, alReintentar }: { estado: 'cargando' | 'error' | 'sin-premio'; boletoId: string; alReintentar: () => void }) {
  const { t } = useIdioma();
  let contenido: ReactNode = (
    <div className="cb-carga" role="status" aria-label={t('Cargando tu premio')}>
      <span className="cl-esqueleto" style={{ height: 160 }} />
      <span className="cl-esqueleto" style={{ height: 20, width: '60%' }} />
      <span className="cl-esqueleto" style={{ height: 16 }} />
      <span className="cl-esqueleto" style={{ height: 16, width: '80%' }} />
      {[0, 1, 2].map((i) => (
        <span key={i} className="cl-esqueleto" style={{ height: 56 }} />
      ))}
    </div>
  );
  if (estado === 'error')
    contenido = (
      <EstadoCelular
        error
        icono="alerta"
        titulo="No pudimos cargar tu premio"
        texto="Intenta de nuevo en un momento."
        acciones={
          <button type="button" className="cl-btn" onClick={alReintentar}>
            {t('Intentar de nuevo')}
          </button>
        }
      />
    );
  if (estado === 'sin-premio')
    contenido = (
      <EstadoCelular
        icono="regalo"
        titulo="No tienes premios por reclamar"
        texto="Si uno de tus boletos gana, aquí empiezas a reclamarlo. También te avisamos."
        acciones={
          <>
            <Link className="cl-btn" href="/boletos">
              {t('Ver mis boletos')}
            </Link>
            <Link className="cl-btn cl-btn--texto" href={`/boletos/${boletoId}`}>
              {t('Ver este boleto')}
            </Link>
          </>
        }
      />
    );
  return <Columna>{contenido}</Columna>;
}
