import express from 'express';
import cors from 'cors';
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { DtoUsuario } from './aplicacion/dto/DtoUsuario.js';
import { CasoUso_Mensaje } from './aplicacion/caso_uso/CasoUso_Mensaje.js';
import { AdapEntrada_PeticionWeb } from './infraestructura/adaptadores/entrada/AdapEntrada_PeticionWeb.js';
import { AdapSalida_SerializacionBinaria } from './infraestructura/adaptadores/salida/AdapSalida_SerializacionBinaria.js';
import { contenedorUsuario, contenedorUsuarioOdm } from './contenedor/ContenedorUsuario.js';
import { ormPostgres } from './infraestructura/base_dato/OrmPostgresql.js';
import { sembrarUsuarioInicial } from './infraestructura/base_dato/seedPostgres.js';
import { odmMongo } from './infraestructura/base_dato/OdmMongo.js';
import { registrarLogAuditoria } from './infraestructura/util/logger.js';
// Comentar solo si no se usan en otra parte de app.js:
// import swaggerUi from "swagger-ui-express";
// import YAML from "yaml";
// import { readFileSync } from "node:fs";
import { obsolescenciaV1 } from './infraestructura/middleware/Obsolescencia.js';
import { configurarSwagger } from './infraestructura/doc/Swagger.js';
import { configurarHealthCheck } from './infraestructura/monitoreo/HealthCheck.js';
import { middlewareMetricas, configurarMetricas } from './infraestructura/monitoreo/Metricas.js';
import { limitarPeticiones, controlarVelocidad } from './infraestructura/middleware/ProteccionApi.js';
import { requerirTokenBearer } from './infraestructura/middleware/AutenticacionBearer.js';

const app = express();
const msj = new CasoUso_Mensaje();
const adapEntrada = new AdapEntrada_PeticionWeb(msj);
app.use(middlewareMetricas);

app.use((req, res, next) => {
    req.requestId = randomUUID();
    const inicio = performance.now();
    res.setHeader("X-Request-ID", req.requestId);

    registrarLogAuditoria({
        evento: "PETICION_RECIBIDA",
        requestId: req.requestId,
        metodo: req.method,
        ruta: req.path,
        tiempo: inicio
    });

    res.on("finish", () => {
        registrarLogAuditoria({
            evento: "PETICION_FINALIZADA",
            requestId: req.requestId,
            metodo: req.method,
            ruta: req.path,
            estado: res.statusCode,
            tiempoRespuesta: Math.round(performance.now() - inicio)
        });
    });

    next();
});

app.use(cors());
app.use(express.json());

// Bloque anterior reemplazado por generacion dinamica (se conserva openapi.yaml como respaldo):
// const rutaContrato = new URL(
//     "./infraestructura/doc/openapi.yaml",
//     import.meta.url
// );
// const contrato = YAML.parse(
//     readFileSync(rutaContrato, "utf8")
// );
// app.get("/openapi.json", (req, res) => {
//     res.json(contrato);
// });
// app.use(
//     "/api-docs",
//     swaggerUi.serve,
//     swaggerUi.setup(null, {
//         swaggerOptions: {
//             url: "/openapi.json"
//         }
//     })
// );

configurarSwagger(app);
configurarHealthCheck(app, ormPostgres);
configurarMetricas(app);

app.get('/', (req, res) => {
    res.json({ message: 'Bienvenido al servidor backend de ProgramacionWeb' });
});

app.get('/api/hola', (req, res) => {
    res.json({ message: 'Hola desde el servidor con Docker' });
});

app.get('/6A/mensaje', (req, res) => {
    adapEntrada.leerMensaje(req, res);
});

app.get('/6A/mensaje-bloqueante', (req, res) => {
    let c = Date.now();
    while (Date.now() - c < 10000) {}
    adapEntrada.leerMensaje(req, res);
});

app.get('/6A/mensaje-no-bloqueante', async (req, res) => {
    await new Promise((promise) => {
        setTimeout(promise, 10000);
        adapEntrada.leerMensaje(req, res);
    });
});

/**
 * @openapi
 * /6A/usuario:
 *   get:
 *     deprecated: true
 *     summary: Autenticar usuario (v1 obsoleto)
 *     tags:
 *       - Usuarios
 *     parameters:
 *       - name: usu
 *         in: query
 *         required: true
 *         description: Nombre de usuario
 *         schema:
 *           type: string
 *         example: estudiante
 *       - name: cont
 *         in: query
 *         required: true
 *         description: Contrasena del usuario
 *         schema:
 *           type: string
 *           format: password
 *     responses:
 *       200:
 *         description: Resultado de la autenticacion o error heredado
 */
