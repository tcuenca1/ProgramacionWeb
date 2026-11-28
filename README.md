# ProgramacionWeb - Arquitectura Hexagonal, Documentación Dinámica, Monitoreo y Protección de APIs REST

Sistema web modular desarrollado con **Node.js 24 (ESM)**, **Express**, **Sequelize (PostgreSQL 17)**, **Mongoose (MongoDB 8)**, **React (Vite)**, **NGINX Alpine (API Gateway)** y **Docker Compose**.

Implementa arquitectura hexagonal (puertos y adaptadores), versionamiento de API V1/V2 con obsolescencia (**RFC 9745** y **RFC 8594**), **generación dinámica de contratos OpenAPI 3.0.3** (`swagger-jsdoc` + Swagger UI), **Health Checks** (Liveness y Readiness sobre PostgreSQL con Sequelize + healthcheck nativo en Docker Compose), **métricas Prometheus** (`prom-client`) con telemetría estructurada y **protección HTTP** (Rate Limiting `429` y Throttling progresivo).

---

## Arquitectura Hexagonal (`servidor/src/`)

Las dependencias apuntan hacia adentro (`infraestructura → aplicacion → dominio`), y toda composición de adaptadores ocurre únicamente en `contenedor/`. Ningún mecanismo de documentación, monitoreo ni protección modifica el dominio ni los casos de uso:

- `dominio/` — Entidades puras (`Usuario`, `Administrador`, `Personal`, `Invitado`).
- `aplicacion/` — Casos de uso separados en lectura/escritura (`CasoUso_UsuarioLectura`, `CasoUso_UsuarioEscritura`), puertos (`PuertoEntradaUsuarioWeb`, `PuertoSalidaUsuarioWeb`) y DTOs (`DtoUsuario`, `RespuestaUsuario`, `DtoRespuestaUsuarioV2` inmutable con `Object.freeze`).
- `infraestructura/` —
  - Adaptadores HTTP (`AdapEntrada_UsuarioWeb`) y persistencia (`AdapSalida_PostresqlOrm`, `AdapSalida_MongoDbOdm`, `AdapSalida_SerializacionBinaria`).
  - Documentación dinámica (`doc/Swagger.js` con `swagger-jsdoc`, conservando `doc/openapi.yaml` como respaldo).
  - Monitoreo y telemetría (`monitoreo/HealthCheck.js`, `monitoreo/Metricas.js`, `util/logger.js`).
  - Middlewares HTTP (`middleware/Obsolescencia.js`, `middleware/ProteccionApi.js`).
  - Base de datos (`OrmPostgresql.js` con timeouts acotados, `OdmMongo.js`, modelos Sequelize/Mongoose y `seedPostgres.js`).
- `contenedor/` — Inyección manual de dependencias (`ContenedorUsuario.js`).
- `.claude/skills/arquitectura-hexagonal/SKILL.md` — Guía y reglas de auditoría de arquitectura hexagonal para el proyecto.

---

## API Gateway con NGINX (`http://localhost:8082`)

NGINX actúa como punto de entrada único con descubrimiento dinámico mediante el DNS interno de Docker (`127.0.0.11`, `gateway/nginx.conf`):

| Ruta en Gateway (`:8082`) | Método | Destino | Comportamiento |
| --- | --- | --- | --- |
| `/6A/usuario?usu=...&cont=...` | `GET` | `servidor:3000` | **V1 (obsoleta):** `200 OK` con `{mensaje, usuario, esvalido}` + cabeceras `Deprecation`, `Sunset` y `Cache-Control: no-store` |
| `/6A/v2/usuario` | `POST` | `servidor:3000` | **V2 (JSON):** `200` (válido), `403` (inválido), `400` (datos faltantes), `429` (Rate Limit), `500` (error interno) + Throttling progresivo |
| `/estado` | `GET` | `servicio-estado:3000` | `200 OK` con `{"servicio":"estado","disponible":true}` |
| `/api-docs/` y `/openapi.json` | `GET` | `servidor:3000` | Interfaz Swagger UI y contrato OpenAPI 3.0.3 generado dinámicamente con `swagger-jsdoc` |
| Cualquier otra ruta | `*` | NGINX Gateway | `404 Not Found` directo desde el Gateway |

