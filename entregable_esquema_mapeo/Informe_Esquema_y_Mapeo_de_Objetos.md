# PROGRAMACIÓN WEB · 6TO SEMESTRE "A"

# INFORME DE CLASE PRÁCTICA

## Trabajo Práctico de Laboratorio: Esquema y Mapeo de Objetos (Zod 4, DTO Inmutable y Defensa en Profundidad)

| Campo | Detalle |
| :--- | :--- |
| **Estudiante** | Terry Cuenca Guzmán |
| **Asignatura** | Programación Web |
| **Curso / Paralelo** | 6to Semestre "A" |
| **Proyecto** | ProgramacionWeb (Arquitectura Hexagonal + Docker Compose) |
| **Fecha** | 3 de diciembre de 2026 |
| **Entorno** | Node.js 24, Express, Zod 4 (`zod`), Sequelize (PostgreSQL 17), Swagger/OpenAPI 3.0.3 (`swagger-jsdoc`, `swagger-ui-express`), Docker Compose |

*Objetivo: Fortalecer la frontera de entrada, el mapeo entre capas y la persistencia del servicio ProgramacionWeb respetando la arquitectura hexagonal, mediante esquemas estrictos con Zod 4 (`z.strictObject()`), Objetos de Transferencia de Datos (DTO) inmutables con `Object.freeze()`, Mappers explícitos de entrada, persistencia y respuesta (`MapeoUsuario`), restricción de columnas modificables en Sequelize (`fields: ['nombre', 'correo']`), autenticación Bearer y contrato OpenAPI 3.0.3 con `additionalProperties: false`.*

---

## 1. Arquitectura implementada y resumen técnico

Sobre el proyecto **ProgramacionWeb** basado en arquitectura hexagonal, se incorporó una estrategia de **Defensa en Profundidad** en tres capas complementarias para prevenir vulnerabilidades de **Asignación Masiva (Mass Assignment)** y fuga de atributos sensibles, manteniendo el núcleo de negocio desacoplado de Express, Zod y Sequelize:

- **Escudo 3 — Filtro de frontera con Zod 4 (`esquemaUsuario.js`):** Se definieron esquemas estrictos mediante `z.strictObject()` (`EsquemaUsuario` / `EsquemaActualizarPerfilUsuario`, `EsquemaAutenticacionUsuario` y `EsquemaCrearUsuario`). El uso de `strictObject()` rechaza por completo (HTTP `400 Bad Request`) cualquier petición JSON que incluya atributos no autorizados como `id`, `rol`, `tipo` o `activo`, y aplica normalización (`.trim()`), límites de longitud y validación de correo electrónico (`z.email()`).
- **Escudo 2 — Mapeo explícito y DTO inmutable (`MapeoUsuario.js` y `DtoActualizarPerfilUsuario.js`):** Después de validar con Zod se utiliza exclusivamente `valida.data` (nunca `req.body`). `MapeoUsuario` implementa los tres traductores del sistema:
  1. **Mapper de Entrada:** `empaquetaDTO()` (invocado antes de llamar a `casoUso.validarUsuario()`, manteniendo trazabilidad `UUID`) y `aDtoActualizarPerfil()` que construye `DtoActualizarPerfilUsuario` congelado con `Object.freeze()`.
  2. **Mapper a Persistencia:** `aPersistenciaPerfil()` que extrae únicamente la lista permitida `{ nombre, correo }`.
  3. **Mapper de Respuesta:** `empaquetaDTORespuesta()` y `aRespuestaPerfil()` que omiten `contrasena` y cualquier campo interno sensible antes de responder al cliente.
- **Escudo 1 — Persistencia restringida en Sequelize (`AdapSalida_PostresqlOrm.js`):** El método `actualizarPerfilUsuario()` ejecuta `usuarioModelo.update(datosPersistencia, { where: { id }, fields: ['nombre', 'correo'] })`, garantizando a nivel ORM que ninguna otra columna pueda modificarse incluso si fallaran las capas superiores.
- **Autenticación Bearer y Contrato OpenAPI (`AutenticacionBearer.js`, `Swagger.js` y `app.js`):** `POST /6A/v2/usuario` emite un token Bearer firmado con HMAC-SHA256 (`node:crypto`) al autenticarse correctamente, exigido por `requerirTokenBearer` en `PUT /usuarios/perfil` (y su alias `PUT /6A/v2/usuarios/perfil`), respondiendo `401 Unauthorized` si el token falta o es inválido. El contrato OpenAPI documenta `bearerAuth` y el esquema `ActualizarUsuario` con `additionalProperties: false`.

