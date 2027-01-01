'use client';

/** Las compras en una tabla que abre Excel: la de escritorio y la de celular usan la misma. */
import { useState } from 'react';
import { fecha, type ActividadGasto } from '@clover/datos-compradores';
import { useIdioma } from '@clover/ui-web';
import { guardarArchivo } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { avisar } from '../f3/comunes';

/** Una celda que Excel no toma como fórmula. */
const celda = (v: string | number) => `"${String(v).replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`;
export function tablaDeCompras(meses: ActividadGasto[]): string {
  const filas = meses.flatMap((m) => m.compras.map((c) => [fecha(c.compradaEn), c.rifa, c.numeros.join(' '), m.moneda, c.valor, c.devuelto]));
  // Punto y coma y BOM: así la abre Excel en español con sus tildes y sus columnas.
  return `\ufeff${[['Fecha', 'Rifa', 'Números', 'Moneda', 'Valor', 'Devuelto'], ...filas].map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`;
}

/** Junta los meses con compras y baja el archivo. */
export function useBajarCompras() {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [bajando, setBajando] = useState(false);
  const bajar = async (d: ActividadGasto) => {
    setBajando(true);
    try {
      const meses = await Promise.all(d.meses.filter((m) => m.gastado > 0 || m.mes === d.mes).map((m) => repo.actividadGasto(m.mes)));
      guardarArchivo({ contenido: new Blob([tablaDeCompras(meses)], { type: 'text/csv;charset=utf-8' }), nombre: `compras-clover-${d.mes}.csv`, tipo: 'text/csv' });
    } catch {
      avisar(t('No pudimos preparar el archivo. Intenta de nuevo.'), 'error');
    } finally {
      setBajando(false);
    }
  };
  return { bajar, bajando };
}
