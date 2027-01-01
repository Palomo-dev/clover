'use client';

/** Las páginas de «Tu control» en celular, igual que la app: en qué ha gastado, la autoexclusión, la ayuda y volver. */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  NOMBRE_DOCUMENTO,
  PERIODO,
  diaLargo,
  diaSinAno,
  enDias,
  fechaCorta,
  lineaDeAyuda,
  mesCorto,
  nombreMes,
  pesos,
  plataCorta,
  plazosParaAlargar,
  type ActividadGasto,
  type OpcionPlazo,
  type PeriodoLimite,
  type TuControl,
} from '@clover/datos-compradores';
import { BarraPasos, Casilla } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { usePaisApp } from '@/idiomas';
import { Icono } from '@/locales';
import { copiar, puedeCompartir } from '../f3/comunes';
import { useCodigo } from '../control/codigo';
import { useBajarCompras } from '../control/descarga-compras';
import { numerosDe } from '../control/movimientos';
import { useConstancia } from '../control/parada';
import { Frase, RUTA, tieneMotivo, useAccion } from '../control/piezas';
import { CadaCuanto, CampoCodigo, CampoMonto, NotaFuerte, Puntos, Rapidos, TarjetaLinea } from './control-piezas';
import { Aparte, Bloque, Boton, Botones, Centrado, Enlace, Esperando, Fallo, Fila, FilaRadio, Grupo, MarcoApp, NoCargo, Nota, Seccion, Tarjeta, TituloGrande, useTx } from './piezas';

/* ---------- En qué has gastado ---------- */

const GASTADO = 'En qué has gastado';
/** Lo más alto que llega una barra. */
const ALTO = 112;

/** Una barra por mes con su valor encima. Al tocarla se ve ese mes. */
function Meses({ datos, alElegir }: { datos: ActividadGasto; alElegir: (mes: string) => void }) {
  const t = useTx();
  const tope = Math.max(1, ...datos.meses.map((m) => m.gastado));
  return (
    <Tarjeta>
      <div className="cc-meses" role="group" aria-label={t('Últimos 6 meses')}>
        {datos.meses.map((m) => (
          <button key={m.mes} type="button" aria-pressed={m.mes === datos.mes} aria-label={`${t(nombreMes(m.mes))}: ${t(pesos(m.gastado, datos.moneda))}`} onClick={() => alElegir(m.mes)}>
            <small>{t(plataCorta(m.gastado))}</small>
            <i style={{ height: Math.max(4, Math.round((m.gastado / tope) * ALTO)) }} />
            <span>{t(mesCorto(m.mes))}</span>
          </button>
        ))}
      </div>
    </Tarjeta>
  );
}