| Ruta | Método | Módulo / Middleware | Comportamiento esperado |
| :--- | :--- | :--- | :--- |
| `/6A/v2/usuario` | `POST` | `limitarPeticiones`, `controlarVelocidad`, `AdapEntrada_UsuarioWeb.autenticaV2` | Valida con `EsquemaAutenticacionUsuario` (`strictObject`), empaqueta con `MapeoUsuario.empaquetaDTO` y retorna `200` con token Bearer o `403`/`400`. |
| `/usuarios/perfil` y `/6A/v2/usuarios/perfil` | `PUT` | `requerirTokenBearer`, `AdapEntrada_UsuarioWeb.actualizarPerfil` | Exige Bearer (`401`); valida `nombre` y `correo` con `z.strictObject` (`400` si hay extras o errores); actualiza con `fields: ['nombre', 'correo']` (`200`). |
| `/6A/usuario/validar` | `POST` | `AdapEntrada_UsuarioWeb.validarEsquema` | Valida estructura estricta de `EsquemaUsuario` (`nombre`, `correo`) devolviendo `200 OK` o `400` con `detalles`. |
| `/openapi.json` y `/api-docs/` | `GET` | `Swagger.js` | Publica el contrato OpenAPI 3.0.3 con `additionalProperties: false` y esquema `bearerAuth`. |

---

## 2. Contrato OpenAPI 3.0.3 (`additionalProperties: false`) y Swagger UI

OpenAPI documenta las políticas de seguridad del contrato y Zod las ejecuta en tiempo de ejecución. El esquema `ActualizarUsuario` declara explícitamente `additionalProperties: false` y `required: [nombre, correo]`, junto con el esquema de seguridad `bearerAuth`.

**Figura 1. Contrato OpenAPI 3.0.3 en `/openapi.json` mostrando `ActualizarUsuario` (`additionalProperties: false`) y `PUT /usuarios/perfil`**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 1]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Salida JSON en `http://localhost:3000/openapi.json` evidenciando el esquema `ActualizarUsuario` con `additionalProperties: false`, los campos obligatorios `nombre` y `correo`, y la ruta `PUT /usuarios/perfil`.*

**Figura 2. Interfaz Swagger UI (`/api-docs/`) con el endpoint `PUT /usuarios/perfil` y esquema `bearerAuth`**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 2]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Visualización interactiva en `http://localhost:3000/api-docs/` mostrando el botón `Authorize` (Bearer), el endpoint `PUT /usuarios/perfil`, su cuerpo JSON requerido y los códigos de respuesta `200`, `400`, `401`, `404` y `500`.*

---

## 3. Validación estricta con Zod 4 (`z.strictObject`) y mitigación de Asignación Masiva

Se verificó en Postman el flujo completo: obtención del token Bearer en `POST /6A/v2/usuario`, actualización válida de perfil y rechazo inmediato ante intentos de asignación masiva (`rol: "ADMINISTRADOR"`), datos inválidos, campos obligatorios ausentes o falta de autenticación.

**Figura 3. Autenticación en `POST /6A/v2/usuario` y obtención del token Bearer (HTTP 200 OK)**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 3]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Petición `POST http://localhost:3000/6A/v2/usuario` con credenciales válidas (`juan` / `perez1`) devolviendo `autenticado: true` y el `token` Bearer.*

**Figura 4. Actualización válida de perfil en `PUT /usuarios/perfil` con token Bearer (HTTP 200 OK)**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 4]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Respuesta `200 OK` con `nombre` y `correo` válidos; el Mapper de Respuesta retorna únicamente `id`, `nombre`, `correo` y `tipo`, excluyendo `contrasena`.*