### Endpoints de Monitoreo y Telemetría (`:3000`)
- `GET /health/live` — **Liveness:** verifica que el proceso Node.js responde (`200 UP`, `tiempoActivo`, `fecha`).
- `GET /health/ready` — **Readiness:** comprueba la disponibilidad de PostgreSQL mediante `ormPostgres.authenticate()` con timeout de `3000 ms` (`200 UP` o `503 DOWN`). Integrado en el `healthcheck` de `docker-compose.yml`.
- `GET /metrics` — **Prometheus (`prom-client`):** expone métricas por defecto de Node.js, contador `http_requests_total` e histograma `http_request_duration_seconds` etiquetados por `metodo`, `ruta` y `estado` (excluyendo `/metrics`). Complementado con logs estructurados JSON (`evento: "consumo_api"`) correlacionados por `req.requestId`.

### Protección HTTP en `POST /6A/v2/usuario` (`ProteccionApi.js`)
- **Rate Limiting (`express-rate-limit`, aplicado primero):** máximo **5 peticiones por ventana de 60 s** por IP, cabeceras estándar `draft-8` (`RateLimit`, `RateLimit-Policy`, `Retry-After`) y rechazo inmediato con HTTP `429 Too Many Requests`.
- **Throttling (`express-slow-down`, aplicado después):** a partir de la 4.ª petición añade un retardo progresivo de `+500 ms` (`(peticiones - 3) * 500`, máximo `2000 ms`).
- Los endpoints `/health/*` y `/metrics` quedan fuera de estos límites.

### Otros endpoints del servidor (`:3000` / `/6A/*`)
- `GET /6A/orm/usuarios`, `POST /6A/orm/usuarios`, `PUT /6A/orm/usuarios/:id` — CRUD PostgreSQL (Sequelize).
- `GET /6A/odm/usuarios`, `POST /6A/odm/usuarios`, `PUT /6A/odm/usuarios/:id` — CRUD MongoDB (Mongoose).
- `GET /6A/usuario-binario` — Serialización y deserialización binaria V8.
- `GET /6A/mensaje-bloqueante` y `GET /6A/mensaje-no-bloqueante` — Pruebas de concurrencia.

---

## Persistencia, Transacciones y Seed Inicial

- **PostgreSQL 17 (ORM Sequelize):**
  - La autenticación en `AdapSalida_PostresqlOrm.leerUsuario()` se ejecuta dentro de una transacción `READ_COMMITTED` con bloqueo `LOCK.UPDATE`, registrando cada acceso válido en `acceso` y el evento `ACCESO_OK_AUTENTICADO_REGISTRADO` en `evento_outbox`.
  - **Seed inicial automática e idempotente (`seedPostgres.js`):** al arrancar el servidor tras `ormPostgres.sync()`, si el usuario de prueba `juan` no existe en PostgreSQL, se crea automáticamente con contraseña `perez1` (rol `Administrador`), permitiendo ejecutar las pruebas de contrato en entornos recién creados sin pasos manuales.
- **Trazabilidad dual:** cada petición HTTP genera `X-Request-ID`, escribe en `servidor/src/logs/auditoria.log` y registra el evento en la tabla `auditoria_evento`.
- **MongoDB 8 (ODM Mongoose):** almacenamiento documental alternativo de usuarios.

---

## Ejecución con Docker Compose

```bash
docker compose up -d --build
```

Servicios disponibles:
- **API Gateway (NGINX):** `http://localhost:8082`
- **Swagger UI (vía Gateway):** `http://localhost:8082/api-docs/`
- **Servidor Backend (directo):** `http://localhost:3000`
- **Cliente Frontend (Vite/React):** `http://localhost:5173`
- **Adminer (PostgreSQL):** `http://localhost:8080`
- **Mongo Express (MongoDB):** `http://localhost:8081`

---

## Pruebas de Regresión y Verificación

Con los contenedores activos, ejecutar desde la raíz del proyecto (requiere Node.js 24):

```bash
node prueba-v1.mjs
node prueba-v2.mjs
```

Prueba automatizada de **Rate Limiting y Throttling** (8 peticiones sobre `POST /6A/v2/usuario`, ignorada por Nodemon en `servidor/nodemon.json`):

```bash
node servidor/prueba-api.js
```

Verificación de salud del contenedor y caída/recuperación de PostgreSQL:

```bash
docker compose ps
docker compose stop postgres    # /health/live -> 200 UP | /health/ready -> 503 DOWN
docker compose start postgres   # /health/ready -> 200 UP
```

Salida esperada:
```text
Contrato V1: OK
Contrato V2: OK
```

Verificación del Gateway y DNS interno:
```bash
docker compose exec gateway nginx -t
docker compose exec gateway nslookup servidor
docker compose exec gateway nslookup servicio-estado
```