export function ActividadCelular({ control }: { control: TuControl }) {
  const t = useTx();
  const [mes, setMes] = useState<string | undefined>(undefined);
  const carga = useConsulta((r) => r.actividadGasto(mes), [mes]);
  const { bajar, bajando } = useBajarCompras();
  // Al cambiar de mes se deja lo que se ve hasta que llegue el otro.
  const [visto, setVisto] = useState<ActividadGasto | null>(null);
  if (carga.estado === 'listo' && carga.datos !== visto) setVisto(carga.datos);
  const d = carga.estado === 'listo' ? carga.datos : carga.estado === 'cargando' ? visto : null;

  if (!d)
    return (
      <MarcoApp titulo={GASTADO} atras={RUTA}>
        {carga.estado === 'error' ? <NoCargo titulo="No pudimos cargar tus compras" texto="Revisa tu conexión e intenta de nuevo." alReintentar={carga.recargar} /> : <Esperando etiqueta="Cargando tus compras" altos={[88, 190, 200]} />}
      </MarcoApp>
    );
  const plata = (v: number) => pesos(v, d.moneda);
  if (d.siempre.gastado === 0 && d.siempre.boletos === 0 && d.meses.every((m) => m.gastado === 0))
    return (
      <MarcoApp titulo={GASTADO} atras={RUTA} centrada>
        <Centrado
          nivel={2}
          icono="documento"
          titulo="Este mes no has gastado"
          texto="Aquí vas a ver cada compra y cuánto suman, mes a mes."
          acciones={[...(control.estado === 'libre' ? [{ texto: 'Poner un límite', href: `${RUTA}?abrir=limite` }] : []), { texto: 'Volver', href: RUTA }]}
        />
      </MarcoApp>
    );
  return (
    <MarcoApp titulo={GASTADO} atras={RUTA}>
      <div className="cc-gastado">
        <p className="cc-pie-fuerte cc-suave">{t(nombreMes(d.mes))}</p>
        <p className="cc-display">{t(plata(d.gastado))}</p>
      </div>
      <Meses datos={d} alElegir={setMes} />
      <Seccion titulo="Compras del mes">
        {d.compras.length > 0 ? (
          <Grupo>
            {d.compras.map((c) => (
              <Fila
                key={c.boletoId}
                icono="boleto"
                titulo={c.rifa}
                detalle={[fechaCorta(c.compradaEn), t(numerosDe(c.numeros)), c.devuelto > 0 ? t(c.devuelto >= c.valor ? 'Devuelto' : `Te devolvimos ${plata(c.devuelto)}`) : ''].filter(Boolean).join(' · ')}
                derecha={<span className="cc-valor">{t(plata(c.valor))}</span>}
                href={`/boletos/${c.boletoId}`}
              />
            ))}
          </Grupo>
        ) : (
          <p className="cc-suave">{t('Ese mes no compraste.')}</p>
        )}
      </Seccion>
      <Seccion titulo="Desde que entraste">
        <Tarjeta>
          <dl className="cc-datos">
            {[
              ['Gastado', plata(d.siempre.gastado)],
              ['Devuelto', plata(d.siempre.devuelto)],
              ['Premios ganados', String(d.siempre.premios)],
              ['Boletos', String(d.siempre.boletos)],
            ].map(([rotulo = '', valor = '']) => (
              <div key={rotulo}>
                <dt>{t(rotulo)}</dt>
                <dd className="cc-h3">{t(valor)}</dd>
              </div>
            ))}
          </dl>
        </Tarjeta>
      </Seccion>
      <Boton variante="secundario" icono="descargar" cargando={bajando} alTocar={() => void bajar(d)}>
        Descargar en Excel
      </Boton>
      <Aparte>Las devoluciones se restan. Los regalos no cuentan.</Aparte>
    </MarcoApp>
  );
}

/* ---------- Autoexclusión ---------- */

type Paso = 'que' | 'plazo' | 'revisar' | 'codigo' | 'listo' | 'fallo';
const TITULOS = { plazo: '¿Por cuánto tiempo?', revisar: 'Esto pasa hoy', codigo: 'Escribe el código' } as const;
const ORDEN: Paso[] = ['que', 'plazo', 'revisar', 'codigo'];

