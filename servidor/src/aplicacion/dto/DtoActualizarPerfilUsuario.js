export class DtoActualizarPerfilUsuario {
    constructor({ nombre, correo }) {
        this.nombre = nombre;
        this.correo = correo;
        Object.freeze(this);
    }
}
