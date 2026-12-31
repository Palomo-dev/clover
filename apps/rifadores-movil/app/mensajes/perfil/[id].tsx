/** Lo que sabes de quien te escribe: su alias y lo que te compró. Nada de contacto. */
import { ErrorRepositorio, formatearFecha, type FichaComprador } from "@clover/datos-rifadores";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { codigoServidor } from "@/datos/errores";
import { useCarga } from "@/datos/repositorio";
import { FilasEsqueleto } from "@/flujos/f7/comun";
import { Boton, ErrorCarga, Fila, Grupo, Pantalla, Seccion, Texto, Vacio } from "@/locales";
import { AvatarAlias } from "@/pantallas/mensajes/comprador";
import { numerosDe, plural, unir } from "@/pantallas/mensajes/logica";
import { espacio } from "@/tema";

/** Las que ya terminaron van juntas en una sola fila. */
const TERMINADAS = new Set(["premio_entregado", "liquidada", "cancelada"]);

export default function PerfilComprador() {
  const { id = "CV-laura" } = useLocalSearchParams<{ id: string }>();
  const carga = useCarga(async (r): Promise<FichaComprador | null> => {
    try {
      return await r.obtenerFichaComprador(id);
    } catch (e) {
      // Un bloqueo o una conversación que ya no existe: no hay ficha, pero no es una falla.
      if (codigoServidor(e) === "PERFIL_NO_DISPONIBLE" || (e instanceof ErrorRepositorio && e.codigo === "no-encontrado")) return null;
      throw e;
    }
  }, [id]);

  if (carga.estado === "cargando") {
    return (
      <Pantalla cabecera={{}}>
        <FilasEsqueleto filas={3} etiqueta="Cargando el perfil" />
      </Pantalla>
    );
  }
  if (carga.estado === "error") {
    return (
      <Pantalla cabecera={{}}>
        <ErrorCarga titulo="No pudimos cargar el perfil" mensaje="Vuelve a intentar." onReintentar={carga.reintentar} />
      </Pantalla>
    );
  }
  const d = carga.datos;
  if (!d) {
    return (
      <Pantalla cabecera={{}}>
        <Vacio icono="perfil" titulo="No puedes ver este perfil" texto="La conversación ya no existe o hay un bloqueo entre los dos." accion={<Boton bloque texto="Volver a Mensajes" onPress={() => router.replace("/mensajes")} />} />
      </Pantalla>
    );
  }
  const vivas = d.compras.filter((c) => !TERMINADAS.has(c.estado));
  const pasadas = d.compras.filter((c) => TERMINADAS.has(c.estado));
  const escribir = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/mensajes/[conversacion]", params: { conversacion: id } }));
  return (
    <Pantalla cabecera={{}} onActualizar={carga.recargar} actualizando={carga.actualizando}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espacio[4] }}>
        <AvatarAlias alias={d.alias} foto={d.foto} lado={76} />
        <View style={{ flex: 1 }}>
          <Texto nivel="h1">{d.alias}</Texto>
          <Texto nivel="pie" tono="secundario">
            En Clover desde {d.enCloverDesde}
          </Texto>
        </View>
      </View>
      <Boton bloque icono="mensajes" texto="Escribirle" onPress={escribir} />
      <Seccion titulo="Contigo">
        {d.compras.length || d.teSigueDesde ? (
          <Grupo>
            {vivas.map((c) => (
              <Fila
                key={c.rifaId}
                icono="boleto"
                titulo={`${plural(c.boletos, "boleto", "boletos")} de ${c.titulo}`}
                detalle={numerosDe(c.numeros, c.cifras, c.boletos)}
                onPress={() => router.push({ pathname: "/rifa/[id]/panel", params: { id: c.rifaId, seccion: "compradores" } })}
              />
            ))}
            {pasadas.length ? <Fila icono="rifas" titulo={plural(pasadas.length, "rifa anterior", "rifas anteriores")} detalle={unir(pasadas.map((c) => c.titulo))} /> : null}
            {d.teSigueDesde ? <Fila icono="seguir" titulo={`Te sigue desde ${formatearFecha(d.teSigueDesde).slice(3)}`} /> : null}
          </Grupo>
        ) : (
          <Texto tono="secundario">Todavía no te ha comprado boletos.</Texto>
        )}
      </Seccion>
      <Texto nivel="pie" tono="secundario">
        Ves su alias, no su nombre ni su teléfono. Solo conocerás los datos de quien gane, para entregarle el premio.
      </Texto>
    </Pantalla>
  );
}
