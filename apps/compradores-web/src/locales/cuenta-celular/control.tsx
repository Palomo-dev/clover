'use client';

/** «Tu control» en celular, igual que la app: cuánto lleva, sus límites, la pausa y lo que pasa mientras no puede comprar. */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import {
  PERIODO,
  PERIODOS,
  cantidad,
  diaLargo,
  diaSinAno,
  diaYHora,
  faltaDePausa,
  fecha,
  hastaPausa,
  hora,
  pesos,
  plazosParaAlargar,
  seRenueva,
  textoCambio,
  type LimiteGasto,
  type OpcionPausa,
  type RegresoPedido,
  type TuControl,
} from '@clover/datos-compradores';
import { olvidarPausa, pausaPorContar, useControl } from '@/datos/control';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono } from '@/locales';
import { avisar } from '../f3/comunes';
import { useConstancia } from '../control/parada';
import { BarraGasto, Frase, RUTA, llevas, useAccion, useReloj } from '../control/piezas';
import { CancelarCambio, PantallaPoner } from './control-limite';
import { BloqueParada, Cifra, Falta, Puntos, SiNecesitasParar, TarjetaLinea, conQuien, useCual } from './control-piezas';
import { Aparte, Bloque, Boton, BotonCabecera, Centrado, Confirma, Fallo, Fila, FilaRadio, Grupo, Hoja, MarcoApp, Nota, Seccion, Tarjeta, TituloGrande, useTx } from './piezas';

export function ControlCelular({ control }: { control: TuControl }) {
  const abrir = useSearchParams();
  const { comprador } = useSesion();
  const [duro, setDuro] = useState(() => (control.estado === 'libre' ? pausaPorContar(new Date(), comprador?.id) : null));
  const pide = abrir.get('abrir');
  if (control.estado === 'autoexclusion') return <Excluida control={control} />;
  if (pide === 'pausa') return <PantallaPausa control={control} />;
  if (control.estado === 'pausa') return <EnPausa control={control} />;
  if (pide === 'limite') {
    const periodo = PERIODOS.find((p) => p === abrir.get('periodo'));
    return <PantallaPoner control={control} {...(periodo ? { pedido: periodo } : {})} />;
  }
  if (duro !== null)
    return (
      <PausaTerminada
        dias={duro}
        alSeguir={() => {
          olvidarPausa();
          setDuro(null);
        }}
      />
    );
  return control.limites.length > 0 ? <ConLimites control={control} /> : <SinLimites control={control} />;
}

/* ---------- La pausa terminó ---------- */

function PausaTerminada({ dias, alSeguir }: { dias: number; alSeguir: () => void }) {
  const router = useRouter();
  const ir = (ruta: string) => () => {
    alSeguir();
    router.push(ruta);
  };
  return (
    <MarcoApp atras={ir('/descubrir')} cerrar centrada>
      <Centrado
        icono="check"
        titulo="Tu pausa terminó"
        texto={dias === 1 ? 'Fue 1 día. ¿Quieres ponerte un límite antes de volver?' : `Fueron ${dias} días. ¿Quieres ponerte un límite antes de volver?`}
        acciones={[
          { texto: 'Poner un límite', alTocar: ir(`${RUTA}?abrir=limite`) },
          { texto: 'Tomar otra pausa', alTocar: ir(`${RUTA}?abrir=pausa`) },
          { texto: 'Volver a Clover', variante: 'texto', alTocar: ir('/descubrir') },
        ]}
      />
    </MarcoApp>
  );
}

/* ---------- Sin límites ---------- */

function SinLimites({ control }: { control: TuControl }) {
  const t = useTx();
  const { boletos, rifas } = control.mes;
  return (
    <MarcoApp atras="/perfil">
      <TituloGrande detalle="Pon un tope a lo que gastas en boletos. Clover no te deja pasarlo.">Tú decides hasta dónde</TituloGrande>
      {control.faltaEnEstaMoneda && <Nota icono="info" menta>{`Tu límite está en otra moneda. Para comprar, ponte uno en ${control.moneda}.`}</Nota>}
      <Bloque tono="menta">
        <Cifra etiqueta="Este mes llevas" valor={pesos(control.gastado.mes, control.moneda)} />
        <p className="cc-extremos cc-pie-fuerte">
          <span>{t(boletos > 0 ? `${cantidad(boletos, 'boleto')} en ${cantidad(rifas, 'rifa')}` : 'Todavía no has comprado')}</span>
          <Link className="cc-subrayado" href={`${RUTA}/actividad`}>
            {t('Ver detalle')}
          </Link>
        </p>
      </Bloque>
      <Boton href={`${RUTA}?abrir=limite`}>Poner un límite</Boton>
      <SiNecesitasParar control={control} />
    </MarcoApp>
  );
}

