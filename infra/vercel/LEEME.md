# Vercel · las tres webs del piloto

Propuesta; **nada está creado**. Tres proyectos de Vercel sobre el mismo repositorio (monorepo de npm con
workspaces). Los `*.vercel.json` de esta carpeta van **dentro** de cada app como `vercel.json`: eso lo hace la
sesión dueña de cada app (pedidos W1, W2 y W4 en `infra/PEDIDOS.md`).

| Proyecto | Carpeta raíz | Paquete | Dominio | Variables |
| --- | --- | --- | --- | --- |
| `clover-compradores` | `apps/compradores-web` | `@clover/compradores-web` | `DOMINIO` y `www.DOMINIO` | `infra/env/compradores-web.env.example` |
| `clover-rifadores` | `apps/rifadores-web` | `@clover/rifadores-web` | `rifadores.DOMINIO` | `infra/env/rifadores-web.env.example` |
| `clover-panel` | `apps/panel` | `@clover/panel` | `panel.DOMINIO` | `infra/env/panel.env.example` |

## Ajustes de cada proyecto

- *Framework Preset*: Next.js. *Root Directory*: la carpeta de la tabla. Activar *Include files outside the root
  directory in the Build Step* (necesario para `packages/*`).
- *Node.js Version*: 22.x (el repositorio pide Node ≥ 22.14). El repositorio declara `npm@11`: agregar la
  variable `ENABLE_EXPERIMENTAL_COREPACK=1` para que Vercel use esa versión de npm; sin ella usa la npm de Node 22
  (avisa por `engines`, pero instala).
- *Install*: `cd ../.. && npm ci --workspace=<paquete> --include-workspace-root` — instala desde el
  `package-lock.json` de la raíz solo esa web y sus paquetes internos, sin las dependencias de las apps móviles.
- *Build*: `npm run build` (`next build`). *Output*: el de Next (no tocar).
- *Ignored Build Step*: no recompila si no cambió la app, `packages/` ni el lock.
- Cabeceras de seguridad en todas las rutas: HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`,
  `Permissions-Policy`, y una CSP **en modo informe** (`Content-Security-Policy-Report-Only`) para ver qué rompería
  antes de exigirla. Reemplazar `api.DOMINIO` en la CSP de compradores.
- *Deployment Protection*: en `clover-panel`, activar *Vercel Authentication* (solo cuentas del equipo de Vercel)
  o *Password Protection*. En las otras dos, desactivar la protección de los despliegues de producción (las ven
  los invitados) y dejarla en las vistas previas.
- Vistas previas (*Preview*): apuntan a la MISMA API del piloto. No dejar que una rama de prueba hable con datos
  de personas reales sin querer: o se apagan las vistas previas de producción, o se les pone otra API.

## Sin verificar

No se compiló ninguna web con esta configuración (son carpetas de otras sesiones y compilar escribe en ellas).
Antes del primer despliegue, la sesión de cada app corre en su carpeta:

```powershell
npm ci --workspace=@clover/compradores-web --include-workspace-root
```

```powershell
npm run build -w @clover/compradores-web
```

y, si quiere reproducir Vercel exacto, `npx vercel build` con el proyecto enlazado.

## Portabilidad

Ninguna web depende de algo propio de Vercel (no usan Edge Config, KV, Blob ni middleware de Vercel). Con
`next build` + `next start` corren en cualquier servicio de Node o en un contenedor; en AWS, Amplify Hosting o
un contenedor en ECS/App Runner detrás de CloudFront.
