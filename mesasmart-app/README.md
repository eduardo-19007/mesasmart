# MesaSmart

Pedidos por QR con Next.js, React, TypeScript y PostgreSQL. Node.js 22.18 o posterior; el contenedor y CI utilizan Node 24.

## Instalación

1. Desde esta carpeta, ejecutar `pnpm install --frozen-lockfile` (pnpm 11.25.0).
2. Copiar `.env.example` a `.env.local` y configurar PostgreSQL, `APP_URL` y `RESTAURANT_SLUG`.
3. Generar dos secretos distintos con `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"` y asignarlos a `AUTH_SESSION_SECRET` y `QR_SIGNING_SECRET`.
4. Ejecutar `npm run db:migrate`. Se aplican ocho migraciones con exclusión mutua y registro transaccional. Las migraciones anteriores se conservan.
5. Crear el administrador con `npm run staff:create -- usuario ADMIN`, proporcionando `STAFF_PASSWORD` como variable de entorno. Ver [pgAdmin](database/GUIA_PGADMIN4.md).
6. Ejecutar `npm run check:config` y después `npm run dev`. Abrir `APP_URL`.

Nunca publicar `.env.local`, contraseñas, tokens QR o copias de la base. Una copia nueva del repositorio no contiene credenciales.

## Funciones y permisos

| Ruta | Uso |
| --- | --- |
| `/mesa/M01?token=...` | Carta, carrito y seguimiento de la sesión autorizada |
| `/cocina` | Preparación y pedido listo; rechazo motivado. ADMIN puede cancelar |
| `/atencion` | Entrega, cierre y registro de cobro presencial para ADMIN y WAITER |
| `/pedidos` | Historial por pedido, mesa, estado, fechas y origen de datos; ADMIN y WAITER |
| `/admin` | Indicadores, carta, mesas, personal y auditoría |
| `/api/admin/orders/export` | CSV del periodo, exclusivo de ADMIN, máximo 5000 pedidos |
| `/api/health` | Salud de la base, migración y configuración requerida |

Los pedidos comienzan en Confirmado y avanzan por En preparación, Listo, Entregado y Cerrado. Las transiciones y los importes se comprueban en el servidor. Los reintentos con la misma intención conservan el pedido original. Un cambio de precio exige nueva confirmación.

Renovar un QR bloquea pedidos nuevos con el acceso anterior. El seguimiento autorizado se conserva mientras existan pedidos activos y durante las 24 horas posteriores a la finalización, según las reglas de sesión. Cambiar `QR_SIGNING_SECRET` invalida todos los tokens anteriores.

El cobro presencial se registra una sola vez, después de la entrega, con importe exacto, medio, fecha y actor. Repetir el mismo registro devuelve el resultado existente. Cerrar el pedido no implica cobro. Tarjeta y transferencia indican operaciones externas ya verificadas por el personal: esta aplicación no procesa tarjetas ni emite comprobantes fiscales.

Los diálogos de carrito, excepciones, productos y contraseñas permiten Escape, retienen el foco y lo devuelven al control de origen. Los mensajes de error se anuncian y la navegación tiene foco visible.

## Datos de prueba y Machine Learning

`ORDER_DATA_SOURCE=TEST` es el valor predeterminado. Usar `OPERATIONAL` únicamente al registrar servicio real autorizado. Cada pedido conserva su origen. El historial y el CSV permiten separarlos.

La estimación visible usa los minutos base. El experimento Ridge se documenta en [ml/README.md](ml/README.md). `ML_SHADOW_MODE=true` guarda una comparación sin sustituir el valor operativo. `ML_MODEL_DIRECTORY` elige la carpeta del modelo. Un artefacto ausente o incompatible conserva la regla base.

`node scripts/export-ml-data.mjs` requiere `ML_EXPORT_AUTHORIZED=true` y exporta únicamente pedidos OPERATIONAL con tiempos válidos. La autorización técnica no sustituye consentimiento, revisión de procedencia y exclusión de incidencias. No se incluyen observaciones ni identificadores en el CSV de entrenamiento.

## Verificación

```powershell
npm run lint
npm run test:client
npm run test:ml
npm run test:ops
npm run build
npm run db:migrate
npm run check:config
npm run start
# En otra terminal, contra la misma base de pruebas:
npm run test:integration
```

La integración crea registros temporales y los elimina por sus identificadores. Ejecutarla en una base aislada, nunca en producción. `TEST_BASE_URL` debe coincidir con la instancia comprobada. Los resultados se escriben en `qa/`, excluida de Git.

## Despliegue manual

