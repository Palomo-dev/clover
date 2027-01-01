'use client';

/**
 * C10 · El boleto (tableros BoletoDetalle, BoletoSellando, BoletoDemorado, BoletoPendiente, BoletoGanador, BoletoNoGano,
 * BoletoOpciones, BoletoQR, BoletoCompartir y SelloPrueba, y los de tableta). A la izquierda el boleto, el sello, cómo
 * sale el ganador y la historia; al lado, en qué va y los datos. En tableta y celular va todo en una columna.
 */
import { useDescargar } from '@/datos/documentos';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { avancePremio, fecha, fechaHora, hora, miles, nivelDe, nombreLoteria, pesos, premioRecibido, textoEntrega, yaSeEntrego, type BoletoConRifa, type EventoLinea, type Reclamo, type SelloBoleto } from '@clover/datos-compradores';
import { BotonIcono, InsigniaVerificado, SelloGarantias } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { useSinRed } from '@/locales/f1/comun';
import { HuellaBoleto } from '@/locales/huella';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { TarjetaSello, pasosSelloParaLinea, useSellos } from '@/locales/sorteo/sello';
import { Icono, Marco, Migas, Pagina } from '@/locales';
import { CambioDeFecha } from '@/locales/cambio-fecha';
import { RegalosDeLaRifa } from '@/locales/cuenta2026/regalo-entradas';
import { Cargando, Dialogo, Esqueleto, EstadoErrorCarga, EstadoSinConexion, FilaMenu, MenuEmergente, Tarjeta } from '@/locales/kit';
import {
  BoletoTalon,
  ComoSeElige,
  Ficha,
  Filas,
  Historia,
  copiarTexto,
  descargarBoleto,
  textoCuenta,
  useAviso,
  useCompartirEnlace,
  useCuenta,
  useRequiereSesion,
  type PasoHistoria,
} from '@/locales/f2';
import { QrEnlace } from '@/locales/compra2026/qr';
import { BoletoCelular, BoletoCelularCargando } from '@/locales/f2/boleto-celular';
import { useCelular } from '@/locales/f2/celular';
import { InvitaCelular, useInvitar } from '@/locales/f2/sin-sesion';

interface Datos {
  actual: BoletoConRifa;
  mios: BoletoConRifa[];
  linea: EventoLinea[];
  reclamo: Reclamo | null;
  /** Salió un número que nadie compró y se sortea de nuevo (mientras el nuevo sorteo no se juegue). */
  sinVender: { numero: string; nuevaFecha?: string } | null;
}

export default function PaginaBoleto() {
  const celular = useCelular();
  const conSesion = useRequiereSesion(celular);
  const invitar = useInvitar();
  const sinRed = useSinRed();
  const { boleto: id } = useParams<{ boleto: string }>();
  const consulta = useConsulta<Datos>(
    async (repo) => {
      const actual = await repo.boleto(id);
      // La historia ya viene en el boleto cuando la API la trae con fechas: no se pide otra vez la ficha.
      const [linea, todos, reclamo, jugado] = await Promise.all([
        actual.linea ?? repo.lineaTiempo(actual.rifa.id),
        repo.boletos(),
        actual.boleto.estado === 'ganador' ? repo.reclamo(actual.boleto.id).catch(() => null) : Promise.resolve(null),
        actual.rifa.resultado ?? (actual.rifa.estado === 'sorteo_pendiente' ? repo.resultado(actual.rifa.id).catch(() => null) : null),
      ]);
      const nueva = jugado?.sinVender?.nuevaFecha;
      const sinVender = jugado?.sinVender && !(nueva && Date.parse(nueva) <= Date.now()) ? { numero: jugado.numeroGanador, ...(nueva ? { nuevaFecha: nueva } : {}) } : null;
      return { actual, mios: todos.filter((b) => b.rifa.id === actual.rifa.id), linea, reclamo, sinVender };
    },
    [id],
    // Se pide una sola vez, cuando ya hay sesión (antes salía una consulta sin sesión y otra con sesión).
    { activa: conSesion },
  );

  if (invitar) return <InvitaCelular texto="Ingresa para ver tu boleto." />;
  if (celular) return consulta.estado === 'listo' ? <BoletoCelular key={id} datos={consulta.datos} /> : <BoletoCelularCargando {...(consulta.estado === 'error' ? { alReintentar: consulta.recargar } : {})} />;

  return (
    <Marco activa="boletos" pie celular={{ titulo: 'Tu boleto', atras: '/boletos' }}>
      {consulta.estado === 'error' ? (
        <Pagina className="cw-llena">
          {sinRed ? <EstadoSinConexion alReintentar={consulta.recargar} /> : <EstadoErrorCarga titulo="No pudimos abrir tu boleto" alReintentar={consulta.recargar} />}
        </Pagina>
      ) : (
        <Pagina className="cw-detalle">
          <Migas
            pasos={[
              { texto: 'Boletos', href: '/boletos' },
              { texto: consulta.estado === 'listo' ? consulta.datos.actual.rifa.nombre : 'Tu boleto' },
            ]}
          />
          {consulta.estado === 'listo' ? <Detalle datos={consulta.datos} /> : <EsqueletoDetalle />}
        </Pagina>
      )}
    </Marco>
  );
}