**Figura 5. Bloqueo de Asignación Masiva en `PUT /usuarios/perfil` al inyectar campo `rol` (HTTP 400 Bad Request)**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 5]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*El esquema `z.strictObject()` rechaza la petición con `400 Bad Request` al detectar la clave no reconocida `"rol": "ADMINISTRADOR"`, evitando que alcance el caso de uso o el ORM.*

**Figura 6. Validación de formato inválido / campo obligatorio faltante (HTTP 400) y petición sin token Bearer (HTTP 401)**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 6]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Evidencia de rechazo `400 Bad Request` ante correo mal formado o faltante, y rechazo `401 Unauthorized` cuando se omite la cabecera `Authorization: Bearer <token>`.*

---

## 4. Defensa en Profundidad, Matriz de Pruebas y Persistencia Restringida

Para garantizar seguridad por capas, el sistema aplica tres controles independientes que se refuerzan mutuamente:

| Capa de Defensa | Mecanismo aplicado | Archivo | Protección que aporta |
| :--- | :--- | :--- | :--- |
| **Shield 3 (Frontera)** | `z.strictObject()` + `safeParse()` | `esquemaUsuario.js` | Rechaza tipos inválidos, longitudes fuera de rango y cualquier propiedad extra antes de entrar al sistema. |
| **Shield 2 (Mapeo y DTO)** | `MapeoUsuario` + `Object.freeze()` | `MapeoUsuario.js`, `DtoActualizarPerfilUsuario.js` | Permite solo una *allowlist* explícita desde `valida.data`, impide mutaciones en memoria y oculta `contrasena` en respuestas. |
| **Shield 1 (Persistencia)** | Sequelize `{ fields: ['nombre', 'correo'] }` | `AdapSalida_PostresqlOrm.js` | Restringe el `UPDATE` SQL exclusivamente a las columnas `nombre` y `correo`. |

### Matriz de Pruebas Verificada (`PUT /usuarios/perfil`)

| # | Caso de prueba | Entrada / Cabecera | Código esperado | Código obtenido | Resultado |
| :--- | :--- | :--- | :---: | :---: | :---: |
| 1 | Nombre y correo válidos | Bearer válido + `{ nombre: "juan", correo: "juan@utmachala.edu.ec" }` | `200 OK` | `200 OK` | Aprobado |
| 2 | Correo inválido / nombre corto | Bearer válido + `{ nombre: "ju", correo: "correo-no-valido" }` | `400 Bad Request` | `400 Bad Request` | Aprobado |
| 3 | Campo `'rol'` inyectado | Bearer válido + `{ nombre: "juan", correo: "juan@utmachala.edu.ec", rol: "ADMINISTRADOR" }` | `400 Bad Request` | `400 Bad Request` | Aprobado |
| 4 | Falta campo obligatorio | Bearer válido + `{ nombre: "juan" }` | `400 Bad Request` | `400 Bad Request` | Aprobado |
| 5 | Sin Token (Bearer) | Sin cabecera `Authorization` | `401 Unauthorized` | `401 Unauthorized` | Aprobado |

**Figura 7. Ejecución del script automatizado `prueba-esquema-mapeo.js` (Zod, `Object.freeze`, Mappers y Matriz HTTP)**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 7]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Salida de `node ./servidor/prueba-esquema-mapeo.js` confirmando inmutabilidad del DTO (`Object.isFrozen`), los 3 Mappers, los 5 casos de la matriz HTTP contra `http://localhost:3000` y el contrato `/openapi.json`.*

**Figura 8. Logs del contenedor (`docker compose logs`) verificando trazabilidad y `UPDATE` restringido en PostgreSQL**

> **[ESPACIO EN BLANCO PARA CAPTURA DE EVIDENCIA — FIGURA 8]**
>
> &nbsp;
>
> &nbsp;
>
> &nbsp;

*Logs del servidor mostrando el flujo hexagonal (`ADAPTADOR ENTRADA`, `CASO DE USO LECTURA USUARIO`, `ADAPTADOR SALIDA DE POSTGRES LEER`, `ACTUALIZAR_PERFIL_USUARIO`) y la sentencia SQL `UPDATE "usuario" SET "nombre"=$1,"correo"=$2 WHERE "id" = $3`.*

