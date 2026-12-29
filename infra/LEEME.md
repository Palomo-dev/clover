# infra/ · despliegue del piloto cerrado

**La salida es por AWS: empieza por [aws/LEEME.md](aws/LEEME.md).** Railway y Vercel quedan como alternativa.

Empieza por **`docs/PILOTO.md`** (qué es, qué conseguir, paso a paso, riesgos). Aquí está el detalle:

| Archivo | Qué es |
| --- | --- |
| `ENTREGA.md` | Qué quedó, qué no, cómo se probó y qué sigue en orden |
| `PEDIDOS.md` | Cambios que deben hacer otras sesiones (núcleo, apps, paquetes), con prioridad |
| `env/VARIABLES.md` | Todas las variables por servicio, cuáles son secretas, rotación |
| `env/*.env.example` | Plantillas sin valores: backend, compradores-web, rifadores-web, panel |
| `aws/LEEME.md`, `aws/plantillas/`, `aws/web/`, `aws/github/` | **AWS**: guía paso a paso, seis plantillas, imagen de las webs y despliegue |
| `railway/railway.json`, `railway/LEEME.md` | Servicio de la API y PostgreSQL en Railway; IP real detrás del proxy |
| `vercel/*.vercel.json`, `vercel/LEEME.md` | Las tres webs en Vercel dentro del monorepo de npm |
| `movil/eas.json`, `movil/LEEME.md` | Compilaciones de Expo, TestFlight y prueba interna de Google Play |

Código del piloto en el backend: `backend/Dockerfile`, `backend/.dockerignore`, `backend/app/modulos/piloto/`,
`backend/app/modulos/acceso/notificador_correo.py`, `backend/app/modulos/archivos/almacen_s3.py`,
`backend/tests/piloto/`.