function Detalle({ datos }: { datos: Datos }) {
  const { actual, mios, linea, reclamo, sinVender } = datos;
  const { boleto, rifa, rifador } = actual;
  const { comprador } = useSesion();
  const cuenta = useCuenta(rifa.fechaSorteo);
  const { mostrar, aviso } = useAviso();
  const { modo } = useRepositorio();
  const { descargar } = useDescargar();
  const [qr, setQr] = useState(false);
  // TC1 · Con sello, su huella reemplaza a la «Huella del boleto» de A-09 (una sola huella).
  const sellos = useSellos([boleto.id]);
  const sello = sellos?.[boleto.id] ?? null;

  const codigo = boleto.codigoCorto ?? boleto.codigo;
  const verificar = `/verificar?codigo=${encodeURIComponent(codigo)}`;
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir tu boleto',
    nombre: rifa.nombre,
    apoyo: 'Sin tu nombre completo ni tu documento',
    numero: boleto.numero,
    ruta: verificar,
    texto: `Mi boleto ${boleto.numero} de la rifa ${rifa.nombre}. Verifícalo con el código ${codigo}.`,
  });
  const copiar = async () => {
    if (await copiarTexto(codigo)) mostrar('Copiamos el código', 'copiar');
    else mostrar('No pudimos copiarlo. Selecciónalo en el boleto.', 'alerta');
  };
  const enApi = modo === 'api';
  const guardar = async () => {
    if (enApi) {
      const error = await descargar(`/boletos/${encodeURIComponent(boleto.id)}/comprobante.pdf`);
      return mostrar(error ?? 'Guardamos el PDF de tu boleto', error ? 'alerta' : 'descargar');
    }
    await descargarBoleto(boleto, rifa, rifador);
    mostrar('Guardamos la imagen', 'descargar');
  };

  const ganador = boleto.estado === 'ganador';
  const noGano = boleto.estado === 'no_ganador' && !sinVender;
  const jugada = Boolean(rifa.resultado) || ganador || noGano;
  const enEspera = !jugada && (cuenta ? cuenta.tipo === 'confirmando' : false);
  const combo = reclamo?.combo;
  const entregado = combo ? combo.entregados === combo.total : avancePremio(reclamo) === 'entregado';
  // Un combo ya reclamado se sigue premio por premio.
  const enCamino = combo && !entregado && reclamo.pasos.identidad === 'hecho' ? combo : undefined;
  const resultado = `/boletos/${boleto.id}/resultado`;
  const [titulo, apoyo] = ganador
    ? [`Ganaste con el ${boleto.numero}`, entregado || !reclamo ? (combo ? `Guardamos tu boleto y las ${combo.total} actas.` : 'Guardamos tu boleto y el acta de la entrega.') : enCamino ? `Vas en ${enCamino.entregados} de ${enCamino.total} premios. Cada uno tiene su fecha y su acta.` : reclamo.pasos.identidad === 'pendiente' && reclamo.variante !== 'vencido' ? `Reclama antes del ${fecha(reclamo.plazo)}. No tiene costo.` : textoEntrega(reclamo, rifador.nombre)]
    : sinVender
      ? ['No hubo ganador en este intento', `El ${sinVender.numero} no se vendió. Tu boleto sigue participando. ${sinVender.nuevaFecha ? `Se sortea de nuevo el ${fecha(sinVender.nuevaFecha)}.` : 'Se fija una nueva fecha y te avisamos.'}`]
    : noGano
      ? [rifa.resultado ? `Ganó el ${rifa.resultado.numeroGanador}` : 'Esta vez no ganaste', 'Guardamos tu boleto y la evidencia del sorteo.']
      : enEspera
        ? ['Confirmando el resultado', 'La lotería ya jugó. Comparamos el premio mayor en dos fuentes antes de publicarlo.']
        : [cuenta ? textoCuenta(cuenta) : ' ', `El sorteo es el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Te avisamos apenas salga.`];

  return (
    <>
      <div className="cw-detalle__columnas">
        <div className="cw-detalle__contenido">
          <CambioDeFecha rifa={rifa} conBoleto />
          <div className="cw-detalle__boleto">
            <BoletoTalon boleto={boleto} rifa={rifa} rifador={rifador} sello={sello?.estado ?? null} alAbrirQr={() => setQr(true)} alCopiar={() => void copiar()} />
          </div>
          <div className="cw-detalle__acciones">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void guardar()}>
              <Icono nombre="descargar" />
              {enApi ? 'Descargar en PDF' : 'Guardar la imagen'}
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void compartir()}>
              <Icono nombre="compartir" />
              Compartir
            </button>
            <button className="cl-btn cl-btn--secundario cw-detalle__copiar" type="button" onClick={() => void copiar()}>
              <Icono nombre="copiar" />
              Copiar el código
            </button>
            <MenuEmergente
              etiqueta="Opciones del boleto"
              className="cw-detalle__menu"
              boton={(p) => <BotonIcono icono="mas-opciones" etiqueta="Más opciones" variante="relleno" {...p} />}
            >
              <FilaMenu icono="escanear" alElegir={() => setQr(true)}>
                Ver el QR en grande
              </FilaMenu>
              <FilaMenu icono="copiar" apoyo={codigo} alElegir={() => void copiar()}>
                Copiar el código
              </FilaMenu>
              <FilaMenu icono="verificado" href={verificar} apoyo="Como lo ve cualquier persona">
                Verificar el boleto
              </FilaMenu>
              <FilaMenu icono="mensajes" href={`/mensajes/canal-${rifa.id}`}>
                Canal de la rifa
              </FilaMenu>
            </MenuEmergente>
          </div>
          <div className="cw-detalle__sello">
            {sello ? (
              <TarjetaSello sello={sello} boletoId={boleto.id} alAviso={(t) => mostrar(t, 'info')} />
            ) : (
              boleto.hashBoleto && (
                <Tarjeta>
                  <HuellaBoleto hash={boleto.hashBoleto} />
                </Tarjeta>
              )
            )}
          </div>
          {!jugada && <ComoSeElige rifa={rifa} numero={boleto.numero} />}
          <section className="cw-detalle__historia" aria-labelledby="historia">
            <h2 id="historia">Historia de tu boleto</h2>
            <Tarjeta>
              <Historia pasos={pasosHistoria(actual, linea, reclamo, sello)} />
            </Tarjeta>
          </section>
        </div>

        <div className="cw-detalle__lateral">
          <div className="cw-detalle__cabeza">
            <h1 aria-live="off">{titulo}</h1>
            <p>{apoyo}</p>
            <div className="cw-detalle__botones">
              {ganador ? (
                <>
                  <Link className="cl-btn cl-btn--compra" href={`/boletos/${boleto.id}/premio`}>
                    {combo ? (entregado || enCamino ? 'Ver tus premios' : 'Reclamar mis premios') : entregado ? 'Ver tu premio' : 'Reclamar mi premio'}
                    <Icono nombre="adelante" />
                  </Link>
                  <Link className="cl-btn cl-btn--secundario" href={resultado}>
                    Ver el resultado
                  </Link>
                </>
              ) : sinVender ? (
                <>
                  <Link className="cl-btn" href={resultado}>
                    Ver el resultado
                  </Link>
                  <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setQr(true)}>
                    <Icono nombre="escanear" />
                    Ver el QR en grande
                  </button>
                </>
              ) : noGano ? (
                <>
                  <Link className="cl-btn" href={resultado}>
                    Ver el resultado
                  </Link>
                  <Link className="cl-btn cl-btn--secundario" href="/rifas">
                    Ver más rifas
                  </Link>
                </>
              ) : (
                <>
                  <Link className="cl-btn" href={enEspera ? resultado : `/rifas/${rifa.id}/sorteo`}>
                    {enEspera ? 'Ver cómo va' : 'Ver el sorteo en vivo'}
                  </Link>
                  <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setQr(true)}>
                    <Icono nombre="escanear" />
                    Ver el QR en grande
                  </button>
                </>
              )}
            </div>
          </div>
          {mios.length > 1 && (
            <Tarjeta className="cw-detalle__numeros">
              <h2>Tus números en esta rifa</h2>
              <div className="cw-boletos__fichas">
                {mios.map((m) => (
                  <Ficha key={m.boleto.id} numero={m.boleto.numero} href={`/boletos/${m.boleto.id}`} tono={m.boleto.id === boleto.id ? 'elegido' : 'libre'} actual={m.boleto.id === boleto.id} />
                ))}
              </div>
            </Tarjeta>
          )}
          <Tarjeta>
            <Filas
              datos={[
                ['Titular', comprador ? `${comprador.nombre} ${comprador.apellido}` : boleto.titular],
                comprador && ['Documento', `C.C. *${comprador.documentoTerminaEn}`],
                ['Comprado el', fecha(boleto.compradoEn)],
                ['Pagaste', pesos(boleto.valor, boleto.moneda)],
              ]}
            />
          </Tarjeta>
          {!jugada && <RegalosDeLaRifa rifaId={rifa.id} titulo="Regalos que vienen" />}
          <Tarjeta className="cw-detalle__rifa">
            <h2>La rifa</h2>
            <Filas
              datos={[
                [
                  'Rifador',
                  <span key="r" className="cw-con-insignia">
                    {rifador.nombre} {rifador.verificado && <InsigniaVerificado tamano={16} />}
                  </span>,
                ],
                ['Premio', pesos(rifa.valorPremio, rifa.moneda)],
                ['Boletos', miles(rifa.cantidadBoletos)],
                ['Precio del boleto', pesos(rifa.precioBoleto, rifa.moneda)],
                ['Autorización', (nivelDe(rifa) === 'cinco' && rifa.garantias.autorizacion) || 'Todavía no tiene'],
              ]}
            />
            <Link className="cw-detalle__garantias" href={`/rifas/${rifa.id}/garantias`} aria-label="Ver las garantías y sus comprobantes">
              <SelloGarantias nivel={nivelDe(rifa)} />
              <Icono nombre="adelante" tam={20} />
            </Link>
          </Tarjeta>
          <div className="cw-enlaces">
            <Link className="cw-enlace" href={`/rifas/${rifa.id}`}>
              Ver la rifa
            </Link>
            <Link className="cw-enlace" href={`/mensajes/canal-${rifa.id}`}>
              Canal de la rifa
            </Link>
            <Link className="cw-enlace" href={`/perfil/cuenta/reclamo?tipo=boleto&boleto=${encodeURIComponent(boleto.id)}`}>
              Tengo un problema
            </Link>
            <EnlaceSorteo rifaId={rifa.id} />
          </div>
        </div>
      </div>

      <Dialogo abierto={qr} alCerrar={() => setQr(false)} titulo={`Boleto ${boleto.numero}`} className="cw-dialogo--460">
        <div className="cw-qr-grande">
          <div>
            <QrEnlace enlace={`https://goclover.app/v/${codigo}`} etiqueta={`Código QR del boleto ${boleto.numero}`} />
          </div>
          <b>{codigo}</b>
          <p>Cualquiera puede escanearlo para comprobar tu boleto.</p>
        </div>
      </Dialogo>
      {dialogo}
      {aviso}
    </>
  );
}

