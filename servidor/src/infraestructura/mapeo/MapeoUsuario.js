import {DtoUsuario2} from "../../aplicacion/dto/DtoUsuario2.js"

export class MapeoUsuario{
    //empaquetar dto para trabajar en capas
    static empaquetaDTO(usuario, contrasena){
        this.dto = new DtoUsuario2(usuario, contrasena)
        return this.dto
    }

    //empaquetar dto para enviar respuesta
    static empaquetaDTORespuesta(){
        return {
            mensaje: this.dto.mensaje,
            nombre: this.dto.nombre
        }
    }
}