export function AutoexclusionCelular({ control }: { control: TuControl }) {
  const pedido = useSearchParams().get('alargar');
  const router = useRouter();
  const repo = useRepositorio();
  const t = useTx();
  const [alarga] = useState(pedido === 'si' && control.estado === 'autoexclusion');
  const [paso, setPaso] = useState<Paso>(alarga ? 'plazo' : 'que');
  const [plazo, setPlazo] = useState<OpcionPlazo | null>(null);
  const [entiende, setEntiende] = useState(false);
  const [valor, setValor] = useState('');
  const [enPausa, setEnPausa] = useState(false);
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  // Lo que tenía al empezar: cuando quede activa ya no se puede volver a preguntar.
  const [conReserva] = useState(control.enReserva > 0);
  const cual = plazo?.plazo ?? '6_meses';
  const pedir = useCallback(() => repo.pedirCodigoAutoexclusion(cual), [repo, cual]);
  const codigo = useCodigo(pedir);
  const cifras = codigo.enviado?.codigo.cifras ?? 6;

  const irA = (p: Paso) => {
    setPaso(p);
    window.scrollTo({ top: 0 });
  };
  const aCodigo = () => {
    irA('codigo');
    void codigo.enviar();
  };
  const atras = () => {
    if (ocupado) return;
    olvidarFallo();
    setValor('');
    if (paso === 'fallo') return irA('codigo');
    const i = ORDEN.indexOf(paso);
    if (i <= (alarga ? 1 : 0)) return router.push(RUTA);
    irA(ORDEN[i - 1] ?? 'que');
  };

  const activar = async () => {
    if (!plazo || valor.length < cifras) return;
    let explicado = true;
    const r = await hacer(async () => {
      try {
        return await repo.autoexcluirse(plazo.plazo, valor, 'web');
      } catch (e) {
        explicado = tieneMotivo(e);
        throw e;
      }
    });
    if (r) return irA('listo');
    setValor('');
    if (explicado) return;
    // Fue un daño nuestro o la conexión: mientras tanto, que no pueda comprar.
    const pausa = control.estado === 'libre' ? await hacer(() => repo.tomarPausa(24, 'web')) : null;
    olvidarFallo();
    setEnPausa(pausa !== null || control.estado === 'pausa');
    irA('fallo');
  };

  if (paso === 'listo') return <Listo control={control} {...(plazo?.hasta ? { hasta: plazo.hasta } : {})} alarga={alarga} />;

  if (paso === 'fallo')
    return (
      <MarcoApp titulo="Autoexclusión" atras={atras} centrada>
        <Centrado
          nivel={2}
          icono="alerta"
          tono="ambar"
          titulo={alarga ? 'No quedó guardado' : 'Todavía no quedó activa'}
          texto={
            alarga
              ? 'Hubo un problema nuestro. La autoexclusión que ya tienes sigue activa.'
              : enPausa
                ? 'Hubo un problema nuestro. Mientras lo arreglamos te dejamos en pausa de 24 horas, para que no puedas comprar.'
                : 'No pudimos conectarnos. Revisa tu conexión e intenta de nuevo.'
          }
          acciones={[
            { texto: 'Intentar de nuevo', alTocar: aCodigo },
            { texto: 'Escribir a soporte', href: `/perfil/cuenta/reclamo?tipo=cuenta&texto=${encodeURIComponent('No pude activar la autoexclusión.')}` },
          ]}
        />
      </MarcoApp>
    );

  if (paso === 'que') return <Que control={control} alSeguir={() => irA('plazo')} />;

  const plazos = alarga ? plazosParaAlargar(control) : control.opciones.plazos;
  const hastaCuando = diaLargo(plazo?.hasta ?? plazo?.minimoHasta ?? new Date());
  return (
    <MarcoApp
      titulo={alarga ? 'Alargar la autoexclusión' : 'Autoexclusión'}
      atras={atras}
      dock={
        paso === 'codigo' ? (
          <Boton cargando={ocupado} deshabilitado={valor.length < cifras} alTocar={() => void activar()}>
            {alarga ? 'Alargar la autoexclusión' : 'Activar la autoexclusión'}
          </Boton>
        ) : (
          <Boton deshabilitado={paso === 'plazo' ? !plazo : !entiende} alTocar={paso === 'plazo' ? () => irA('revisar') : aCodigo}>
            Continuar
          </Boton>
        )
      }
    >
      <BarraPasos className="cc-barra-pasos" actual={ORDEN.indexOf(paso)} total={3} titulo={t(TITULOS[paso])} />
      {paso === 'plazo' ? (
        <>
          <Grupo radios etiqueta="Por cuánto tiempo">
            {plazos.map((p) => (
              <FilaRadio
                key={p.plazo}
                texto={p.nombre}
                detalle={p.hasta ? `Hasta el ${diaLargo(p.hasta)}` : 'Dura al menos 1 año. Después decides tú'}
                elegida={plazo?.plazo === p.plazo}
                alTocar={() => {
                  setPlazo(p);
                  setEntiende(false);
                }}
              />
            ))}
          </Grupo>
          <Nota icono="info">Cuando se cumpla el tiempo no vuelves a comprar por accidente: tienes que pedirlo.</Nota>
        </>
      ) : paso === 'revisar' ? (
        <>
          <Revisar control={control} conReserva={!alarga && conReserva} />
          <Casilla marcada={entiende} alCambiar={setEntiende} className="cc-entiendo">
            <Frase fuerte={hastaCuando}>{plazo?.hasta ? `Entiendo que no puedo comprar hasta el ${hastaCuando} y que no se puede acortar.` : `Entiendo que no puedo comprar al menos hasta el ${hastaCuando} y que no se puede acortar.`}</Frase>
          </Casilla>
        </>
      ) : (
        <CampoCodigo
          codigo={codigo}
          valor={valor}
          alCambiar={(v) => {
            olvidarFallo();
            setValor(v);
          }}
          error={fallo}
          ocupado={ocupado}
        />
      )}
      {paso !== 'codigo' && <Fallo>{fallo}</Fallo>}
    </MarcoApp>
  );
}

