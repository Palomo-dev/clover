'use client';

import type { ReactNode } from 'react';
import { useIdioma } from '@clover/ui-web';
import { Marco, Pagina } from '@/locales';
import { Avisos, SubnavAjustes } from '../f3/comunes';
import type { EntradaAjustes } from './entradas';

/** Página de Perfil con su submenú: columna en escritorio y fila de chips en tableta y celular. */
export function MarcoAjustes({ activa, titulo, atras = '/perfil', acciones, className, children }: { activa: EntradaAjustes; titulo: string; atras?: string; acciones?: ReactNode; className?: string; children: ReactNode }) {
  const { t } = useIdioma();
  return (
    <Marco activa="perfil" pie celular={{ titulo: t(titulo), atras, ...(acciones ? { acciones } : {}) }}>
      <Pagina {...(className ? { className } : {})}>
        <div className="cw-ajustes">
          <SubnavAjustes activa={activa} />
          <div className="cw-ajustes__contenido">{children}</div>
        </div>
      </Pagina>
      <Avisos />
    </Marco>
  );
}
