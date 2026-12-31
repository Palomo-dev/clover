# `transparencia` · pedidos a la integradora

Estado: **integrado el 24/12/2026** (migraciones `0024` a `0026`; cambios para las apps en `docs/api/CAMBIOS.md`). Lo que
no se atendió: el evento `boleto.emitido` y las columnas `sello_*` del pedido 4 (el módulo ya guarda la huella en la misma
transacción del pago y el estado del sello vive en `trn_*`), instalar `opentimestamps` (quedó en `requirements.txt`, falta el
candado) y los permisos del panel web (son de esa app). `local.py` ya no hace falta. Lo que sigue es el texto original.

Estado anterior: **en construcción, no listo para integrar** hasta que la integradora agregue la plaza (pedido 1): sin ella
`test_modulos_marco.py::test_las_tablas_de_cada_modulo_llevan_su_prefijo` falla con `KeyError: 'transparencia'` en
`pruebas --todo`. Lo demás del módulo no depende de ningún pedido: todo tiene sustituto.

Plan: `PLAN.md`. Entrega: `ENTREGA.md`.

## 1. Plaza del módulo (bloquea la integración)

En `app/core/modulos.py`, `PLAZAS`:

```python
"transparencia": Plaza("trn_", 8017),
```

y la fila en `docs/backend-modulos.md` §1 (`trn_`, 8017, `clover_transparencia`, `clover_test_transparencia`). Las dos
bases ya existen (las creó `python -m app.modulos.transparencia.local bases`). Mientras tanto uso esa herramienta, que
hace lo mismo que `scripts.modulo` con mi plaza. Al integrar se puede borrar `local.py`.

## 2. Dependencia nueva de Python (fase 1, OpenTimestamps real)

Agregar a `requirements.txt` y al candado:

```
opentimestamps>=0.5,<0.6    # python-opentimestamps, biblioteca oficial (trae python-bitcoinlib y pycryptodomex)
```

Sin ella el módulo funciona igual con el sellador simulado (por defecto); el real responde «falta la biblioteca» y las
6 pruebas de `test_opentimestamps.py` se saltan. Yo la probé instalada aparte, en una carpeta temporal, nunca en el
`.venv` compartido.

## 3. Configuración técnica (variables de entorno)

| Variable | Valores | Por defecto |
| --- | --- | --- |
| `CLOVER_TRN_SELLADOR` | `simulado`, `opentimestamps` | `simulado` |
| `CLOVER_TRN_GENERADOR` | `simulado`, `propio` (faro público drand), `chainlink_vrf` (declarado, fase 3, responde 501) | `simulado` |
| `CLOVER_TRN_TRANSMISION` | `simulada`, `mux` (con `CLOVER_MUX_*`, `CLOVER_YOUTUBE_CLAVE` y `CLOVER_FACEBOOK_CLAVE`) | `simulada` |

Hoy las lee `adaptadores/__init__.py` con `os.environ`. Si la integradora prefiere tenerlas en `core/config.py`
(`Settings`), basta con cambiar `_elegido()`. Sugerencia: en producción, negarse a arrancar con `simulado` en el
generador (un número de ensayo nunca debe valer en producción).

## 4. Huella del boleto (A-09)

Cuando el núcleo calcule `boletos.hash_boleto`, `contenido_hash` y `version_hash`, este módulo los usa solo
(`sellado.registrar_huella_boleto` lee `getattr(boleto, "hash_boleto")`). Mientras tanto calcula la huella sustituta
`trn-1` (ver `sellado.contenido_sustituto`). Pedidos:

- **Evento `boleto.emitido`** `{boleto_id, rifa_id, rifa_codigo, hash_boleto}` al emitir. Hoy escucho
  `pago.estado_cambiado` (hacia `aprobado`) y un barrido toma lo que falte.
- **Columnas `sello_*` de A-09** (`sello_tipo`, `sello_ref`, `sello_bloque`, `sello_url`, `sellado_en`): las puede llenar
  un suscriptor del evento que publico, `transparencia.lote_sellado` (ver §7; los boletos del lote están en
  `trn_huellas.lote_id`), o el núcleo puede leer `trn_huellas`/`trn_anclas`. Hasta entonces el estado del sello vive aquí y se sirve en `GET /boletos/{id}/sello`.