function Que({ control, alSeguir }: { control: TuControl; alSeguir: () => void }) {
  const activa = control.estado === 'autoexclusion';
  return (
    <MarcoApp atras={RUTA} dock={activa ? <Boton href={RUTA}>Ver tu control</Boton> : <Boton alTocar={alSeguir}>Elegir por cuánto tiempo</Boton>}>
      <TituloGrande detalle="Es para cuando comprar boletos dejó de ser un gusto.">Cierra la puerta por un tiempo</TituloGrande>
      <Puntos
        puntos={[
          { icono: 'bloquear', titulo: 'No puedes comprar', detalle: `Con tu ${NOMBRE_DOCUMENTO(control.moneda)}, en ninguna cuenta` },
          { icono: 'ojo-tachado', titulo: 'No te mostramos rifas', detalle: 'Ni videos, avisos o correos' },
          { icono: 'candado', titulo: 'Nadie la puede acortar', detalle: 'Tampoco soporte' },
          { icono: 'silencio', titulo: 'No se le cuenta a nadie', detalle: 'Ni a rifadores ni a tus grupos' },
        ]}
      />
      <Seccion titulo="Lo que sigue igual">
        <Puntos
          puntos={[
            { icono: 'boleto', titulo: 'Tus boletos juegan', detalle: 'Y ves el resultado' },
            { icono: 'premio', titulo: 'Tus premios se entregan', detalle: 'Con el mismo plazo y respaldo' },
            { icono: 'mensajes', titulo: 'Soporte y reclamos', detalle: 'Siempre abiertos' },
          ]}
        />
      </Seccion>
      {!activa && (
        <Enlace centrado href={`${RUTA}?abrir=pausa`}>
          Prefiero una pausa corta
        </Enlace>
      )}
    </MarcoApp>
  );
}

function Revisar({ control, conReserva }: { control: TuControl; conReserva: boolean }) {
  const carga = useConsulta((r) => r.boletos(), []);
  const nombres = carga.estado === 'listo' ? [...new Set(carga.datos.filter((b) => b.boleto.estado === 'en_venta' || b.boleto.estado === 'sorteo_pendiente').map((b) => b.rifa.nombre))] : [];
  const n = control.porSortear;
  return (
    <Puntos
      puntos={[
        ...(n > 0 ? [{ icono: 'boleto' as const, titulo: n === 1 ? 'Tu boleto sigue en juego' : `Tus ${n} boletos siguen en juego`, detalle: nombres.length > 0 ? nombres.slice(0, 3).join(', ') : 'Y si ganas, el premio es tuyo' }] : []),
        ...(conReserva ? [{ icono: 'reloj' as const, titulo: 'Tu reserva queda libre', detalle: 'Lo que no habías pagado' }] : []),
        { icono: 'sin-notificaciones', titulo: 'Dejas de recibir promociones', detalle: 'Solo resultados, premios y soporte' },
        { icono: 'silencio', titulo: 'Tus grupos y canales se silencian', detalle: 'Puedes seguir leyendo tus chats' },
      ]}
    />
  );
}

