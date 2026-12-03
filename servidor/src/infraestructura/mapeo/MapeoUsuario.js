import { DtoUsuario } from "../../aplicacion/dto/DtoUsuario.js";
import { DtoActualizarPerfilUsuario } from "../../aplicacion/dto/DtoActualizarPerfilUsuario.js";
import { DtoRespuestaUsuarioV2 } from "../../aplicacion/dto/DtoRespuestaUsuarioV2.js";

export class MapeoUsuario {
    // 1. Mapper de Entrada: empaqueta DTO desde datos ya validados por Zod (allowlist explicita)
    static empaquetaDTO(usuarioOObjeto, contrasena = null, requestId = null) {
        let nombre;
        let clave;
        let uuid;

        if (usuarioOObjeto && typeof usuarioOObjeto === "object") {
            nombre = usuarioOObjeto.nombre;
            clave = usuarioOObjeto.contrasena;
            uuid = contrasena ?? requestId ?? null;
        } else {
            nombre = usuarioOObjeto;
            clave = contrasena;
            uuid = requestId ?? null;
        }

        const dto = new DtoUsuario(
            nombre,
            clave,
            false,
            "Machala",
            "099854213",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            uuid
        );
        return dto;
    }

    static aDtoActualizarPerfil(datosValidados) {
        return new DtoActualizarPerfilUsuario({
            nombre: datosValidados.nombre,
            correo: datosValidados.correo
        });
    }

    // 2. Mapper a Persistencia: allowlist explicita de columnas permitidas para el ORM
    static aPersistenciaPerfil(dtoPerfil) {
        return Object.freeze({
            nombre: dtoPerfil.nombre,
            correo: dtoPerfil.correo
        });
    }

    // 3. Mapper de Respuesta: excluye contrasena e id interno sensible
    static empaquetaDTORespuesta(dto, token = null) {
        return new DtoRespuestaUsuarioV2(dto, token);
    }

    static aRespuestaPerfil(entidad) {
        return Object.freeze({
            nombre: entidad.nombre,
            correo: entidad.correo ?? null,
            tipo: entidad.tipo
        });
    }

    // Metodos de instancia para compatibilidad con invocacion orientada a objetos
    empaquetaDTO(usuarioOObjeto, contrasena = null, requestId = null) {
        return MapeoUsuario.empaquetaDTO(usuarioOObjeto, contrasena, requestId);
    }

    aDtoActualizarPerfil(datosValidados) {
        return MapeoUsuario.aDtoActualizarPerfil(datosValidados);
    }

    aPersistenciaPerfil(dtoPerfil) {
        return MapeoUsuario.aPersistenciaPerfil(dtoPerfil);
    }

    empaquetaDTORespuesta(dto, token = null) {
        return MapeoUsuario.empaquetaDTORespuesta(dto, token);
    }

    aRespuestaPerfil(entidad) {
        return MapeoUsuario.aRespuestaPerfil(entidad);
    }
}