1. Crear PostgreSQL y credenciales exclusivas de la aplicación. Separar el usuario de migración del usuario operativo con mínimos privilegios. Revisar la semilla de ejemplo antes de habilitar clientes.
2. Configurar variables del proveedor, `DEMO_MODE=false`, `APP_URL=https://dominio` y secretos aleatorios distintos. El proveedor debe terminar TLS antes de la aplicación.
3. Instalar dependencias, aplicar `npm run db:migrate`, crear ADMIN y ejecutar `npm run check:config -- --production`.
4. Ejecutar `npm run build` y `npm run start`, o construir `docker build -t mesasmart .` y ejecutar el contenedor con sus variables. El contenedor utiliza la salida standalone y usuario sin privilegios.
5. Ejecutar `npm run check:deployment` con `APP_URL` del despliegue. Configurar un monitor externo sobre `/api/health`, alertas, registros del proveedor y reversión a la versión anterior.
6. Probar desde PC y celular: login, QR, precio actualizado, recarga, renovación del QR, cocina, entrega, cierre, cobro y consulta del historial.

`TRUST_PROXY=true` solo es válido si el proxy sobrescribe `X-Forwarded-For`. Habilita el límite adicional de acceso por dirección. El límite por usuario y por sesión de mesa no depende de esa cabecera. Las respuestas de API no se cachean.

## Respaldos y restauración

Instalar PostgreSQL Client Tools compatibles con el servidor. Si no están en PATH, configurar `PG_BIN` con su carpeta `bin`. Las herramientas no pasan contraseñas en argumentos.

```powershell
npm run db:backup -- ./backups/mesasmart.backup
# Crear primero una base VACÍA y distinta. No usar la base operativa.
$env:RESTORE_DATABASE_URL="postgresql://usuario:clave@servidor/mesasmart_restauracion"
npm run db:restore -- ./backups/mesasmart.backup
Remove-Item Env:RESTORE_DATABASE_URL
```

El respaldo genera una huella SHA-256. La restauración comprueba la huella, rechaza la base de origen y destinos con objetos, y utiliza una transacción. Informa duración y conteos. Nunca utiliza `--clean`. El respaldo contiene datos sensibles: conservarlo cifrado y con acceso restringido fuera de Git. Comprobar además conteos e historial esperado y el acceso de la aplicación restaurada. Definir frecuencia de copias, retención, RPO y RTO antes de operar.

## Operación programada en GitHub Actions

El workflow `MesaSmart operations` permanece desactivado hasta configurar las variables del repositorio. En Settings > Secrets and variables > Actions, definir `APP_URL` con la URL pública y `OPS_MONITOR_ENABLED=true` para comprobar salud, carta y login cada seis horas. Permite hasta 90 segundos por respuesta para el arranque de instancias inactivas. Es una comprobación periódica, no monitoreo continuo ni una garantía de disponibilidad. Activar las notificaciones de workflows fallidos en las preferencias de GitHub y comprobar su recepción.

Para habilitar una copia diaria a las 03:43 de Lima (08:43 UTC), configurar `OPS_BACKUP_ENABLED=true` y los secretos `BACKUP_DATABASE_URL` (conexión directa de PostgreSQL) y `BACKUP_PASSPHRASE` (secreto aleatorio de al menos 32 caracteres, conservado también en un gestor de contraseñas). No reutilizar los secretos de sesión o QR. El runner usa cliente PostgreSQL 18, cifra la copia con GPG AES256 y publica únicamente el archivo cifrado y su SHA-256 como artefactos con retención de siete días. La copia sin cifrar se elimina al finalizar el paso. Restringir el acceso al repositorio y revisar las políticas del proveedor antes de guardar datos operativos.

Ejecutar primero Actions > MesaSmart operations > Run workflow y verificar ambos jobs. Descargar una copia cifrada y su huella, comprobar `sha256sum -c database.backup.gpg.sha256`, descifrar con `gpg --output restored.backup --decrypt database.backup.gpg` y realizar una restauración en una base vacía separada. Conservar una copia externa y la clave de recuperación fuera de GitHub. La programación puede retrasarse o deshabilitarse por inactividad del repositorio; revisar ejecuciones. No se considera operativo hasta comprobar la ejecución, el descifrado, la restauración y las notificaciones. Objetivo inicial de frecuencia: 24 horas; RPO y RTO reales requieren medición y aceptación.

Para comprobar las notificaciones sin interrumpir el servicio, ejecutar manualmente `MesaSmart operations` con `alert_test` activado. Solo se ejecuta un job que falla intencionalmente y no recibe secretos ni consulta la aplicación o la base. Confirmar la recepción del aviso en GitHub y correo. El fallo de esa ejecución es esperado y no acredita una caída del servicio. Mantener la opción desactivada en ejecuciones normales; no se activa con el calendario.

## Pruebas de carga

`npm run test:load` realiza lecturas. Configurar `LOAD_TEST_URL`, `LOAD_TEST_REQUESTS` y `LOAD_TEST_CONCURRENCY` solo contra un entorno autorizado. Cada solicitud tiene tiempo máximo. `npm run test:load:orders` comprueba escrituras concurrentes con registros aislados y limpieza; exige `LOAD_TEST_WRITE=true`. Los resultados dependen del entorno y no representan capacidad productiva garantizada.

La publicación Cloud, aceptación con usuarios, operación del monitor y evaluación con datos reales requieren ejecución y evidencia del entorno de destino.