function Listo({ control, hasta, alarga }: { control: TuControl; hasta?: string; alarga: boolean }) {
  const t = useTx();
  const { bajar, ocupado } = useConstancia();
  const linea = lineaDeAyuda(control.lineaAyuda);
  const mensaje = hasta ? `Hasta el ${diaLargo(hasta)} no puedes comprar en Clover. Te mandamos la constancia al correo.` : 'No puedes comprar en Clover hasta que tú decidas volver. Te mandamos la constancia al correo.';
  return (
    <MarcoApp activa="control" centrada className="cc-listo">
      <span className="cc-listo__icono" aria-hidden="true">
        <Icono nombre="check" tam={48} />
      </span>
      <div className="cc-titulo" role="status">
        <h1 className="cc-h1">{t(alarga ? 'Listo. Quedó alargada' : 'Listo. Quedó activa')}</h1>
        <p>
          <Frase fuerte={hasta ? diaLargo(hasta) : 'hasta que tú decidas volver'}>{mensaje}</Frase>
        </p>
      </div>
      <Botones>
        <Boton href="/boletos">Ir a mis boletos</Boton>
        <Boton variante="secundario" icono="descargar" cargando={ocupado} alTocar={bajar}>
          Descargar la constancia
        </Boton>
      </Botones>
      <TarjetaLinea numero={control.lineaAyuda} detalle={control.lineaAyuda === '106' ? 'Gratis, en reserva, a toda hora' : linea.corto} />
    </MarcoApp>
  );
}

/* ---------- Ayuda ---------- */

/** El número en grande sobre oscuro: se marca al tocar el botón. */
function BloqueLinea({ numero }: { numero: string }) {
  const t = useTx();
  const linea = lineaDeAyuda(numero);
  return (
    <Bloque tono="pino">
      <p className="cc-fuerte">{t(linea.rotulo)}</p>
      <p className="cc-numero" data-largo={numero.length > 4 ? 'si' : undefined}>
        {t(numero)}
      </p>
      <p className="cc-pie">{t(linea.largo)}</p>
      <Boton variante="compra" icono="celular" href={linea.marcar} externo>
        {`Llamar al ${numero}`}
      </Boton>
    </Bloque>
  );
}

const Senales = () => (
  <Seccion titulo="Señales para parar">
    <Puntos
      puntos={[
        { icono: 'banco', titulo: 'Gastas plata de otra cosa', detalle: 'Del arriendo, el mercado o una deuda' },
        { icono: 'historial', titulo: 'Compras para recuperar', detalle: 'Lo que ya gastaste no vuelve con otro boleto' },
        { icono: 'ojo-tachado', titulo: 'Se lo escondes a alguien', detalle: 'O dices que gastaste menos' },
        { icono: 'reloj', titulo: 'Piensas en eso todo el día', detalle: 'Y te cuesta dejarlo' },
      ]}
    />
  </Seccion>
);

const EmpiezaHoy = ({ estado }: { estado: TuControl['estado'] }) =>
  estado === 'autoexclusion' ? null : (
    <Seccion titulo="Empieza hoy">
      <Grupo>
        {estado === 'libre' && <Fila icono="reloj" titulo="Poner un límite" href={`${RUTA}?abrir=limite`} />}
        <Fila icono="pausa" titulo={estado === 'libre' ? 'Tomar una pausa' : 'Alargar la pausa'} href={`${RUTA}?abrir=pausa`} />
        <Fila icono="bloquear" titulo="Autoexclusión" href={`${RUTA}/autoexclusion`} />
      </Grupo>
    </Seccion>
  );