/* ---------- Con límites ---------- */

const mesDeHoy = () => diaSinAno(new Date()).split(' de ')[1] ?? '';

function ConLimites({ control }: { control: TuControl }) {
  const { error, leidoEn, recargar } = useControl();
  const [que, setQue] = useState(false);
  const [cancelando, setCancelando] = useState<LimiteGasto | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const falta = PERIODOS.find((p) => !control.limites.some((l) => l.periodo === p));
  return (
    <MarcoApp titulo="Tu control" atras="/perfil" acciones={<BotonCabecera icono="info" etiqueta="Qué cuenta en el límite" alTocar={() => setQue(true)} />}>
      {error && <Nota icono="sin-red">{leidoEn ? `Sin conexión. Tus límites siguen rigiendo; lo que ves es de las ${hora(leidoEn)}.` : 'Sin conexión. Tus límites siguen rigiendo.'}</Nota>}
      {control.limites.map((l) => (
        <TarjetaLimite key={l.periodo} l={l} alCancelar={() => setCancelando(l)} />
      ))}
      {error ? (
        <>
          <Boton
            variante="secundario"
            cargando={pidiendo}
            alTocar={() => {
              setPidiendo(true);
              void recargar().finally(() => setPidiendo(false));
            }}
          >
            Reintentar
          </Boton>
          <Grupo>
            <Fila icono="mensajes" titulo="Hablar con alguien" detalle={conQuien(control.lineaAyuda)} href={`${RUTA}/ayuda`} />
          </Grupo>
        </>
      ) : (
        <>
          {falta && (
            <Boton variante="secundario" icono="mas" href={`${RUTA}?abrir=limite&periodo=${falta}`}>
              {`Agregar límite por ${PERIODO[falta].nombre}`}
            </Boton>
          )}
          <Grupo>
            <Fila icono="documento" titulo="En qué has gastado" detalle={`${cantidad(control.mes.boletos, 'boleto')} en ${mesDeHoy()}`} href={`${RUTA}/actividad`} />
          </Grupo>
          <SiNecesitasParar control={control} />
        </>
      )}
      {que && <HojaQueCuenta alCerrar={() => setQue(false)} />}
      {cancelando && <CancelarCambio limite={cancelando} espera={control.opciones.esperaSubirDias} alCerrar={() => setCancelando(null)} />}
    </MarcoApp>
  );
}

function TarjetaLimite({ l, alCancelar }: { l: LimiteGasto; alCancelar: () => void }) {
  const t = useTx();
  const cambio = textoCambio(l);
  const ruta = `${RUTA}/limite/${l.periodo}`;
  const dentro = (
    <>
      <Icono nombre="reloj" tam={20} />
      <span>{t(cambio ?? '')}</span>
      <Icono nombre="adelante" tam={20} />
    </>
  );
  return (
    <Tarjeta className="cc-limite">
      <Link href={ruta}>
        <span className="cc-extremos cc-pie-fuerte">
          <span>{t(PERIODO[l.periodo].Este)}</span>
          <Icono nombre="adelante" tam={20} />
        </span>
        <span className="cc-limite__queda">
          <strong className="cc-h1">{t(pesos(l.queda, l.moneda))}</strong> <span className="cc-pie-fuerte cc-suave">{t('te quedan')}</span>
        </span>
        <BarraGasto porcentaje={l.porcentaje} etiqueta={llevas(l)} />
        <span className="cc-limite__pie cc-pie cc-suave">
          <span>{t(llevas(l))}</span> <span>{t(seRenueva(l))}</span>
        </span>
      </Link>
      {cambio &&
        (l.cambio?.sePuedeConfirmar ? (
          <Link className="cc-limite__cambio" href={`${ruta}/confirmar`}>
            {dentro}
          </Link>
        ) : (
          <button type="button" className="cc-limite__cambio" aria-haspopup="dialog" onClick={alCancelar}>
            {dentro}
          </button>
        ))}
    </Tarjeta>
  );
}

