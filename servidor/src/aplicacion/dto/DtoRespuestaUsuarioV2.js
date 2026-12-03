export class DtoRespuestaUsuarioV2 {
    constructor(dto, token = null) {
        this.autenticado = dto.getValido();
        this.usuario = this.autenticado
            ? Object.freeze({ nombre: dto.getNombre() })
            : null;
        if (this.autenticado && token) {
            this.token = token;
        }
        Object.freeze(this);
    }
}