export function AyudaCelular({ control }: { control: TuControl }) {
  return (
    <MarcoApp atras={RUTA}>
      <TituloGrande>No tienes que hacerlo a solas</TituloGrande>
      <BloqueLinea numero={control.lineaAyuda} />
      <Senales />
      <EmpiezaHoy estado={control.estado} />
      <Enlace centrado href={`${RUTA}/ayuda-otra`}>
        Me preocupa otra persona
      </Enlace>
    </MarcoApp>
  );
}

function Acompanar({ numero }: { numero: string }) {
  const t = useTx();
  const linea = lineaDeAyuda(numero);
  const [copiado, setCopiado] = useState(false);
  const compartir = async () => {
    const url = `${window.location.origin}/ayuda`;
    const texto = t('Si comprar boletos dejó de ser un gusto, aquí hay ayuda.');
    if (puedeCompartir()) return void navigator.share({ text: texto, url }).catch(() => undefined);
    await copiar(`${texto} ${url}`, t('Copiamos el enlace'));
    setCopiado(true);
  };
  return (
    <>
      <Grupo>
        <Fila icono="mensajes" titulo="Háblalo en calma" detalle="Sin regaños y fuera del momento de comprar" />
        <Fila icono="banco" titulo="No le prestes para boletos" detalle="Ni pagues sus deudas de juego" />
        <Fila
          icono="celular"
          titulo={`Llamen a la ${linea.nombre}`}
          detalle={linea.familia}
          derecha={
            <Boton compacto href={linea.marcar} externo etiqueta={`Llamar a la ${linea.nombre}`}>
              Llamar
            </Boton>
          }
        />
        <Fila icono="compartir" titulo={copiado ? 'Enlace copiado' : 'Comparte esta ayuda'} detalle="Le llega el enlace, no quién lo pidió" alTocar={() => void compartir()} />
      </Grupo>
      <Seccion titulo="Si es menor de edad">
        <Tarjeta className="cc-tarjeta--columna">
          <p className="cc-cuerpo">{t('En Clover no puede haber cuentas de menores. Cuéntanos y la cerramos.')}</p>
          <Boton variante="secundario" href={`/perfil/cuenta/reclamo?tipo=cuenta&texto=${encodeURIComponent(t('Creo que esta cuenta es de una persona menor de edad: '))}`}>
            Reportar una cuenta
          </Boton>
        </Tarjeta>
      </Seccion>
      <Aparte>Por reserva no te decimos si alguien tiene cuenta, límites o autoexclusión.</Aparte>
    </>
  );
}

const OTRA = 'La autoexclusión solo la puede pedir cada quien. Tú sí puedes acompañar.';

export function OtraCelular({ control }: { control: TuControl }) {
  return (
    <MarcoApp atras={`${RUTA}/ayuda`}>
      <TituloGrande detalle={OTRA}>Cómo ayudar a alguien</TituloGrande>
      <Acompanar numero={control.lineaAyuda} />
    </MarcoApp>
  );
}

/** `/ayuda`: se comparte y se abre sin cuenta. Con sesión, la línea es la de la cuenta. */
export function AyudaPublicaCelular() {
  const pais = usePaisApp();
  const { comprador } = useSesion();
  const { control } = useControl();
  const paises = useConsulta((r) => r.paises(), []);
  const numero = control?.lineaAyuda ?? (paises.estado === 'listo' ? paises.datos.find((p) => p.codigo === pais)?.lineaAyuda : undefined) ?? '106';
  return (
    <MarcoApp atras={comprador ? RUTA : '/rifas'} pie>
      <TituloGrande>No tienes que hacerlo a solas</TituloGrande>
      {!control && paises.estado === 'cargando' ? <Esperando etiqueta="Cargando" altos={[290]} /> : <BloqueLinea numero={numero} />}
      <Senales />
      <EmpiezaHoy estado={control?.estado ?? 'libre'} />
      <div id="otra-persona" className="cc-ancla">
        <TituloGrande nivel={2} detalle={OTRA}>
          Cómo ayudar a alguien
        </TituloGrande>
      </div>
      <Acompanar numero={numero} />
    </MarcoApp>
  );
}