---

## 5. Separación de responsabilidades, Arquitectura Hexagonal y Reflexión

Cada componente se ubicó estrictamente en su capa correspondiente para preservar la inversión de dependencias:

| Componente | Capa | Responsabilidad técnica |
| :--- | :--- | :--- |
| `servidor/src/infraestructura/validacion/esquemaUsuario.js` | Infraestructura | Define contratos estrictos con Zod 4 (`z.strictObject()`) para validación en frontera. |
| `servidor/src/aplicacion/dto/DtoActualizarPerfilUsuario.js` | Aplicación | Encapsula únicamente `{ nombre, correo }` en un DTO inmutable mediante `Object.freeze()`. |
| `servidor/src/infraestructura/mapeo/MapeoUsuario.js` | Infraestructura | Traduce datos entre frontera (`valida.data` → DTO), persistencia (`DTO` → columnas permitidas) y respuesta (`Entidad` → JSON limpio). |
| `servidor/src/infraestructura/middleware/AutenticacionBearer.js` | Infraestructura | Genera y verifica tokens Bearer HMAC-SHA256, bloqueando accesos sin credenciales con `401`. |
| `servidor/src/aplicacion/caso_uso/escritura/CasoUso_UsuarioEscritura.js` | Aplicación (Núcleo) | Orquesta `actualizarPerfil(id, dtoPerfil)` desconociendo Express, Zod y Sequelize. |
| `servidor/src/infraestructura/adaptadores/salida/AdapSalida_PostresqlOrm.js` | Infraestructura | Persiste los cambios restringiendo columnas mediante `fields: ['nombre', 'correo']` y registrando auditoría/outbox. |

### Reflexión: ¿Si ya validamos con Zod, por qué necesitamos el mapeo (DTO)?

Porque **el formato, la transferencia entre capas y los permisos de persistencia son responsabilidades distintas**:
1. **Zod** valida la sintaxis, tipos y estructura del mensaje HTTP en la frontera de entrada, pero pertenece a la capa de infraestructura.
2. **El Mapper y el DTO inmutable (`Object.freeze`)** desacoplan el núcleo de negocio del protocolo HTTP, garantizan que solo una lista permitida explícita cruce hacia los casos de uso sin poder mutarse accidentalmente, y evitan exponer campos sensibles (como `contrasena`) al serializar respuestas.
3. **La persistencia restringida (`fields`)** actúa como última línea de defensa en la base de datos. Si mañana se cambia Zod por otra librería o se agrega un nuevo adaptador de entrada (CLI, cola de mensajes o GraphQL), el DTO y el ORM siguen protegiendo la integridad del sistema.

---

## 6. Código fuente relevante implementado

### `servidor/src/infraestructura/validacion/esquemaUsuario.js`

```javascript
import { z } from "zod";

export const EsquemaUsuario = z.strictObject({
    nombre: z.string({ error: "El nombre es obligatorio y debe ser texto" })
        .trim()
        .min(3, "El nombre debe tener al menos 3 caracteres")
        .max(100, "El nombre es demasiado largo"),

    correo: z.string({ error: "El correo es obligatorio y debe ser texto" })
        .trim()
        .max(150, "El correo es demasiado largo")
        .pipe(z.email("El correo electrónico no es válido"))
});

export const EsquemaActualizarPerfilUsuario = EsquemaUsuario;

export const EsquemaAutenticacionUsuario = z.strictObject({
    nombre: z.string({ error: "El nombre es obligatorio y debe ser texto" })
        .trim()
        .min(3, "El nombre debe tener al menos 3 caracteres")
        .max(100, "El nombre es demasiado largo"),

    contrasena: z.string({ error: "La contraseña es obligatoria y debe ser texto" })
        .min(1, "La contraseña no puede estar vacía")
        .max(100, "La contraseña es demasiado larga")
});
```

### `servidor/src/aplicacion/dto/DtoActualizarPerfilUsuario.js`

