export class DtoUsuario2 {
    constructor (usuario, contrasena){
        this.usuario = usuario;
        this.contrasena = contrasena;
        this.mensaje = "";
    }
    setMensaje(msj){
        this.mensaje = msj;
    }
}