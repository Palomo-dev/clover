/**
 * Lo que sí pide cuenta (escribir, preguntar, bloquear): una hoja dice para qué es y, al ingresar, se retoma lo que la
 * persona iba a hacer. Si cierra el ingreso sin entrar, se olvida.
 */
import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { Boton, Hoja, Texto } from "@/locales";
import { useApp } from "./app";

/** Lo que tarda en cerrarse la pantalla de ingreso: retomar antes la taparía. */
const CIERRE_MS = 400;

export function CuentaParaSeguir() {
  const { sesion, pedidoDeCuenta, cerrarPedidoDeCuenta, setDespuesDeIngresar } = useApp();
  const enIngreso = usePathname() === "/ingreso";
  const pendiente = useRef<{ hacer: () => void; entro: boolean } | null>(null);

  useEffect(() => {
    const p = pendiente.current;
    if (!p) return;
    if (enIngreso) {
      p.entro = true;
      return;
    }
    if (!p.entro) return;
    pendiente.current = null;
    if (sesion) setTimeout(p.hacer, CIERRE_MS);
  }, [enIngreso, sesion]);

  const ingresar = () => {
    if (pedidoDeCuenta) pendiente.current = { hacer: pedidoDeCuenta.hacer, entro: false };
    cerrarPedidoDeCuenta();
    setDespuesDeIngresar(null);
    router.push("/ingreso");
  };

  return (
    <Hoja
      visible={pedidoDeCuenta !== null}
      onCerrar={cerrarPedidoDeCuenta}
      titulo="Necesitas una cuenta"
      acciones={
        <>
          <Boton bloque onPress={ingresar}>
            Crear cuenta o ingresar
          </Boton>
          <Boton bloque variante="secundario" onPress={cerrarPedidoDeCuenta}>
            Ahora no
          </Boton>
        </>
      }
    >
      <Texto>{`${pedidoDeCuenta?.para ?? ""} Al ingresar sigues donde ibas, y lo que guardaste sin cuenta pasa a la tuya.`}</Texto>
    </Hoja>
  );
}
