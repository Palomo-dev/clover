/** Lo que comparten las pantallas de idioma y país: la lista de idiomas, la de países y guardar en la cuenta. */
import { ErrorDatos, IDIOMAS, buscarPaises, nombrePais, type CodigoIdioma, type Pais } from "@clover/datos-compradores";
import { Buscador } from "@clover/ui-movil";
import { useState } from "react";
import { View } from "react-native";
import { useCarga, useRepositorio } from "@/datos/repositorio";
import { useApp } from "@/estado/app";
import { anotarPaisAvisado, olvidarPaisAvisado, useIdioma, usePaisApp, usePaisAvisado } from "@/idiomas";
import { Boton, CajaIcono, Fila, Grupo, PieFijo, Texto } from "@/locales";
import { router } from "expo-router";
import { espacio } from "@/tema";
import { Aparte, Esperando, FilaRadio } from "./piezas";
import { mensajeError } from "./textos";

const esCodigo = (c: string): c is CodigoIdioma => c === "es" || c === "en" || c === "pt";

/** Guarda en la cuenta si hay sesión; el teléfono ya lo tiene. */
export function useGuardarRegion() {
  const repo = useRepositorio();
  const { sesion, avisar } = useApp();
  const { t } = useIdioma();
  return (cambios: { idioma?: CodigoIdioma; pais?: string }) => {
    if (!sesion) return;
    repo.guardarRegion(cambios).catch((e: unknown) => {
      // Un país sin abrir no se guarda en la cuenta: queda en este teléfono y ya se le explicó.
      if (e instanceof ErrorDatos && e.codigo === "no_disponible") return;
      avisar(t("Quedó solo en este teléfono. No pudimos guardarlo en tu cuenta."), "falla");
    });
  };
}

export function OpcionesIdioma({ valor, onElegir }: { valor: CodigoIdioma; onElegir: (c: CodigoIdioma) => void }) {
  const { t } = useIdioma();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("Idioma de la app")}>
      <Grupo>
        {IDIOMAS.map((i, n) => (
          <FilaRadio
            key={i.codigo}
            texto={i.nombre}
            idioma={i.codigo}
            detalle={i.disponible ? i.apoyo : `${i.apoyo} · Todavía no disponible`}
            deshabilitada={!i.disponible}
            elegida={valor === i.codigo}
            linea={n < IDIOMAS.length - 1}
            onPress={() => esCodigo(i.codigo) && onElegir(i.codigo)}
          />
        ))}
      </Grupo>
    </View>
  );
}

/** Colombia se elige; los demás llevan a «Todavía no estamos en…». `suelta`: sin tarjeta, dentro de una hoja. */
export function ListaPaises({ elegido, onElegir, onSinAbrir, buscando, onBuscar, suelta }: { elegido: string; onElegir: (p: string) => void; onSinAbrir: (p: string) => void; buscando: boolean; onBuscar: () => void; suelta?: boolean }) {
  const { t } = useIdioma();
  const [texto, setTexto] = useState("");
  const c = useCarga((r) => r.paises(), []);
  // Si la lista no llega, Colombia siempre se puede elegir y los demás se buscan por su nombre.
  const conocidos: Pais[] = c.estado === "listo" ? c.datos : [{ codigo: "CO", nombre: "Colombia", disponible: true }];
  if (c.estado === "cargando") return <Esperando etiqueta={t("Cargando los países")} altos={[260]} />;
  const cortos = [...conocidos.filter((p) => p.disponible), ...conocidos.filter((p) => !p.disponible && ["MX", "PE"].includes(p.codigo))];
  const suyo = conocidos.find((p) => p.codigo === elegido) ?? { codigo: elegido, nombre: nombrePais(elegido), disponible: false };
  const visibles = buscando ? buscarPaises(texto, conocidos).slice(0, 8) : cortos.some((p) => p.codigo === suyo.codigo) ? cortos : [...cortos, suyo];
  const filas = (
    <>
      {visibles.map((p, i) => {
        const linea = !buscando || i < visibles.length - 1;
        return p.disponible ? (
          <FilaRadio key={p.codigo} texto={p.nombre} detalle="Puedes participar" elegida={elegido === p.codigo} onPress={() => onElegir(p.codigo)} izquierda={<CajaIcono icono="ubicacion" />} linea={linea} />
        ) : (
          <Fila key={p.codigo} icono="ubicacion" titulo={p.nombre} detalle="Todavía no disponible" onPress={() => onSinAbrir(p.codigo)} linea={linea} />
        );
      })}
      {buscando ? null : <Fila icono="buscar" titulo="Otro país" detalle="Busca el tuyo" onPress={onBuscar} linea={false} />}
    </>
  );
  return (
    <View style={{ gap: espacio[4] }}>
      {buscando ? <Buscador valor={texto} alCambiar={setTexto} etiqueta={t("Busca tu país")} /> : null}
      {visibles.length > 0 ? (
        suelta ? (
          <View>{filas}</View>
        ) : (
          <Grupo>{filas}</Grupo>
        )
      ) : (
        <Texto tono="2" accessibilityLiveRegion="polite">
          No encontramos ese país. Revisa cómo lo escribiste.
        </Texto>
      )}
      <Aparte>{buscando ? "Abrimos un país cuando tenemos sus permisos." : "Antes de pagar confirmamos que estés en ese país."}</Aparte>
    </View>
  );
}