```javascript
export class DtoActualizarPerfilUsuario {
    constructor({ nombre, correo }) {
        this.nombre = nombre;
        this.correo = correo;
        Object.freeze(this);
    }
}
```

### `servidor/src/infraestructura/mapeo/MapeoUsuario.js`

```javascript
import { DtoUsuario } from "../../aplicacion/dto/DtoUsuario.js";
import { DtoActualizarPerfilUsuario } from "../../aplicacion/dto/DtoActualizarPerfilUsuario.js";
import { DtoRespuestaUsuarioV2 } from "../../aplicacion/dto/DtoRespuestaUsuarioV2.js";

export class MapeoUsuario {
    // 1. Mapper de Entrada (allowlist explicita desde valida.data)
    static empaquetaDTO(usuarioOObjeto, contrasena = null, requestId = null) {
        let nombre, clave, uuid;
        if (usuarioOObjeto && typeof usuarioOObjeto === "object") {
            nombre = usuarioOObjeto.nombre;
            clave = usuarioOObjeto.contrasena;
            uuid = contrasena ?? requestId ?? null;
        } else {
            nombre = usuarioOObjeto;
            clave = contrasena;
            uuid = requestId ?? null;
        }
        return new DtoUsuario(
            nombre, clave, false, "Machala", "099854213",
            null, null, null, null, null, null, null, null, uuid
        );
    }

    static aDtoActualizarPerfil(datosValidados) {
        return new DtoActualizarPerfilUsuario({
            nombre: datosValidados.nombre,
            correo: datosValidados.correo
        });
    }

    // 2. Mapper a Persistencia
    static aPersistenciaPerfil(dtoPerfil) {
        return Object.freeze({
            nombre: dtoPerfil.nombre,
            correo: dtoPerfil.correo
        });
    }

    // 3. Mapper de Respuesta (excluye contrasena)
    static empaquetaDTORespuesta(dto, token = null) {
        return new DtoRespuestaUsuarioV2(dto, token);
    }

    static aRespuestaPerfil(entidad) {
        return Object.freeze({
            id: entidad.id,
            nombre: entidad.nombre,
            correo: entidad.correo ?? null,
            tipo: entidad.tipo
        });
    }
}
```

### `servidor/src/infraestructura/adaptadores/salida/AdapSalida_PostresqlOrm.js` (fragmento de persistencia restringida)

```javascript
async actualizarPerfilUsuario(id, dtoPerfil) {
    registrarLogAuditoria({ evento: "ACTUALIZAR_PERFIL_USUARIO", id });
    const existente = await usuarioModelo.findByPk(id);
    if (existente == null) return null;

    // Shield 2 (Mapper a Persistencia) + Shield 1 (fields restringidos en Sequelize)
    const datosPersistencia = MapeoUsuario.aPersistenciaPerfil(dtoPerfil);
    await usuarioModelo.update(datosPersistencia, {
        where: { id },
        fields: ["nombre", "correo"]
    });

    await outboxModelo.create({
        tipo: "PERFIL_ACTUALIZADO_AUDITORIA",
        playload: { id, campos: ["nombre", "correo"] },
        publicado: false
    }).catch(e => console.error(e));

    const actualizado = await usuarioModelo.findByPk(id);
    return Usuario.crearUsuarioDominio(actualizado.get({ plain: true }));
}
```

---

## 7. Conclusiones

La práctica permitió implementar una defensa en profundidad completa contra asignación masiva y exposición de datos sensibles en **ProgramacionWeb** sin alterar el principio de inversión de dependencias de la arquitectura hexagonal.

La combinación de esquemas estrictos con Zod 4 (`z.strictObject()`), reempaquetado explícito mediante `MapeoUsuario` hacia DTOs inmutables (`Object.freeze()`), restricción de columnas en Sequelize (`fields: ['nombre', 'correo']`) y documentación sincronizada en OpenAPI 3.0.3 (`additionalProperties: false`) quedó verificada de extremo a extremo contra PostgreSQL tanto de forma automatizada como en cada escenario de la matriz de pruebas (`200`, `400` y `401`).