const HojaQueCuenta = ({ alCerrar }: { alCerrar: () => void }) => {
  const t = useTx();
  return (
    <Hoja titulo="Qué cuenta" alCerrar={alCerrar} acciones={<Boton alTocar={alCerrar}>Entendido</Boton>}>
      <Puntos
        puntos={[
          { icono: 'boleto', titulo: 'Todos los boletos que pagas', detalle: 'En cualquier rifa y con cualquier medio' },
          { icono: 'reloj', titulo: 'Lo que tienes en reserva', detalle: 'Hasta que pagues o se venza' },
          { icono: 'historial', titulo: 'Las devoluciones se restan', detalle: 'En el periodo en que compraste' },
          { icono: 'regalo', titulo: 'Los regalos no cuentan', detalle: 'Ni los premios que ganes' },
        ]}
      />
      <p className="cc-pie cc-suave">{t('Solo tú ves tus límites. Los rifadores no se enteran.')}</p>
    </Hoja>
  );
};

/* ---------- Tomar una pausa o alargarla ---------- */

function PantallaPausa({ control }: { control: TuControl }) {
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTx();
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  const [elegida, setElegida] = useState<OpcionPausa | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enReserva] = useState(control.enReserva > 0);
  // Con la pausa ya puesta cambia el estado: lo que se dice es lo de antes de confirmar.
  const [alarga] = useState(control.estado === 'pausa');
  const [opciones] = useState(() => control.opciones.pausas.filter((p) => !control.pausa || Date.parse(p.hasta) > Date.parse(control.pausa.hasta)));
  const cerrar = () => {
    olvidarFallo();
    setConfirmando(false);
  };
  const empezar = async () => {
    if (!elegida || !(await hacer(() => repo.tomarPausa(elegida.horas, 'web')))) return;
    setConfirmando(false);
    avisar(t(alarga ? 'Alargaste tu pausa' : 'Tu pausa ya empezó'));
    router.push(RUTA);
  };
  return (
    <MarcoApp
      atras={RUTA}
      dock={
        <Boton deshabilitado={!elegida} alTocar={() => setConfirmando(true)}>
          Continuar
        </Boton>
      }
    >
      <TituloGrande detalle={alarga ? 'Se cuenta desde hoy. Tus boletos siguen en juego.' : 'No puedes comprar hasta que termine. Tus boletos siguen en juego.'}>{alarga ? 'Alarga tu pausa' : 'Toma una pausa'}</TituloGrande>
      {opciones.length > 0 ? (
        <Grupo radios etiqueta="Cuánto tiempo">
          {opciones.map((p) => (
            <FilaRadio key={p.horas} texto={p.nombre} detalle={hastaPausa(new Date(), p.hasta)} elegida={elegida?.horas === p.horas} alTocar={() => setElegida(p)} />
          ))}
        </Grupo>
      ) : (
        <Nota icono="info">Ya tienes la pausa más larga. Si necesitas más tiempo, está la autoexclusión.</Nota>
      )}
      <Puntos
        puntos={[
          { icono: 'ojo-tachado', titulo: 'No ves rifas en venta', detalle: 'Tampoco avisos de rifas nuevas' },
          { icono: 'candado', titulo: 'No se puede acortar', detalle: 'Ni pidiéndolo a soporte' },
        ]}
      />
      {confirmando && elegida && (
        <Hoja
          titulo={`Pausa de ${elegida.nombre}${alarga ? ' más' : ''}`}
          alCerrar={cerrar}
          acciones={
            <>
              <Boton cargando={ocupado} alTocar={() => void empezar()}>
                {alarga ? 'Alargar la pausa' : 'Empezar la pausa'}
              </Boton>
              <Boton variante="secundario" deshabilitado={ocupado} alTocar={cerrar}>
                Ahora no
              </Boton>
            </>
          }
        >
          <p>
            <Frase fuerte={diaYHora(elegida.hasta)}>{alarga ? `Ahora termina el ${diaYHora(elegida.hasta)}.` : `Empieza ya y termina sola el ${diaYHora(elegida.hasta)}.`}</Frase>
          </p>
          {!alarga && enReserva && (
            <Nota icono="reloj" menta>
              Tienes una reserva sin pagar. Queda libre.
            </Nota>
          )}
          <Fallo>{fallo}</Fallo>
        </Hoja>
      )}
    </MarcoApp>
  );
}

/* ---------- En pausa ---------- */

