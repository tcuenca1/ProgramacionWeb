import { PuertoEntradaUsuarioWeb } from "../../../aplicacion/puerto/entrada/PuertoEntradaUsuarioWeb.js";
import { DtoUsuario } from "../../../aplicacion/dto/DtoUsuario.js";
import {
    EsquemaUsuario,
    EsquemaActualizarPerfilUsuario,
    EsquemaAutenticacionUsuario,
    EsquemaCrearUsuario
} from "../../validacion/esquemaUsuario.js";
import { MapeoUsuario } from "../../mapeo/MapeoUsuario.js";
import { generarTokenBearer } from "../../middleware/AutenticacionBearer.js";

export class AdapEntrada_UsuarioWeb extends PuertoEntradaUsuarioWeb {
    constructor(casoUso, casoUsoEscritura = null) {
        super();
        this.casoUso = casoUso;
        this.casoUsoEscritura = casoUsoEscritura;
    }

    dtoDesdeCuerpo(body) {
        return new DtoUsuario(
            body.nombre, body.contrasena, false, body.ciudad, body.telefono, body.tipo,
            body.nivelAcceso, body.departamento, body.turno, body.codigoEmpleado,
            body.motivoVisita, body.fechaExpiracion, body.correo ?? null
        );
    }

    async autentica(req, res, dto) {
        try {
            console.log(JSON.stringify({
                evento: "ADAPTADOR ENTRADA",
                idProceso: req.requestId
            }));
            const dtoUsuario = dto ?? new DtoUsuario(
                req.query.usu, req.query.cont, false, req.query.ciudad ?? 'Machala', req.query.tel ?? '099854213',
                null, null, null, null, null, null, null, null, req.requestId
            );
            const resultado = await this.casoUso.validarUsuario(dtoUsuario);
            return res.status(200).json({
                mensaje: "respuesta",
                usuario: resultado.getNombre(),
                esvalido: resultado.getValido()
            });
        } catch (error) {
            return res.status(200).json({ error: "ERROR_INTERNO", mensaje: error.message });
        }
    }

    async autenticaV2(req, res, dto) {
        try {
            console.log(JSON.stringify({
                evento: "ADAPTADOR ENTRADA",
                idProceso: req.requestId
            }));
            const valida = EsquemaAutenticacionUsuario.safeParse(req.body);
            if (!valida.success) {
                return res.status(400).json({
                    error: "DATOS_INCORRECTOS",
                    mensaje: "Los parámetros enviados no cumplen la validación",
                    detalles: valida.error.issues.map((issue) => ({
                        campo: issue.path.join(".") || "cuerpo",
                        mensaje: issue.message
                    }))
                });
            }
            // Mapeo explicito desde valida.data (nunca desde req.body) antes de invocar el caso de uso
            const mapUsuario = new MapeoUsuario();
            const empa = dto ?? mapUsuario.empaquetaDTO(valida.data.nombre, valida.data.contrasena, req.requestId);
            const resultado = await this.casoUso.validarUsuario(empa);
            const token = resultado.getValido()
                ? generarTokenBearer({ id: resultado.getId(), nombre: resultado.getNombre() })
                : null;
            const respuesta = mapUsuario.empaquetaDTORespuesta(resultado, token);
            return res.status(resultado.getValido() ? 200 : 403).json(respuesta);
        } catch (e) {
            return res.status(500).json({
                error: "ERROR_INTERNO",
                mensaje: "No se pudo procesar la solicitud"
            });
        }
    }