/** «Avísame cuando abran»: lo guarda la cuenta. Si no se pudo, se dice y no se promete nada. */
export function useAvisarPais(pais: string) {
  const repo = useRepositorio();
  const { avisar, sesion, setDespuesDeIngresar } = useApp();
  const { t } = useIdioma();
  const aqui = usePaisAvisado(pais);
  // También pudo pedirlo en otro teléfono.
  const pedidos = useCarga((r) => (sesion ? r.avisosDePaises().catch((): string[] => []) : Promise.resolve<string[]>([])), [sesion?.id]);
  const { actualizar } = pedidos;
  const avisado = aqui || (pedidos.estado === "listo" && pedidos.datos.includes(pais));
  const [ocupado, setOcupado] = useState(false);
  const pedir = async () => {
    setOcupado(true);
    try {
      await repo.avisarmeDePais(pais);
      anotarPaisAvisado(pais);
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === "sin_sesion") {
        setDespuesDeIngresar(`/pais/${pais}`);
        avisar(t("Ingresa para guardar el aviso."));
        return router.push("/ingreso");
      }
      avisar(t(e instanceof ErrorDatos && e.codigo === "no_implementado" ? "Todavía no podemos guardar este aviso. Vuelve a mirar más adelante." : mensajeError(e, "No pudimos guardarlo. Intenta otra vez.")), "falla");
    } finally {
      setOcupado(false);
    }
  };
  const quitar = async () => {
    setOcupado(true);
    try {
      if (sesion) await repo.quitarAvisoDePais(pais);
      olvidarPaisAvisado(pais);
      actualizar((l) => l.filter((x) => x !== pais));
      avisar(t("Listo, ya no te avisamos."));
    } catch (e) {
      avisar(t(mensajeError(e, "No pudimos quitarlo. Intenta otra vez.")), "falla");
    } finally {
      setOcupado(false);
    }
  };
  return { avisado, ocupado, pedir, quitar };
}

export const cambiarDePais = () => router.push("/idioma-pais?cambiar=pais");

/** Su país está abierto: puede comprar. Clover solo vende en Colombia. */
export const useVendeEnSuPais = (): boolean => usePaisApp() === "CO";

/** FichaOtroPais: el dock dice por qué no se puede comprar y ofrece el aviso. */
export function DockOtroPais() {
  const pais = usePaisApp();
  const nombre = nombrePais(pais);
  const { avisado, ocupado, pedir } = useAvisarPais(pais);
  return (
    <PieFijo>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[3] }}>
        <CajaIcono icono="ubicacion" />
        <View style={{ flex: 1 }}>
          <Texto nivel="h3">Solo se vende en Colombia</Texto>
          <Texto nivel="pie" tono="2">
            {avisado ? `Te avisamos cuando llegue a ${nombre}.` : `Tu país es ${nombre}.`}
          </Texto>
        </View>
      </View>
      {avisado ? (
        <Boton bloque variante="secundario" onPress={cambiarDePais}>
          Cambiar de país
        </Boton>
      ) : (
        <Boton bloque cargando={ocupado} onPress={() => void pedir()}>
          {`Avísame cuando llegue a ${nombre}`}
        </Boton>
      )}
    </PieFijo>
  );
}