function EnPausa({ control }: { control: TuControl }) {
  const ahora = useReloj(60_000);
  const hasta = control.pausa?.hasta ?? ahora.toISOString();
  const mayor = control.opciones.pausas[control.opciones.pausas.length - 1];
  return (
    <MarcoApp titulo="Tu control" atras="/perfil">
      <BloqueParada icono="pausa" titulo="Estás en pausa" texto={`Termina el ${diaYHora(hasta)}.`}>
        <Falta {...faltaDePausa(ahora, hasta)} />
      </BloqueParada>
      <Grupo>
        <Fila icono="boleto" titulo="Tus boletos" detalle={control.porSortear > 0 ? `${control.porSortear} por sortear` : 'Ninguno por sortear'} href="/boletos" />
        <Fila icono="premio" titulo="Tus premios" detalle="Se reclaman igual que siempre" href="/boletos" />
        {control.limites.length > 0 && <Fila icono="reloj" titulo="Tus límites" detalle="Siguen puestos" />}
      </Grupo>
      <Seccion titulo="¿Necesitas más tiempo?">
        <Grupo>
          {mayor && <Fila icono="pausa" titulo="Alargar la pausa" detalle={`Hasta ${mayor.nombre} más`} href={`${RUTA}?abrir=pausa`} />}
          <Fila icono="bloquear" titulo="Autoexclusión" detalle="6 meses o más" href={`${RUTA}/autoexclusion`} />
          <Fila icono="mensajes" titulo="Hablar con alguien" detalle={conQuien(control.lineaAyuda)} href={`${RUTA}/ayuda`} />
        </Grupo>
      </Seccion>
    </MarcoApp>
  );
}

/* ---------- Con la autoexclusión activa: «Tu control» es una pestaña ---------- */

const RAIZ = { titulo: 'Tu control', activa: 'control', pestanas: true } as const;

function Excluida({ control }: { control: TuControl }) {
  const x = control.autoexclusion;
  if (!x) return null;
  if (x.regreso) return x.regreso.sePuedeConfirmar ? <ConfirmarRegreso regreso={x.regreso} /> : <RegresoEnEspera regreso={x.regreso} />;
  if (x.puedePedirVolver) return <Cumplida control={control} />;
  return <Activa control={control} />;
}

const DURO = { '6_meses': 'Se cumplieron los 6\u00A0meses', '1_ano': 'Se cumplió el año', sin_fecha: 'Se cumplió el tiempo mínimo' } as const;

/** Ya podría volver, pero nada cambia hasta que lo pida. */
function Cumplida({ control }: { control: TuControl }) {
  const router = useRouter();
  const t = useTx();
  return (
    <MarcoApp {...RAIZ} centrada>
      <Centrado
        nivel={2}
        icono="check"
        titulo={DURO[control.autoexclusion?.plazo ?? '6_meses']}
        texto="Sigue activa hasta que tú decidas. No hay afán: puedes dejarla el tiempo que quieras."
        acciones={[
          {
            texto: 'Seguir sin comprar',
            alTocar: () => {
              avisar(t('Sigue activa. Aquí estamos si necesitas algo'));
              router.push('/boletos');
            },
          },
          { texto: 'Quiero volver a comprar', href: `${RUTA}/volver` },
        ]}
      />
    </MarcoApp>
  );
}

function Activa({ control }: { control: TuControl }) {
  const t = useTx();
  const { bajar, ocupado } = useConstancia();
  const x = control.autoexclusion;
  if (!x) return null;
  const alargar = plazosParaAlargar(control);
  const lista = alargar.map((p) => (p.plazo === 'sin_fecha' ? 'sin fecha' : `a ${p.nombre}`)).join(' o ');
  const dias = x.diasRestantes;
  return (
    <MarcoApp {...RAIZ}>
      <BloqueParada icono="bloquear" titulo="Autoexclusión activa" texto={x.hasta ? `Del ${fecha(x.desde)} al ${fecha(x.hasta)}. No se puede acortar.` : `Desde el ${fecha(x.desde)}. Desde el ${fecha(x.volverDesde)} puedes pedir volver.`}>
        {x.hasta && dias !== undefined ? <Falta cifra={String(dias)} resto={dias === 1 ? 'día más' : 'días más'} /> : <p className="cc-h1">{t('Sin fecha de fin')}</p>}
      </BloqueParada>
      <Grupo>
        <Fila icono="documento" titulo="Constancia" detalle="PDF · también está en tu correo" alTocar={bajar} deshabilitada={ocupado} />
        {alargar.length > 0 && <Fila icono="mas" titulo="Alargarla" detalle={lista.charAt(0).toUpperCase() + lista.slice(1)} href={`${RUTA}/autoexclusion?alargar=si`} />}
        <Fila icono="historial" titulo="En qué has gastado" href={`${RUTA}/actividad`} />
      </Grupo>
      <Seccion titulo="No tienes que hacerlo a solas">
        <TarjetaLinea numero={control.lineaAyuda} detalle={control.lineaAyuda === '106' ? 'Salud mental, gratis y a toda hora' : 'Gratis y en reserva'} />
        <Grupo>
          <Fila icono="info" titulo="Más ayuda" detalle="Señales, consejos y a quién acudir" href={`${RUTA}/ayuda`} />
        </Grupo>
      </Seccion>
    </MarcoApp>
  );
}

