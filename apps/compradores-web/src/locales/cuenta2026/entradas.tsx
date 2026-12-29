/** El submenú de Perfil: un solo lugar para las dos columnas que lo pintan (`SubnavAjustes` y `MarcoCuenta`). */
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono } from '@clover/ui-web';
import { useExcluida } from '@/datos/control';
import { IconoLugar } from '../compra2026/iconos';

export type EntradaAjustes = 'perfil' | 'control' | 'privacidad' | 'regalos' | 'intereses' | 'idioma' | 'cuenta' | 'reclamos';

export const ENTRADAS_AJUSTES: { id: EntradaAjustes; texto: string; href: string; icono: NombreIcono | 'mundo' }[] = [
  { id: 'perfil', texto: 'Mi perfil', href: '/perfil', icono: 'perfil' },
  { id: 'control', texto: 'Tu control', href: '/perfil/control', icono: 'reloj' },
  { id: 'privacidad', texto: 'Privacidad', href: '/perfil/privacidad', icono: 'ojo' },
  { id: 'regalos', texto: 'Tus regalos', href: '/perfil/regalos', icono: 'regalo' },
  { id: 'intereses', texto: 'Lo que te gusta', href: '/perfil/intereses', icono: 'guardar' },
  { id: 'idioma', texto: 'Idioma y país', href: '/perfil/idioma', icono: 'mundo' },
  { id: 'cuenta', texto: 'Cuenta y soporte', href: '/perfil/cuenta', icono: 'ajustes' },
  { id: 'reclamos', texto: 'Mis reclamos', href: '/perfil/cuenta/reclamos', icono: 'reportar' },
];

/** Con la autoexclusión activa no se ofrecen los gustos: sirven para mostrarle rifas. */
export const useEntradasAjustes = () => {
  const excluida = useExcluida();
  return excluida ? ENTRADAS_AJUSTES.filter((e) => e.id !== 'intereses') : ENTRADAS_AJUSTES;
};

export function IconoEntrada({ nombre }: { nombre: NombreIcono | 'mundo' }) {
  return nombre === 'mundo' ? <IconoLugar nombre="mundo" tam={20} /> : <Icono nombre={nombre} tamano={20} />;
}
