/**
 * En vivo: quién está al aire, con sus reportes, y lo de hoy. Se refresca sola cada 10 segundos.
 * `?accion=cortar&id=…` abre el diálogo de cortar.
 */
import { obtenerRepositorio } from "@/datos";
import { param, type Parametros } from "@/locales/cola";
import { DialogoCortar } from "@/locales/envivo/DialogoCortar";
import { TablaHoy, TarjetaVivo, VIDEOS_A_LA_VEZ } from "@/locales/envivo/lista";
import { resumenAhora } from "@/locales/envivo/textos";
import { DetalleVacio } from "@/locales/estados";
import { Pagina } from "@/locales/marco";
import { Refrescar } from "@/locales/operacion/Refrescar";
import { listaDe } from "@/locales/servidor/lista";
import { NoDisponible } from "@/locales/servidor/NoDisponible";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "En vivo" };

const RUTA = "/en-vivo";
const TITULO = "En vivo";

export default async function EnVivo({ searchParams }: { searchParams: Promise<Parametros> }) {
  const p = await searchParams;
  const { token, sesion } = await exigirPantalla("EV", "en_vivo.ver");
  const repo = obtenerRepositorio();
  const [ahora, hoy] = await Promise.all([repo.enVivos(token, { filtro: "ahora" }), repo.enVivos(token, { filtro: "hoy" })]);
  if (!ahora.ok) return <NoDisponible titulo={TITULO} mensaje={ahora.mensaje} />;
  if (!hoy.ok) return <NoDisponible titulo={TITULO} mensaje={hoy.mensaje} />;
  const filas = ahora.valor.elementos;
  const puede = sesion.permisos.includes("en_vivo.cortar");
  const aCortar = puede && param(p, "accion") === "cortar" ? filas.find((f) => f.id === param(p, "id")) : undefined;
  const motivos = aCortar ? await listaDe(repo, token, "cortar_en_vivo") : [];

  return (
    <Pagina titulo={TITULO} descripcion={resumenAhora(ahora.valor.total, filas)}>
      <Refrescar cada={10} />
      {filas.length === 0 && hoy.valor.elementos.length === 0 ? (
        <DetalleVacio titulo="Nadie está en vivo" texto="Cuando un rifador salga al aire o programe un en vivo para hoy, lo ves aquí." />
      ) : (
        <div className="pn-pila pn-vivos">
          {filas.length > 0 && (
            <div className="pn-vivos__rejilla">
              {filas.map((f, i) => (
                <TarjetaVivo key={f.id} f={f} video={i < VIDEOS_A_LA_VEZ ? f.video : undefined} ahora={sesion.ahora} hrefCortar={puede ? `${RUTA}?accion=cortar&id=${encodeURIComponent(f.id)}` : undefined} />
              ))}
            </div>
          )}
          <TablaHoy filas={hoy.valor.elementos} ahora={sesion.ahora} />
        </div>
      )}
      {aCortar && <DialogoCortar key={aCortar.id} id={aCortar.id} rifador={aCortar.rifador} viendo={aCortar.conectados} motivos={motivos} abierto hrefCerrar={RUTA} />}
    </Pagina>
  );
}