/* ---------- Volver ---------- */

function useSeguirSinComprar() {
  const repo = useRepositorio();
  const t = useTx();
  const a = useAccion();
  const seguir = async () => {
    if (!(await a.hacer(() => repo.cancelarRegreso()))) return false;
    avisar(t('Sigue activa. Aquí estamos si necesitas algo'));
    return true;
  };
  return { ...a, seguir };
}

function RegresoEnEspera({ regreso: r }: { regreso: RegresoPedido }) {
  const ahora = useReloj(60_000);
  const { ocupado, fallo, seguir } = useSeguirSinComprar();
  const [preguntando, setPreguntando] = useState(false);
  const dias = Math.max(1, Math.ceil((Date.parse(r.confirmarDesde) - ahora.getTime()) / 86_400_000));
  return (
    <MarcoApp {...RAIZ}>
      <BloqueParada tono="menta" titulo="Pediste volver" texto={`El ${diaLargo(r.confirmarDesde)}. Mientras tanto no puedes comprar.`}>
        <Falta cifra={String(dias)} resto={dias === 1 ? 'día para confirmarlo' : 'días para confirmarlo'} />
      </BloqueParada>
      <Grupo>
        <Fila icono="reloj" titulo="Tu límite al volver" detalle={`${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}`} />
      </Grupo>
      <Boton variante="secundario" alTocar={() => setPreguntando(true)}>
        Mejor sigo sin comprar
      </Boton>
      {preguntando && (
        <Confirma
          titulo="¿Seguir sin comprar?"
          texto="La autoexclusión sigue activa. Si después quieres volver, lo pides otra vez."
          alCerrar={() => setPreguntando(false)}
          confirmar={{ texto: 'Seguir sin comprar', cargando: ocupado, alTocar: () => void seguir().then((ok) => ok && setPreguntando(false)) }}
          cancelar={{ texto: 'Dejar el pedido' }}
        >
          <Fallo>{fallo}</Fallo>
        </Confirma>
      )}
    </MarcoApp>
  );
}

function ConfirmarRegreso({ regreso: r }: { regreso: RegresoPedido }) {
  const repo = useRepositorio();
  const router = useRouter();
  const t = useTx();
  const { ocupado, fallo, hacer, seguir } = useSeguirSinComprar();
  const { marcar, trabaja } = useCual<'seguir' | 'volver'>(ocupado);
  const limite = `${pesos(r.limite, r.moneda)} por ${PERIODO[r.periodo].nombre}`;
  const volver = async () => {
    marcar('volver');
    if (!(await hacer(() => repo.confirmarRegreso()))) return;
    avisar(t(`Volviste con un límite de ${limite}`));
    router.push('/descubrir');
  };
  return (
    <MarcoApp {...RAIZ} centrada>
      <Centrado
        nivel={2}
        icono="reloj"
        titulo="¿Quieres volver a comprar?"
        texto={`Vuelves con un límite de ${limite}. Puedes ponerte otra pausa cuando quieras.`}
        acciones={[
          {
            texto: 'Seguir sin comprar',
            cargando: trabaja('seguir'),
            alTocar: () => {
              marcar('seguir');
              void seguir();
            },
          },
          { texto: 'Volver a comprar', cargando: trabaja('volver'), alTocar: () => void volver() },
        ]}
      />
      <Fallo>{fallo}</Fallo>
      <Aparte>{`Tienes hasta el ${fecha(r.confirmarHasta)} para responder.`}</Aparte>
    </MarcoApp>
  );
}
