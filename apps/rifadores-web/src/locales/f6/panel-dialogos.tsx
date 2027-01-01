'use client';

/** R14 · Lo que se abre encima del panel: las garantías y sus comprobantes, y el reporte de ventas. */
import { calcularAdelanto, formatearCantidad, formatearFecha, formatearPesos, textoLugar, type ReglasRifa, type Rifa, type Rifador, type Venta } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, BotonIcono, Icono } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, useCelular } from '@/locales/kit';
import { soloNumero } from '../f5/comprobante';
import { FilaApp, FilasDatoApp, GrupoApp, HojaApp, NotaApp } from './celular/piezas';
import { FilaPanel, ListaPanel, numerosCortos, sinPartir } from './panel-piezas';
import { bajarPdf } from './pdf';

export interface GarantiaRifa {
  icono: NombreIcono;
  titulo: string;
  detalle: string;
}

/** Cada garantía sale solo si hay dato. La autorización y los derechos, solo con número de autorización. */
export function garantiasDelPanel(rifa: Rifa, rifador: Rifador, reglas: ReglasRifa): GarantiaRifa[] {
  const autorizada = [...rifa.linea].reverse().find((h) => h.estado === 'Autorizada');
  // Clover aprueba la rifa solo después de revisar cada prueba: con la aprobación o la autorización, el premio ya está
  // verificado aunque el servidor no diga el estado de cada archivo (en un combo no viene la lista).
  const premioVerificado =
    !!rifa.autorizacion ||
    rifa.linea.some((h) => h.estado === 'Aprobada' || h.estado === 'Autorizada') ||
    (rifa.evidencias.length > 0 && rifa.evidencias.filter((e) => e.id !== 'propiedad').every((e) => e.estado === 'Aprobada'));
  const derechos = calcularAdelanto({ boletos: rifa.boletos, precio: rifa.precio, valorPremio: rifa.premio.valor, polizaPropia: rifa.poliza?.modo === 'propia', porcentajes: reglas.porcentajes }).derechos;
  const filas: GarantiaRifa[] = [];
  if (rifador.verificado) filas.push({ icono: 'perfil', titulo: 'Rifador verificado', detalle: `${rifador.nombre}${rifador.nit ? ` · NIT ${rifador.nit}` : ''}` });
  if (premioVerificado && rifa.combo) filas.push({ icono: 'premio', titulo: `Los ${rifa.combo.premios.length} premios verificados`, detalle: 'Uno por uno' });
  else if (premioVerificado) filas.push({ icono: 'premio', titulo: 'Premio verificado', detalle: 'Clover revisó la factura y el serial' });
  if (rifa.autorizacion) filas.push({ icono: 'autorizacion', titulo: `Autorización ${rifa.autorizacion}`, detalle: autorizada ? `Autorizada el ${formatearFecha(autorizada.fecha)}` : 'Autorizada' });
  // Sin la firma del respaldo no se puede publicar: una rifa verificada que salió a la venta lo tiene activo.
  if (rifa.nivelGarantias === 'verificada' && rifa.linea.some((h) => h.estado === 'En venta')) filas.push({ icono: 'poliza', titulo: 'Entrega respaldada por Clover', detalle: 'Responde Clover S.A.S.' });
  if (rifa.poliza?.vigente) filas.push({ icono: 'poliza', titulo: 'Póliza vigente', detalle: [rifa.poliza.numero ? soloNumero(rifa.poliza.numero) : null, rifa.poliza.modo === 'aliada' ? 'Aseguradora aliada' : 'Póliza propia'].filter(Boolean).join(' · ') });
  if (rifa.autorizacion && rifa.comprobanteDerechos) filas.push({ icono: 'derechos-pagados', titulo: 'Derechos pagados', detalle: `${derechos ? `${formatearPesos(derechos)} · ` : ''}Comprobante ${soloNumero(rifa.comprobanteDerechos)}` });
  return filas;
}

