import assert from "node:assert/strict";
import express from "express";
import {
    EsquemaUsuario,
    EsquemaAutenticacionUsuario,
    EsquemaCrearUsuario
} from "./src/infraestructura/validacion/esquemaUsuario.js";
import { MapeoUsuario } from "./src/infraestructura/mapeo/MapeoUsuario.js";
import {
    generarTokenBearer,
    requerirTokenBearer
} from "./src/infraestructura/middleware/AutenticacionBearer.js";
import { CasoUso_UsuarioLectura } from "./src/aplicacion/caso_uso/lectura/CasoUso_UsuarioLectura.js";
import { CasoUso_UsuarioEscritura } from "./src/aplicacion/caso_uso/escritura/CasoUso_UsuarioEscritura.js";
import { AdapEntrada_UsuarioWeb } from "./src/infraestructura/adaptadores/entrada/AdapEntrada_UsuarioWeb.js";
import { configurarSwagger } from "./src/infraestructura/doc/Swagger.js";

const BASE_URL = process.env.API_URL || "http://localhost:3000";
const MODO_LOCAL = process.argv.includes("--local");

async function ejecutarPruebasUnitariasYHexagonales() {
    console.log("=== 1. PRUEBAS DE ESQUEMAS ZOD, DTO INMUTABLE Y MAPPERS ===");

    // 1.1 Zod strictObject: valido
    const ok = EsquemaUsuario.safeParse({
        nombre: "  Terry Cuenca  ",
        correo: "terry@utmachala.edu.ec"
    });
    assert.equal(ok.success, true);
    assert.equal(ok.data.nombre, "Terry Cuenca");
    console.log("  [OK] EsquemaUsuario acepta nombre y correo validos (con trim)");

    // 1.2 Zod strictObject: inyeccion de rol, id y activo (Asignacion Masiva)
    for (const campoExtra of [{ rol: "ADMINISTRADOR" }, { id: 999 }, { activo: true }]) {
        const inyeccion = EsquemaUsuario.safeParse({
            nombre: "Terry Cuenca",
            correo: "terry@utmachala.edu.ec",
            ...campoExtra
        });
        assert.equal(inyeccion.success, false);
    }
    console.log("  [OK] EsquemaUsuario rechaza campos extra 'rol', 'id' y 'activo' (z.strictObject)");

    // 1.3 Zod strictObject: EsquemaCrearUsuario con tipo capitalizado
    const crearOk = EsquemaCrearUsuario.safeParse({
        nombre: "Maria Lopez",
        contrasena: "clave123",
        correo: "maria@utmachala.edu.ec",
        tipo: "Personal"
    });
    assert.equal(crearOk.success, true);
    console.log("  [OK] EsquemaCrearUsuario acepta tipo 'Personal' alineado al caso de uso");

    // 1.4 Mapper de entrada -> DTO inmutable (Object.freeze)
    const mapUsuario = new MapeoUsuario();
    const dtoPerfil = mapUsuario.aDtoActualizarPerfil(ok.data);
    assert.equal(Object.isFrozen(dtoPerfil), true);
    assert.throws(() => {
        dtoPerfil.rol = "ADMINISTRADOR";
    }, TypeError);
    console.log("  [OK] DtoActualizarPerfilUsuario es inmutable (Object.freeze)");

    // 1.5 Mapper a persistencia -> allowlist explicita
    const persistencia = mapUsuario.aPersistenciaPerfil({
        nombre: "Terry Cuenca",
        correo: "terry@utmachala.edu.ec",
        rol: "HACKER",
        id: 999
    });
    assert.deepEqual(Object.keys(persistencia), ["nombre", "correo"]);
    console.log("  [OK] Mapper a Persistencia solo extrae ['nombre', 'correo']");

    // 1.6 Mapper de respuesta -> excluye contrasena e id interno
    const respuesta = mapUsuario.aRespuestaPerfil({
        id: "1",
        nombre: "Terry Cuenca",
        correo: "terry@utmachala.edu.ec",
        tipo: "Administrador",
        contrasena: "secreto_no_exponer"
    });
    assert.equal("contrasena" in respuesta, false);
    assert.equal("id" in respuesta, false);
    assert.equal(Object.isFrozen(respuesta), true);
    console.log("  [OK] Mapper de Respuesta excluye 'contrasena' e 'id' interno y congela el objeto");

    // 1.7 Compatibilidad con comentario de clase (empaquetaDTO antes de validarUsuario)
    const empa = mapUsuario.empaquetaDTO("juan", "perez1", "req-test-1");
    assert.equal(empa.getNombre(), "juan");
    assert.equal(empa.getContrasena(), "perez1");
    assert.equal(empa.getUUID(), "req-test-1");
    console.log("  [OK] MapeoUsuario.empaquetaDTO empaqueta DTO con UUID para CasoUso_UsuarioLectura");
}

