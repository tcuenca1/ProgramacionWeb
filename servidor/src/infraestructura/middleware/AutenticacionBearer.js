import { createHmac, timingSafeEqual } from "node:crypto";

const SECRETO_TOKEN = process.env.JWT_SECRET || "clave-desarrollo-programacion-web-6A";
const DURACION_SEGUNDOS = 3600;

function base64UrlEncode(texto) {
    return Buffer.from(texto, "utf8").toString("base64url");
}

function base64UrlDecode(texto) {
    return Buffer.from(texto, "base64url").toString("utf8");
}

function firmar(contenido) {
    return createHmac("sha256", SECRETO_TOKEN)
        .update(contenido)
        .digest("base64url");
}

export function generarTokenBearer({ id, nombre }) {
    const cabecera = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const ahora = Math.floor(Date.now() / 1000);
    const carga = base64UrlEncode(JSON.stringify({
        sub: id,
        nombre,
        iat: ahora,
        exp: ahora + DURACION_SEGUNDOS
    }));
    const firma = firmar(`${cabecera}.${carga}`);
    return `${cabecera}.${carga}.${firma}`;
}

export function verificarTokenBearer(token) {
    const partes = token.split(".");
    if (partes.length !== 3) return null;

    const [cabecera, carga, firmaRecibida] = partes;
    const firmaEsperada = firmar(`${cabecera}.${carga}`);

    const bufRecibida = Buffer.from(firmaRecibida, "utf8");
    const bufEsperada = Buffer.from(firmaEsperada, "utf8");
    if (bufRecibida.length !== bufEsperada.length || !timingSafeEqual(bufRecibida, bufEsperada)) {
        return null;
    }

    const meta = JSON.parse(base64UrlDecode(cabecera));
    if (meta.alg !== "HS256" || meta.typ !== "JWT") {
        return null;
    }

    const datos = JSON.parse(base64UrlDecode(carga));
    if (datos.sub === undefined || datos.sub === null || !datos.exp || datos.exp <= Math.floor(Date.now() / 1000)) {
        return null;
    }

    return {
        id: datos.sub,
        nombre: datos.nombre
    };
}

export function requerirTokenBearer(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "NO_AUTORIZADO",
            mensaje: "Se requiere un token de autenticacion Bearer"
        });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({
            error: "NO_AUTORIZADO",
            mensaje: "Token Bearer vacio"
        });
    }

    try {
        const usuario = verificarTokenBearer(token);
        if (!usuario) {
            return res.status(401).json({
                error: "TOKEN_INVALIDO",
                mensaje: "El token Bearer es invalido o ha expirado"
            });
        }
        req.usuarioAutenticado = usuario;
        return next();
    } catch {
        return res.status(401).json({
            error: "TOKEN_INVALIDO",
            mensaje: "No se pudo validar el token Bearer"
        });
    }
}
