/**
 * Dónde vive el token de sesión: en el teléfono, en el almacén cifrado del sistema (Keychain en iOS y Keystore en
 * Android); en web, en `localStorage`. Nunca se escribe en un registro ni en un almacén sin cifrar del teléfono: si el
 * almacén seguro falla, la sesión dura mientras la app esté abierta.
 */
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export const CLAVE_TOKEN = "clover.compradores.token";

/** Solo con el teléfono desbloqueado, y no pasa a otro equipo con una copia de seguridad. */
const SEGURO: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export interface AlmacenToken {
  token: () => string | null;
  guardarToken: (token: string | null) => void;
}

function enWeb(almacen: Storage | undefined): AlmacenToken {
  let memoria: string | null = null;
  return {
    token: () => almacen?.getItem(CLAVE_TOKEN) ?? memoria,
    guardarToken: (t) => {
      memoria = t;
      if (t) almacen?.setItem(CLAVE_TOKEN, t);
      else almacen?.removeItem(CLAVE_TOKEN);
    },
  };
}

function enTelefono(): AlmacenToken {
  /* `undefined`: todavía no se lee. Después se responde de memoria: el almacén se lee una vez por arranque. */
  let token: string | null | undefined;
  /* Los cambios van en fila: cerrar sesión justo después de ingresar no puede dejar el token guardado. */
  let pendiente: Promise<void> = Promise.resolve();
  return {
    token: () => {
      if (token === undefined) {
        try {
          token = SecureStore.getItem(CLAVE_TOKEN, SEGURO);
        } catch {
          token = null;
        }
      }
      return token;
    },
    guardarToken: (t) => {
      token = t;
      pendiente = pendiente
        .then(() => (t ? SecureStore.setItemAsync(CLAVE_TOKEN, t, SEGURO) : SecureStore.deleteItemAsync(CLAVE_TOKEN, SEGURO)))
        .catch(() => undefined);
    },
  };
}

export function almacenToken(): AlmacenToken {
  return Platform.OS === "web" ? enWeb((globalThis as { localStorage?: Storage }).localStorage) : enTelefono();
}