app.get('/6A/usuario', obsolescenciaV1, (req, res) => {
    const usu = req.query.usu;
    const cont = req.query.cont;
    const dtoUsuario = new DtoUsuario(usu, cont, false, 'Machala', '099854213');
    dtoUsuario.setUUID(req.requestId);
    return contenedorUsuario.adap.autentica(req, res, dtoUsuario);
});

/**
 * @openapi
 * /6A/v2/usuario:
 *   post:
 *     summary: Autenticar usuario V2
 *     tags:
 *       - Usuarios
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             required: [nombre, contrasena]
 *             properties:
 *               nombre:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 100
 *                 example: juan
 *               contrasena:
 *                 type: string
 *                 format: password
 *                 example: perez1
 *     responses:
 *       200:
 *         description: Usuario autenticado (incluye token Bearer)
 *       400:
 *         description: Datos incorrectos o campos extra no permitidos
 *       403:
 *         description: Credenciales invalidas
 *       429:
 *         description: Demasiadas peticiones
 *       500:
 *         description: Error interno
 */
app.post('/6A/v2/usuario', limitarPeticiones, controlarVelocidad, async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        return await contenedorUsuario.adap.autenticaV2(req, res);
    } catch (error) {
        next(error);
    }
});

/**
 * @openapi
 * /usuarios/perfil:
 *   put:
 *     summary: Actualizar perfil de usuario autenticado (Esquema estricto + DTO inmutable + Persistencia restringida)
 *     tags:
 *       - Usuarios
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ActualizarUsuario'
 *     responses:
 *       200:
 *         description: Perfil actualizado correctamente
 *       400:
 *         description: Datos invalidos, campo obligatorio faltante o atributo extra inyectado (asignacion masiva bloqueada)
 *       401:
 *         description: Token Bearer ausente o invalido
 *       404:
 *         description: Usuario no encontrado
 *       500:
 *         description: Error interno
 */
app.put('/usuarios/perfil', requerirTokenBearer, async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        return await contenedorUsuario.adap.actualizarPerfil(req, res);
    } catch (error) {
        next(error);
    }
});

app.put('/6A/v2/usuarios/perfil', requerirTokenBearer, async (req, res, next) => {
    try {
        res.setHeader('Cache-Control', 'no-store');
        return await contenedorUsuario.adap.actualizarPerfil(req, res);
    } catch (error) {
        next(error);
    }
});

app.post('/6A/usuario/validar', async (req, res, next) => {
    try {
        return await contenedorUsuario.adap.validarEsquema(req, res);
    } catch (error) {
        next(error);
    }
});

app.get('/6A/orm/usuarios', async (req, res) => {
    await contenedorUsuario.adap.listar(req, res);
});

app.post('/6A/orm/usuarios', async (req, res) => {
    await contenedorUsuario.adap.crear(req, res);
});

app.put('/6A/orm/usuarios/:id', async (req, res) => {
    await contenedorUsuario.adap.actualizar(req, res);
});

app.get('/6A/odm/usuarios', async (req, res) => {
    await contenedorUsuarioOdm.adap.listar(req, res);
});

app.post('/6A/odm/usuarios', async (req, res) => {
    await contenedorUsuarioOdm.adap.crear(req, res);
});

app.put('/6A/odm/usuarios/:id', async (req, res) => {
    await contenedorUsuarioOdm.adap.actualizar(req, res);
});

app.get('/6A/usuario-binario', async (req, res) => {
    const usu = req.query.usu ?? 'juan';
    const cont = req.query.cont ?? 'perez';
    const dtoUsuario = new DtoUsuario(usu, cont, true, 'Machala', '0961863035');
    
    const adapBinario = new AdapSalida_SerializacionBinaria();
    const resultadoBinario = adapBinario.serializarYDeserializar(dtoUsuario);

    res.json({
        mensaje: "Serialización y Deserialización Binaria con V8 exitosa",
        ...resultadoBinario
    });
});

app.use((err, req, res, next) => {
    console.error('Error no controlado:', err.message);
    if (res.headersSent) {
        return next(err);
    }
    res.status(err.status || 500).json({
        error: 'ERROR_INTERNO',
        mensaje: 'No se pudo procesar la solicitud'
    });
});

try {
    await ormPostgres.authenticate();
    console.log('Conexión ORM (Sequelize) a PostgreSQL establecida');
    await ormPostgres.sync();
    console.log('Modelos sincronizados con PostgreSQL (tabla auditoria_evento lista)');
    await sembrarUsuarioInicial();
} catch (error) {
    console.error('No se pudo conectar a PostgreSQL con el ORM:', error.message);
}

try {
    await odmMongo.asPromise();
    console.log('Conexión ODM (Mongoose) a MongoDB establecida');
} catch (error) {
    console.error('No se pudo conectar a MongoDB con el ODM:', error.message);
}

app.listen(3000, () => {
    console.log('Servidor corriendo en puerto 3000');
});