/* ---------- Volver a comprar ---------- */

export function VolverCelular({ control }: { control: TuControl }) {
  const router = useRouter();
  const repo = useRepositorio();
  const t = useTx();
  const [paso, setPaso] = useState<'limite' | 'codigo'>('limite');
  const [periodo, setPeriodo] = useState<PeriodoLimite>('mes');
  const [valor, setValor] = useState(0);
  const [escrito, setEscrito] = useState('');
  const { ocupado, fallo, hacer, olvidarFallo } = useAccion();
  const pedir = useCallback(() => repo.pedirCodigoRegreso(), [repo]);
  const codigo = useCodigo(pedir);
  const x = control.autoexclusion;
  const puede = Boolean(x?.puedePedirVolver && !x.regreso);
  useEffect(() => {
    if (!puede) router.replace(RUTA);
  }, [puede, router]);
  if (!puede) return null;
  const { esperaVolverDias: espera, limiteVolverMeses: meses } = control.opciones;
  const cifras = codigo.enviado?.codigo.cifras ?? 6;
  const atras = () => {
    if (ocupado) return;
    olvidarFallo();
    setEscrito('');
    if (paso === 'codigo') setPaso('limite');
    else router.push(RUTA);
  };
  const enviar = async () => {
    if (!(await hacer(() => repo.pedirRegreso({ periodo, limite: valor, codigo: escrito })))) setEscrito('');
  };
  return (
    <MarcoApp
      titulo="Volver a comprar"
      atras={atras}
      dock={
        paso === 'limite' ? (
          <Boton
            deshabilitado={valor === 0}
            alTocar={() => {
              setPaso('codigo');
              window.scrollTo({ top: 0 });
              void codigo.enviar();
            }}
          >
            Pedir volver
          </Boton>
        ) : (
          <Boton cargando={ocupado} deshabilitado={escrito.length < cifras} alTocar={() => void enviar()}>
            Confirmar el pedido
          </Boton>
        )
      }
    >
      {paso === 'limite' ? (
        <>
          <NotaFuerte fuerte={`Piénsalo ${espera} días.`}>{`Piénsalo ${espera} días. El ${diaSinAno(enDias(new Date(), espera))} te preguntamos otra vez. Si no respondes, la autoexclusión sigue.`}</NotaFuerte>
          <div className="cc-con-limite">
            <h2 className="cc-h2">{t('Vuelve con un límite')}</h2>
            <p className="cc-suave">{t(`Es obligatorio los primeros ${meses} meses. Luego lo cambias cuando quieras.`)}</p>
          </div>
          <CadaCuanto activa={periodo} alCambiar={setPeriodo} />
          <CampoMonto valor={valor} moneda={control.moneda} alCambiar={setValor} etiqueta={`Tu límite por ${PERIODO[periodo].nombre}`} />
          <Rapidos valores={control.opciones.botonesVolver} valor={valor} moneda={control.moneda} alElegir={setValor} />
        </>
      ) : (
        <>
          <TituloGrande nivel={2}>Escribe el código</TituloGrande>
          <CampoCodigo
            codigo={codigo}
            valor={escrito}
            alCambiar={(v) => {
              olvidarFallo();
              setEscrito(v);
            }}
            error={fallo}
            ocupado={ocupado}
          />
        </>
      )}
    </MarcoApp>
  );
}
