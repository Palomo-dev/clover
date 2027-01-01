'use client';

/** R16 · La entrega de un combo en celular, igual que la app (`src/flujos/f6/EntregaComboVista.tsx`): la lista de premios y los pasos de una vivienda. */
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { formatearFecha, formatearPesos, type Entrega, type EntregaPremio, type PasoVivienda, type Rifa } from '@clover/datos-rifadores';
import { Bloque, Boton, Etiqueta, Icono, useIdioma } from '@clover/ui-web';
import { conArticulo, enMayuscula, enumerar, nombreCorto } from '../../f5/combo';
import { DibujoPremio } from '../../f5/combo-piezas';
import { primerNombre } from '../comunes';
import { detallePremio, diasEntre, enOrden, etiquetaPremio, horaCorta, loQueSigue, quienResponde, rutaPremio } from '../entrega-combo';
import { DialogoPaso, dibujoDe, FORMULARIOS, pasosDeVivienda, pasoVivienda, subidosDe, type QuienGano } from '../entrega-combo-paginas';
import { PersonaApp, TituloApp } from './entrega';
import { PasosApp } from './marco-rifa';
import { DockApp, EnlaceApp, FilaApp, GrupoApp } from './piezas';

/** Lo que queda del plazo, contado desde hoy. */
export function quedan(hoy: string, vence: string): string {
  const d = diasEntre(hoy, vence);
  return d < 0 ? 'venció' : d === 0 ? 'vence hoy' : d === 1 ? 'queda 1 día' : `quedan ${d} días`;
}

/** «Moto y carro: quedan 30 días»: los plazos de lo que falta, juntando los premios que vencen el mismo día. */
export function plazosQueQuedan(premios: readonly EntregaPremio[], hoy: string): { titulo: string; detalle: string }[] {
  const porDia = new Map<string, EntregaPremio[]>();
  const pendientes = premios.filter((p) => !['validada', 'acta_en_revision', 'prescrito'].includes(p.estado));
  for (const p of pendientes.sort((a, b) => (a.vence ?? '').localeCompare(b.vence ?? '') || a.valor - b.valor)) {
    const d = p.vence?.slice(0, 10);
    if (d) porDia.set(d, [...(porDia.get(d) ?? []), p]);
  }
  return [...porDia].map(([d, lista]) => ({ titulo: `${enMayuscula(enumerar(lista.map(nombreCorto)))}: ${quedan(hoy, d)}`, detalle: `Hasta el ${formatearFecha(d)}` }));
}

export function ListaEntregasCelular({ rifa, entrega, quien, boleto, hoy }: { rifa: Rifa; entrega: Entrega; quien: QuienGano; boleto: string; hoy: string }) {
  const { t } = useIdioma();
  const combo = entrega.combo;
  if (!combo) return null;
  const corto = primerNombre(quien.nombre);
  const premios = enOrden(combo.premios);
  const todo = combo.entregados === combo.total;
  const atraso = premios.find((p) => p.estado === 'atrasado');
  const vencio = atraso?.vence?.slice(0, 10);
  const sigue = loQueSigue(premios);
  const verificada = rifa.nivelGarantias === 'verificada';
  const cuerpo = (
    <>
      <Etiqueta tono={todo || atraso ? 'activa' : 'exito'} {...(todo ? { icono: 'check' as const } : atraso ? { icono: 'reloj' as const } : {})}>
        {t(todo ? 'Todo entregado' : atraso ? 'Atrasado' : `Ganó el ${boleto}`)}
      </Etiqueta>
      <h1 className="rwa-h1">{t(atraso ? `${enMayuscula(conArticulo(atraso))} se venció` : combo.texto)}</h1>
      <p className="rwa-fuerte">{t(atraso && vencio ? `Tenías hasta el ${formatearFecha(vencio)}. Entrégalo cuanto antes.` : !todo && !sigue ? 'Ya registraste las actas. Clover las está revisando.' : combo.ayuda)}</p>
      {combo.entregados > 0 ? (
        <div className="rwa-avance" role="progressbar" aria-label={t('Premios entregados')} aria-valuemin={0} aria-valuemax={combo.total} aria-valuenow={combo.entregados} aria-valuetext={t(`${combo.entregados} de ${combo.total}`)}>
          {premios.map((p) => (
            <i key={p.id} className={p.estado === 'validada' ? 'is-hecho' : p.estado === 'atrasado' ? 'is-atraso' : undefined} />
          ))}
        </div>
      ) : null}
    </>
  );
  return (
    <>
      {atraso ? <section className="rwa-atraso" aria-label={t('Cómo va la entrega')}>{cuerpo}</section> : <Bloque tono={todo ? 'trebol' : 'pino'} className={`rwa-bloque rwa-bloque--8 rwa-combo${todo ? ' is-todo' : ''}`} aria-label={t('Cómo va la entrega')}>{cuerpo}</Bloque>}
      {todo ? null : <PersonaApp nombre={quien.nombre} corto={corto} lineas={[`Boleto ${boleto} · ${quien.ciudad}`]} chat={quien.chat} />}
      <nav className="rwa-premios" aria-label={t('Los premios')}>
        {premios.map((p) => {
          const e = etiquetaPremio(p);
          return (
            <Link key={p.id} href={rutaPremio(rifa.id, p.id)}>
              <DibujoPremio premio={dibujoDe(p, rifa)} className="rw-co-foto rw-co-foto--64" />
              <span>
                <span className="rwa-fuerte">{p.nombre}</span>
                <span className="rwa-pie is-2">{t(detallePremio(p))}</span>
                <Etiqueta tono={e.tono} {...(e.icono ? { icono: e.icono } : {})}>{t(e.texto)}</Etiqueta>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </Link>
          );
        })}
      </nav>
      {atraso ? (
        <div className="rwa-tarjeta rwa-tarjeta--gris rwa-gris">
          <Icono nombre="info" tamano={20} />
          <p className="rwa-cuerpo">{t(`Todavía puedes entregarlo tú. Si ${corto} lo pide, lo entrega ${quienResponde(rifa)} y te cobra lo que cueste.`)}</p>
        </div>
      ) : todo ? null : (
        <GrupoApp>
          {plazosQueQuedan(premios, hoy).map((x) => (
            <FilaApp key={x.titulo} icono="reloj" titulo={x.titulo} detalle={x.detalle} />
          ))}
          <FilaApp icono="candado" titulo="La plata sigue guardada" detalle={`Sale cuando estén los ${combo.total}`} />
          <FilaApp icono={verificada ? 'verificado' : 'poliza'} titulo={verificada ? 'Respaldo activo' : 'Póliza activa'} detalle={`Cubre ${formatearPesos(rifa.poliza?.valorAsegurado ?? rifa.premio.valor)}`} />
        </GrupoApp>
      )}
      {todo ? (
        <DockApp><Link className="cl-btn" href={`/rifas/${encodeURIComponent(rifa.id)}/liquidacion`}>{t('Ver mi pago')}</Link></DockApp>
      ) : sigue ? (
        <DockApp><Link className={`cl-btn${sigue.urgente ? '' : ' cl-btn--compra'}`} href={rutaPremio(rifa.id, sigue.premio.id)}>{t(sigue.texto)}</Link></DockApp>
      ) : null}
    </>
  );
}