/** Compra · Huella guardada · Sello público · Cierre de ventas · Sorteo · Resultado · Entrega del premio. */
function pasosHistoria({ boleto, rifa, rifador }: BoletoConRifa, linea: EventoLinea[], reclamo: Reclamo | null, sello: SelloBoleto | null): PasoHistoria[] {
  const hecho = (t: string) => linea.find((e) => e.titulo === t)?.hecho ?? false;
  const r = rifa.resultado;
  const vendidos = `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`;
  const jugo = hecho('Sorteo');
  const entregado = yaSeEntrego(linea) || (boleto.estado === 'ganador' && premioRecibido(reclamo));

  const pasos: { titulo: string; hecho: boolean; texto: string }[] = [
    { titulo: 'Compra', hecho: true, texto: fechaHora(boleto.compradoEn) },
    // TC1a: la huella y el sello público, después de la compra.
    ...(sello ? pasosSelloParaLinea(sello).map((p) => ({ titulo: p.titulo, hecho: p.estado === 'hecho', texto: p.en ? fechaHora(p.en) : (p.detalle ?? '') })) : []),
    {
      titulo: 'Cierre de ventas',
      hecho: hecho('Cierre de ventas'),
      texto: hecho('Cierre de ventas')
        ? rifa.vendidos >= rifa.cantidadBoletos
          ? `Se vendieron los ${miles(rifa.cantidadBoletos)} boletos`
          : `Ventas cerradas · ${vendidos}`
        : `${fechaHora(rifa.cierreVentas)} · ${vendidos}`,
    },
    { titulo: 'Sorteo', hecho: jugo, texto: `${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}` },
    {
      titulo: 'Resultado',
      hecho: hecho('Resultado'),
      texto:
        hecho('Resultado') && r
          ? `${rifa.loteria ? `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ''}. ` : ''}Ganó el ${r.numeroGanador}`
          : jugo
            ? 'Suele tardar menos de 1 hora'
            : 'Lo publicamos cuando dos fuentes coincidan',
    },
    {
      titulo: 'Entrega del premio',
      hecho: entregado,
      texto: entregado
        ? boleto.estado === 'ganador' && reclamo?.combo
          ? `Recibiste los ${reclamo.combo.total} premios`
          : boleto.estado === 'ganador' && reclamo?.entrega
          ? `Entregado el ${fecha(reclamo.entrega.fecha)}`
          : 'Entregado a la persona ganadora'
        : boleto.estado === 'ganador' && reclamo
          ? textoEntrega(reclamo, rifador.nombre)
          : boleto.estado === 'no_ganador'
            ? 'En coordinación'
            : `La coordina ${rifador.nombre}`,
    },
  ];
  const actual = pasos.findIndex((p) => !p.hecho);
  return pasos.map((p, i) => ({ titulo: p.titulo, texto: p.texto, estado: p.hecho ? 'hecho' : i === actual ? 'actual' : 'pendiente' }));
}

function EsqueletoDetalle() {
  return (
    <Cargando etiqueta="Cargando tu boleto">
      <div className="cw-detalle__columnas" aria-hidden="true">
        <div className="cw-detalle__contenido cw-detalle__esqueleto">
          <Esqueleto alto={320} />
          <Esqueleto ancho={420} alto={48} />
          <Esqueleto alto={190} />
          <Esqueleto alto={320} />
        </div>
        <div className="cw-detalle__lateral cw-detalle__esqueleto">
          <Esqueleto ancho={220} alto={40} />
          <Esqueleto alto={48} />
          <Esqueleto alto={48} />
          <Esqueleto alto={260} />
        </div>
      </div>
    </Cargando>
  );
}