    async actualizarPerfil(req, res) {
        try {
            console.log(JSON.stringify({
                evento: "ADAPTADOR ENTRADA ACTUALIZAR PERFIL",
                idProceso: req.requestId
            }));
            // Shield 3: Escaneo estricto con Zod (z.strictObject rechaza campos extra)
            const valida = EsquemaActualizarPerfilUsuario.safeParse(req.body);
            if (!valida.success) {
                return res.status(400).json({
                    error: "DATOS_INCORRECTOS",
                    mensaje: "Los parámetros para actualizar perfil no cumplen la validación",
                    detalles: valida.error.issues.map((issue) => ({
                        campo: issue.path.join(".") || "cuerpo",
                        mensaje: issue.message
                    }))
                });
            }

            // Shield 2: Mapper de Entrada -> DTO inmutable (Object.freeze) desde valida.data
            const mapUsuario = new MapeoUsuario();
            const dtoPerfil = mapUsuario.aDtoActualizarPerfil(valida.data);

            // Nucleo hexagonal: Caso de Uso -> Puerto de Salida -> Adaptador ORM (Shield 1: fields)
            const actualizado = await this.casoUsoEscritura.actualizarPerfil(
                req.usuarioAutenticado.id,
                dtoPerfil
            );
            if (!actualizado) {
                return res.status(404).json({
                    error: "NO_ENCONTRADO",
                    mensaje: "Usuario no encontrado"
                });
            }

            // Mapper de Respuesta: excluye contrasena y atributos internos sensibles
            const respuesta = mapUsuario.aRespuestaPerfil(actualizado);
            return res.status(200).json({
                mensaje: "Perfil actualizado correctamente",
                usuario: respuesta
            });
        } catch (error) {
            return res.status(500).json({
                error: "ERROR_INTERNO",
                mensaje: "No se pudo actualizar el perfil"
            });
        }
    }

    async validarEsquema(req, res) {
        try {
            console.log(JSON.stringify({
                evento: "ADAPTADOR ENTRADA",
                idProceso: req.requestId
            }));
            const valida = EsquemaUsuario.safeParse(req.body);
            if (valida.success) {
                return res.status(200).json({
                    resultado: "OK",
                    datos: valida.data
                });
            } else {
                return res.status(400).json({
                    resultado: "ERROR",
                    detalles: valida.error.issues.map((issue) => ({
                        campo: issue.path.join(".") || "cuerpo",
                        mensaje: issue.message
                    }))
                });
            }
        } catch (error) {
            return res.status(500).json({
                resultado: "ERROR",
                mensaje: error.message
            });
        }
    }

    async listar(req, res) {
        try {
            return res.status(200).json(await this.casoUso.listarUsuarios());
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }

    async crear(req, res) {
        try {
            const valida = EsquemaCrearUsuario.safeParse(req.body);
            if (!valida.success) {
                return res.status(400).json({
                    error: "DATOS_INCORRECTOS",
                    mensaje: "Los parámetros para crear usuario no son válidos",
                    detalles: valida.error.issues.map((issue) => ({
                        campo: issue.path.join(".") || "cuerpo",
                        mensaje: issue.message
                    }))
                });
            }
            const creado = await this.casoUsoEscritura.crearUsuario(this.dtoDesdeCuerpo(valida.data));
            return res.status(201).json(creado);
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }

    async actualizar(req, res) {
        try {
            const actualizado = await this.casoUsoEscritura.actualizarUsuario(req.params.id, this.dtoDesdeCuerpo(req.body));
            if (!actualizado) {
                return res.status(404).json({ error: "Usuario no encontrado" });
            }
            return res.status(200).json(actualizado);
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }

    async actualizarParcial(req, res) {
        try {
            const actualizado = await this.casoUsoEscritura.actualizarUsuario(req.params.id, req.body);
            if (!actualizado) {
                return res.status(404).json({ error: "Usuario no encontrado" });
            }
            return res.status(200).json(actualizado);
        } catch (error) {
            return res.status(400).json({ error: error.message });
        }
    }

    async eliminar(req, res) {
        try {
            const eliminado = await this.casoUsoEscritura.eliminarUsuario(req.params.id);
            if (!eliminado) {
                return res.status(404).json({ error: "Usuario no encontrado" });
            }
            return res.status(200).json({ message: "Usuario eliminado correctamente", id: req.params.id });
        } catch (error) {
            return res.status(500).json({ error: error.message });
        }
    }
}
