/** Entrar a un en vivo: verlo, leer y escribir como Clover, atender los reportes, cortar (`?accion=cortar`) y levantar un corte. */
import { AreaPanel } from "@clover/ui-web";
import { obtenerRepositorio } from "@/datos";
import { AvisoAncho } from "@/locales/AvisoAncho";
import { param, type Parametros } from "@/locales/cola";
import { DialogoCortar } from "@/locales/envivo/DialogoCortar";
import { Sala } from "@/locales/envivo/Sala";
import { TarjetaAviso } from "@/locales/estados";
import { BotonEnlace, Pagina } from "@/locales/marco";
import { listaDe } from "@/locales/servidor/lista";
import { exigirPantalla } from "@/locales/sesion";

export const metadata = { title: "Entrar al en vivo" };

export default async function EntrarAlEnVivo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Parametros> }) {
  const [{ id }, p] = await Promise.all([params, searchParams]);
  const { token, sesion } = await exigirPantalla("EV", "en_vivo.ver");
  const repo = obtenerRepositorio();
  const detalle = await repo.enVivo(token, id);
  if (!detalle.ok) {
    return (
      <Pagina titulo="En vivo">
        <TarjetaAviso icono="camara-no" gris titulo="No pudimos abrir este en vivo" texto={detalle.mensaje}>
          <BotonEnlace tono="negro" href="/en-vivo">
            Volver a En vivo
          </BotonEnlace>
        </TarjetaAviso>
      </Pagina>
    );
  }
  const d = detalle.valor;
  const puede = sesion.permisos.includes("en_vivo.cortar");
  const cortar = puede && d.puedeCortar && param(p, "accion") === "cortar";
  const motivos = cortar ? await listaDe(repo, token, "cortar_en_vivo") : [];
  return (
    <AreaPanel id="contenido" tabIndex={-1} className="pn-escena" cabecera={<AvisoAncho />}>
      <Sala key={d.id} inicial={d} ahora={sesion.ahora} puede={puede}>
        {cortar && <DialogoCortar id={d.id} rifador={d.rifador} viendo={d.conectados} motivos={motivos} abierto hrefCerrar={`/en-vivo/${d.id}`} />}
      </Sala>
    </AreaPanel>
  );
}