export function EntregaViviendaCelular({ rifa, premio, entrega, quien, escena, hoy, dialogo, alCambiar }: { rifa: Rifa; premio: EntregaPremio; entrega: Entrega; quien: QuienGano; escena: boolean; hoy: string; dialogo?: boolean; alCambiar: (e: Entrega) => void }) {
  const { t } = useIdioma();
  const v = entrega.vivienda;
  const paso = v ? pasoVivienda(v) : null;
  const [abierto, setAbierto] = useState<PasoVivienda | null>(dialogo ? paso : null);
  const cerrar = useCallback(() => setAbierto(null), []);
  if (!v || !paso) return null;
  const corto = primerNombre(quien.nombre);
  const limite = premio.vence?.slice(0, 10);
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
  const subidos = subidosDe(v, paso);
  const f = FORMULARIOS[paso];
  return (
    <>
      {enMenta ? (
        <Bloque tono="menta" role="status" className="rwa-bloque rwa-bloque--8">
          <h1 className="rwa-h1">{t(titulo)}</h1>
          <p className="rwa-fuerte">{t(apoyo)}</p>
        </Bloque>
      ) : (
        <>
          <DibujoPremio premio={dibujoDe(premio, rifa)} className="rwa-dibujo" />
          <TituloApp detalle={apoyo}>{titulo}</TituloApp>
        </>
      )}
      {subidos.length ? (
        <GrupoApp>
          {subidos.map((d) => (
            <FilaApp
              key={d.tipo}
              icono="check"
              titulo={d.texto}
              detalle={d.subido ? `Subido el ${formatearFecha(d.subido.slice(0, 10))}` : undefined}
              derecha={v.puedeEditar ? <EnlaceApp etiqueta={`Cambiar: ${d.texto}`} alTocar={() => setAbierto(d.tipo)}>Cambiar</EnlaceApp> : undefined}
            />
          ))}
        </GrupoApp>
      ) : null}
      <PasosApp iguales pasos={pasosDeVivienda(v, { corto, limite, enMenta, enRegistro: 'Sube el certificado nuevo' })} />
      {v.puedeEditar ? null : <p className="rwa-cuerpo is-2">{t(entrega.ayuda ?? 'Por ahora no puedes cambiar estos papeles.')}</p>}
      {paso === 'escritura' && v.puedeEditar ? <Boton variante="secundario" bloque onClick={() => setAbierto('cita')}>{t('Cambiar la cita')}</Boton> : null}
      {enMenta || !v.queLlevar.length ? null : <h2 className="rwa-h2">{t('Qué llevar')}</h2>}
      <GrupoApp>
        {enMenta ? null : v.queLlevar.map((x, i) => <FilaApp key={x.titulo} icono={i ? 'documento' : 'perfil'} titulo={x.titulo} detalle={x.detalle} />)}
        {!enMenta && v.gastos ? <FilaApp icono="finanzas" titulo="Gastos de la escritura" detalle={v.gastos.replace(/\.$/, '')} /> : null}
        {enMenta && limite ? <FilaApp icono="reloj" titulo={`Máximo el ${formatearFecha(limite)}`} detalle={enMayuscula(quedan(hoy, limite))} /> : null}
        <FilaApp icono="mensajes" titulo={`Escribirle a ${corto}`} href={quien.chat} />
      </GrupoApp>
      {v.puedeEditar ? (
        <DockApp>
          <Boton variante="compra" {...(f.icono ? { icono: f.icono } : {})} onClick={() => setAbierto(paso)}>{t(f.boton)}</Boton>
        </DockApp>
      ) : null}
      {abierto ? <DialogoPaso key={abierto} paso={abierto} rifa={rifa} premio={premio} tramite={v} corto={corto} escena={escena} alCerrar={cerrar} alGuardar={(e) => { cerrar(); alCambiar(e); }} /> : null}
    </>
  );
}