export function DialogoComprobantes({ rifa, garantias, alCerrar, alAvisar }: { rifa: Rifa; garantias: readonly GarantiaRifa[]; alCerrar: () => void; alAvisar: (texto: string) => void }) {
  const repo = useRepositorio();
  const bajar = async (g: GarantiaRifa) => {
    const nombre = g.titulo.split(' ').slice(0, 2).join('-').toLowerCase().normalize('NFD').replace(/[^\w-]/g, '');
    const enNavegador = () => bajarPdf(`${nombre}-${rifa.id}.pdf`, {
      titulo: g.titulo,
      renglones: [['Rifa', `${rifa.titulo} (${rifa.id})`], ['Detalle', g.detalle], '', 'Resumen de la garantía con los datos que Clover tiene de esta rifa. No reemplaza el documento original.'],
    });
    // Solo los derechos tienen comprobante del servidor; las demás garantías bajan este resumen.
    const r = g.icono === 'derechos-pagados' ? await descargar(repo, { clave: 'comprobante_publicacion', rifaId: rifa.id }, enNavegador) : { ok: enNavegador(), mensaje: 'No pudimos descargar el comprobante' };
    alAvisar(r.ok ? 'Comprobante descargado' : r.mensaje);
  };
  const celular = useCelular();
  if (celular)
    return (
      <HojaApp titulo="Comprobantes" alCerrar={alCerrar}>
        <GrupoApp suelta>
          {garantias.map((g) => (
            <FilaApp key={g.titulo} icono={g.icono} titulo={g.titulo} detalle={g.detalle} derecha={<BotonIcono variante="relleno" icono="descargar" etiqueta={`Descargar: ${g.titulo}`} onClick={() => void bajar(g)} />} />
          ))}
        </GrupoApp>
        {rifa.autorizacion ? null : <NotaApp>Esta rifa no tiene todavía autorización de operador.</NotaApp>}
      </HojaApp>
    );
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Comprobantes" ancho={600} {...(rifa.autorizacion ? { pie: <Boton onClick={alCerrar}>Listo</Boton> } : {})}>
      <ListaPanel className="rw-p-lista--suelta">
        {garantias.map((g) => (
          <FilaPanel key={g.titulo} icono={g.icono} titulo={g.titulo} apoyo={sinPartir(g.detalle)} lado={<BotonIcono variante="relleno" icono="descargar" etiqueta={`Descargar: ${g.titulo}`} onClick={() => void bajar(g)} />} />
        ))}
      </ListaPanel>
      {rifa.autorizacion ? null : <p className="rw-p-dialogo-nota">
          <Icono nombre="info" tamano={20} />
          Esta rifa no tiene todavía autorización de operador ni derechos pagados.
        </p>}
    </Dialogo>
  );
}

export interface DatosReporte {
  vendidos: number;
  recaudo: number;
  /** «30/11/2026 · 09:41». */
  corte: string;
  cifras: number;
  /** Las compras más recientes que entregó el servidor. */
  ventas: readonly Venta[];
}

export function DialogoReporte({ rifa, reporte, alCerrar, alAvisar }: { rifa: Rifa; reporte: DatosReporte; alCerrar: () => void; alAvisar: (texto: string) => void }) {
  const vendidos = `${formatearCantidad(reporte.vendidos)} de ${formatearCantidad(rifa.boletos)}`;
  const repo = useRepositorio();
  const celular = useCelular();
  const bajar = async () => {
    const r = await descargar(repo, { clave: 'reporte_ventas', rifaId: rifa.id }, () => bajarPdf(`ventas-${rifa.id}.pdf`, {
      titulo: 'Reporte de ventas',
      renglones: [
        ['Rifa', `${rifa.titulo} (${rifa.id})`],
        ['Boletos vendidos', vendidos],
        ['Recaudo', formatearPesos(reporte.recaudo)],
        ['Corte', reporte.corte],
        '',
        ...(reporte.ventas.length > 0 ? ['Compras más recientes'] : []),
        ...reporte.ventas.map((v): readonly [string, string] => [v.comprador.alias, `${v.boletos.length} · ${numerosCortos(v.boletos, reporte.cifras, 6)}`]),
      ],
    }));
    alCerrar();
    alAvisar(r.ok ? 'Reporte descargado' : r.mensaje);
  };
  const filas = [
    ['Rifa', rifa.id],
    ['Boletos vendidos', vendidos],
    ['Recaudo', formatearPesos(reporte.recaudo)],
    ['Corte', reporte.corte],
  ];
  const boton = (
    <Boton icono="descargar" onClick={() => void bajar()}>
      Descargar PDF
    </Boton>
  );
  if (celular)
    return (
      <HojaApp titulo="Reporte de ventas" alCerrar={alCerrar} acciones={boton}>
        <FilasDatoApp
          filas={[
            { concepto: 'Rifa', valor: rifa.id },
            { concepto: 'Boletos vendidos', valor: vendidos },
            { concepto: 'Recaudo', valor: formatearPesos(reporte.recaudo) },
            { concepto: 'Se vende en', valor: textoLugar(rifa.lugar) },
            { concepto: 'Corte', valor: reporte.corte },
          ]}
        />
        <p className="rwa-pie is-2">Lleva alias y cantidad de boletos. No trae nombres ni documentos.</p>
      </HojaApp>
    );
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Reporte de ventas"
      ancho={520}
      pie={boton}
    >
      <dl className="rw-p-datos">
        {filas.map(([c, v]) => (
          <div key={c}>
            <dt>{c}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="rw-p-dialogo-apoyo">Lleva alias y cantidad de boletos. No trae nombres ni documentos.</p>
    </Dialogo>
  );
}