async function ejecutarMatrizDePruebasHttp(urlBase, tokenBearer) {
    console.log(`\n=== 2. MATRIZ DE PRUEBAS HTTP (${urlBase}) ===`);

    const casos = [
        {
            nombre: "1) Nombre y correo validos (con Bearer)",
            esperado: 200,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tokenBearer}`
            },
            body: { nombre: "juan", correo: "juan@utmachala.edu.ec" }
        },
        {
            nombre: "2) Correo invalido / nombre corto",
            esperado: 400,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tokenBearer}`
            },
            body: { nombre: "ju", correo: "correo-no-valido" }
        },
        {
            nombre: "3) Campo 'rol' inyectado (Asignacion Masiva)",
            esperado: 400,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tokenBearer}`
            },
            body: { nombre: "juan", correo: "juan@utmachala.edu.ec", rol: "ADMINISTRADOR" }
        },
        {
            nombre: "4) Falta campo obligatorio (sin correo)",
            esperado: 400,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${tokenBearer}`
            },
            body: { nombre: "juan" }
        },
        {
            nombre: "5) Sin Token (Bearer)",
            esperado: 401,
            headers: {
                "Content-Type": "application/json"
            },
            body: { nombre: "juan", correo: "juan@utmachala.edu.ec" }
        },
        {
            nombre: "6) Token Bearer invalido / manipulado",
            esperado: 401,
            headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer token.invalido.firmamanipulada"
            },
            body: { nombre: "juan", correo: "juan@utmachala.edu.ec" }
        }
    ];

    for (const caso of casos) {
        const res = await fetch(`${urlBase}/usuarios/perfil`, {
            method: "PUT",
            headers: caso.headers,
            body: JSON.stringify(caso.body)
        });
        const data = await res.json();
        console.dir({
            prueba: caso.nombre,
            esperado: caso.esperado,
            obtenido: res.status,
            respuesta: data
        }, { depth: null });
        assert.equal(res.status, caso.esperado, `Fallo en ${caso.nombre}`);
        if (caso.esperado === 200) {
            assert.equal("contrasena" in data.usuario, false);
            assert.equal("id" in data.usuario, false);
        }
    }

    // Verificar contrato OpenAPI
    const resOpenApi = await fetch(`${urlBase}/openapi.json`);
    assert.equal(resOpenApi.status, 200);
    const openApi = await resOpenApi.json();
    assert.equal(openApi.components.schemas.ActualizarUsuario.additionalProperties, false);
    assert.deepEqual(openApi.components.schemas.ActualizarUsuario.required, ["nombre", "correo"]);
    assert.equal(openApi.components.securitySchemes.bearerAuth.scheme, "bearer");
    assert.ok(openApi.paths["/usuarios/perfil"]?.put);
    assert.deepEqual(openApi.paths["/usuarios/perfil"].put.security, [{ bearerAuth: [] }]);
    console.log("  [OK] Contrato /openapi.json expone ActualizarUsuario (additionalProperties: false), bearerAuth y PUT /usuarios/perfil");
}

async function ejecutarConServidorLocalMock() {
    const dbMock = new Map([
        [1, { id: "1", nombre: "juan", contrasena: "perez1", tipo: "Administrador", correo: "juan@utmachala.edu.ec" }]
    ]);

    const adaptadorSalidaMock = {
        async leerUsuario(dto) {
            for (const u of dbMock.values()) {
                if (u.nombre === dto.getNombre() && u.contrasena === dto.getContrasena()) {
                    dto.setValido(true);
                    dto.setId(Number(u.id));
                    return dto;
                }
            }
            dto.setValido(false);
            return dto;
        },
        async actualizarPerfilUsuario(id, dtoPerfil) {
            const actual = dbMock.get(Number(id));
            if (!actual) return null;
            const datos = MapeoUsuario.aPersistenciaPerfil(dtoPerfil);
            const actualizado = { ...actual, nombre: datos.nombre, correo: datos.correo };
            dbMock.set(Number(id), actualizado);
            return actualizado;
        }
    };

    const cuLectura = new CasoUso_UsuarioLectura(adaptadorSalidaMock);
    const cuEscritura = new CasoUso_UsuarioEscritura(adaptadorSalidaMock);
    const adapWeb = new AdapEntrada_UsuarioWeb(cuLectura, cuEscritura);

    const app = express();
    app.use(express.json());
    configurarSwagger(app);
    app.post("/6A/v2/usuario", (req, res) => adapWeb.autenticaV2(req, res));
    app.put("/usuarios/perfil", requerirTokenBearer, (req, res) => adapWeb.actualizarPerfil(req, res));

    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
        const { port } = server.address();
        const urlLocal = `http://127.0.0.1:${port}`;

        // Login V2 para obtener token Bearer
        const loginRes = await fetch(`${urlLocal}/6A/v2/usuario`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nombre: "juan", contrasena: "perez1" })
        });
        assert.equal(loginRes.status, 200);
        const loginBody = await loginRes.json();
        assert.equal(loginBody.autenticado, true);
        assert.ok(loginBody.token, "Debe devolver token Bearer");
        console.log("\n  [OK] POST /6A/v2/usuario autentico y emitio token Bearer");

        await ejecutarMatrizDePruebasHttp(urlLocal, loginBody.token);
    } finally {
        server.close();
    }
}

await ejecutarPruebasUnitariasYHexagonales();

if (MODO_LOCAL) {
    await ejecutarConServidorLocalMock();
} else {
    // Modo contra servidor real en ejecucion (Docker Compose en localhost:3000)
    const loginRes = await fetch(`${BASE_URL}/6A/v2/usuario`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: "juan", contrasena: "perez1" })
    });
    const loginBody = await loginRes.json();
    assert.equal(loginRes.status, 200, `Login V2 fallo: ${JSON.stringify(loginBody)}`);
    assert.ok(loginBody.token, "POST /6A/v2/usuario no devolvio token");
    console.log("\n  [OK] Token Bearer obtenido desde POST /6A/v2/usuario");

    await ejecutarMatrizDePruebasHttp(BASE_URL, loginBody.token);
}

console.log("\nTODAS LAS PRUEBAS PASARON EXITOSAMENTE.");
