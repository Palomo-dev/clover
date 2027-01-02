'use client';

/**
 * C12 · Reclamar el premio (tableros Premio, PremioDos, PremioListo, PremioVencido, SinPremio y los de tableta).
 * `?reclamo=` fuerza una variante para revisarla.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { fecha, identidadEnPersona } from '@clover/datos-compradores';
import { Icono, Migas, Pagina } from '@/locales';
import { Columnas, EstadoCentrado } from '@/locales/kit';
import {
  EnlacesPremio,
  Franja,
  PantallaPremio,
  PasosPremio,
  TarjetaPremio,
  diasHasta,
  enlaceReclamoPremio,
  mayuscula,
  premioCorto,
  pronombrePremio,
  reclamoDemo,
  segunPremio,
  useAhora,
  variantePremio,
  type DatosPremio,
} from '@/locales/f2';
import { EntregaCombo } from '@/locales/compra2026/entrega-combo';
import { useCelular } from '@/locales/f2/celular';
import { PremioCelular } from '@/locales/f2/premio-celular';

export default function PaginaPremio() {
  return (
    <PantallaPremio titulo="Tu premio" hoja="Reclamar" enCelular={(d) => ({ titulo: d?.reclamo.combo ? 'Tus premios' : 'Tu premio' })}>
      {(datos) => <Premio datos={datos} />}
    </PantallaPremio>
  );
}

function Premio({ datos }: { datos: DatosPremio }) {
  const params = useSearchParams();
  const ahora = useAhora();
  const celular = useCelular();
  const reclamo = reclamoDemo(datos.reclamo, params.get('reclamo'));
  const { boleto, rifa, rifador } = datos.actual;
  if (!ahora) return null;
  if (celular) return <PremioCelular datos={datos} reclamo={reclamo} ahora={ahora} />;

  const base = `/boletos/${boleto.id}/premio`;
  const variante = variantePremio(reclamo, ahora);
  const dias = diasHasta(reclamo.plazo, ahora);
  const plazo = fecha(reclamo.plazo);
  const premio = premioCorto(rifa);
  const suyo = segunPremio(rifa, 'tuyo');
  const lo = pronombrePremio(rifa);

  // Con la identidad lista, un combo se recibe premio por premio.
  if (reclamo.combo && reclamo.pasos.identidad === 'hecho') return <EntregaCombo key={boleto.id} datos={{ ...datos, reclamo }} />;

  if (variante === 'vencido')
    return (
      <Pagina className="cw-llena">
        <EstadoCentrado
          tono="aviso"
          icono="reloj"
          titulo="Se venció el plazo"
          texto={`El plazo para reclamar ${premio} terminó el ${plazo}. Si tuviste un problema para hacerlo, cuéntanos y lo revisamos.`}
          acciones={
            <>
              <Link className="cl-btn" href={enlaceReclamoPremio(boleto.id)}>
                Abrir un reclamo
              </Link>
              <Link className="cl-btn cl-btn--secundario" href="/boletos">
                Volver a mis boletos
              </Link>
            </>
          }
        />
      </Pagina>
    );

  const casi = `Ya casi es ${suyo}`;
  const enPersona = identidadEnPersona(reclamo) !== undefined;
  // Dos plazos distintos: el tuyo para reclamar y, con la identidad lista, el del rifador para entregar.
  const hasta = reclamo.venceEntrega ? ` ${rifador.nombre} tiene hasta el ${fecha(reclamo.venceEntrega)} para entregárte${lo}.` : '';
  const { titulo, texto, accion } = {
    inicial: { titulo: reclamo.combo ? `Son tuyos los ${reclamo.combo.total}. Ahora reclámalos` : `Es ${suyo}. Ahora reclám${lo === 'la' ? 'ala' : 'alo'}`, texto: `Son tres pasos. Hazlo antes del ${plazo}.`, accion: { texto: 'Verificar mi identidad', href: `${base}/identidad` } },
    revision: { titulo: casi, texto: 'Estamos revisando tus fotos. Después acuerdas la entrega.', accion: { texto: 'Ver el estado', href: `${base}/identidad` } },
    rechazado: { titulo: 'Falta una foto clara', texto: `Repítela y seguimos. Hazlo antes del ${plazo}.`, accion: { texto: 'Corregir mi verificación', href: `${base}/identidad` } },
    propuesta: { titulo: casi, texto: `${enPersona ? '' : 'Verificamos tu identidad. '}Falta acordar cuándo ${lo} recibes.${hasta}`, accion: { texto: 'Revisar la propuesta', href: `${base}/entrega` } },
    coordinar: { titulo: casi, texto: `${enPersona ? '' : 'Verificamos tu identidad. '}Falta acordar cuándo ${lo} recibes.${hasta}`, accion: { texto: 'Coordinar la entrega', href: `${base}/entrega` } },
    declaracion: { titulo: casi, texto: `Ya acordaste la entrega. Firma la declaración el día que ${lo} recibas.`, accion: { texto: 'Ver la entrega', href: `${base}/entrega` } },
    completo: {
      titulo: `${mayuscula(premio)} ya es ${suyo}`,
      texto: `${reclamo.entrega ? `${segunPremio(rifa, 'Entregado')} el ${fecha(reclamo.entrega.fecha)}. ` : ''}Guardamos el acta y tu declaración.`,
      accion: null,
    },
  }[variante];
  const conPlazo = variante === 'inicial' || variante === 'revision' || variante === 'rechazado';

  return (
    <Pagina>
      <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: boleto.numero, href: `/boletos/${boleto.id}` }, { texto: 'Reclamar' }]} />
      <Columnas
        className="cw-premio"
        etiquetaLateral="Tu premio"
        lateral={
          <>
            <TarjetaPremio rifa={rifa} rifador={rifador} />
            <p className="cw-premio__costo">
              <Icono nombre="verificado" tam={20} />
              <span>Reclamar no tiene costo. Nadie de Clover ni del rifador te va a pedir dinero, claves ni códigos.</span>
            </p>
            <EnlacesPremio boletoId={boleto.id} conRespaldo={Boolean(rifa.garantias.respaldo) && reclamo.pasos.identidad === 'hecho' && !reclamo.entrega?.recibido} />
          </>
        }
      >
        <section className="cw-premio__bloque cl-bloque--trebol">
          <p className="cw-premio__numero">
            <span className="cl-oculto">Boleto ganador </span>
            {boleto.numero}
          </p>
          <div>
            <h1>{titulo}</h1>
            <p>{texto}</p>
          </div>
        </section>
        {conPlazo && (
          <Franja icono="reloj" tono={reclamo.plazoPorVencer || dias <= 7 ? 'ambar' : 'blanco'} className="cw-premio__plazo">
            {dias === 0 ? 'Hoy es el último día para reclamar' : `Te ${dias === 1 ? 'queda 1 día' : `quedan ${dias} días`} para reclamar`}
          </Franja>
        )}
        {variante === 'completo' && (
          <Link className="cl-btn cl-btn--bloque cw-premio__acta" href={`${base}/entrega`}>
            <Icono nombre="documento" />
            Ver el acta de entrega
          </Link>
        )}
        <PasosPremio reclamo={reclamo} rifa={rifa} rifador={rifador} variante={variante} accion={accion} />
      </Columnas>
    </Pagina>
  );
}