- **PDF del boleto:** el núcleo no genera uno. Genero uno mínimo y determinista (`GET /boletos/{id}/comprobante.pdf`)
  con los datos de verificación embebidos, para §7.2 y `hash_pdf`. Si el núcleo hace el PDF oficial, que embeba lo
  mismo (`/CloverContenido` y `/CloverVisible` en el diccionario de información, ver `pdf.py`) o que me avise para
  leer el suyo.
- El contenido sustituto deja `municipio` en `null`: A-08 aún no existe.

## 5. Tipo de sorteo (A-11)

Cuando exista `rifas.tipo_sorteo`, este módulo lo usa solo (`sellado.tipo_sorteo`). Hasta entonces vive en
`trn_config_sorteo` (por defecto `loteria`) y el rifador lo elige con `PUT /rifador/rifas/{codigo}/tipo-sorteo`.
Pedidos al núcleo para cuando lo agregue:
- R9 (crear rifa) debe dejar elegir `gna` y, con `gna`, no exigir lotería ni fecha de un sorteo de lotería: la fecha y
  hora la elige el rifador (TR1b). Hoy `crear_rifa` amarra la fecha a la lotería.
- El catálogo de tamaños: decidido el 25/12/2026, 100.000 boletos con los dos tipos (D-06).
- Migrar las filas de `trn_config_sorteo` a la columna nueva.

## 6. Enganche con el cierre de ventas

Ya funciona sin pedir nada: escucho `rifa.estado_cambiado` (hacia `ventas_cerradas`) y sello la lista de vendidos de
toda rifa, también con lotería; un barrido repasa. Solo pido que el núcleo **no cambie los números vendidos después de
publicar el evento** (hoy no lo hace).

## 7. Enganche con el sorteo (lo importante)

El sorteo con número aleatorio vive en `trn_sorteos`. El núcleo debe enterarse del resultado. Publico:

| Evento | Datos |
| --- | --- |
| `transparencia.sorteo_resuelto` | `rifa_codigo, rifa_id, sorteo_gna_id, intento, resultado` (`ganador_vendido` o `ganador_no_vendido`), `numero_ganador, boleto_ganador_id, transaccion` |
| `transparencia.lista_sellada` | `rifa_codigo, rifa_id, huella, vendidos` |
| `transparencia.sello_demorado` | `lote, rifas` |
| `transparencia.lote_sellado` | `lote, cadena, altura_block, id_anchor, url, cantidad` |

Pedido: un suscriptor en `sorteos` que, con `sorteo_resuelto`,
1. marque el boleto ganador y la rifa `sorteada` (o `ganador_no_vendido`), como hace hoy la confirmación de A6;
2. publique `sorteo.confirmado` (lo escuchan `dinero_entrega` y `piloto`) con `resultado` y `numero_ganador`;
3. guarde `hash_transaccion_blockchain_sorteo` (§15.2.8) y `id_transaccion_blockchain` del ganador (§15.2.12) = la
   `transaccion` del evento;
4. no cree un `sorteos.Sorteo` de lotería para las rifas `gna` (hoy `_cerrar` lo crea siempre, con `loteria_codigo`
   obligatorio).

Aviso al ganador: hoy lo mando yo por el notificador al resolver. Cuando el núcleo publique `sorteo.confirmado` y el
piloto avise, hay que quitar el mío para no duplicar (una línea en `sorteo._resolver`).

## 8. Permisos y parámetros

Se siembran solos con el módulo (`registro.PERMISOS`, `comun.PARAMETROS`):
- `transparencia.ver` (operaciones, cumplimiento, superadministrador, administrador; la fiscalización entra con
  `lectura=True`), `transparencia.sorteo` (los mismos), `transparencia.transmision` y `transparencia.sellos`
  (operaciones, superadministrador, administrador). Pedido: sumarlos a la matriz de A11 en
  `apps/panel/src/reglas/permisos.ts` para que el panel los muestre.
- 32 parámetros con fuente (3 «ley», el resto «supuesto»). `correo_autoridad` llega vacío: lo define la
  autoridad.

## 9. Lo que no toqué

Ni el núcleo, ni la API del 8000, ni la base principal, ni Docker. La semilla de ensayo (`semilla.py`) crea en mi
base la rifa RF-00231 con número aleatorio y sus boletos (filas del núcleo en MI base, como hacen las fábricas).
