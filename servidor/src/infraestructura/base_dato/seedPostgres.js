import { ormPostgres } from "./OrmPostgresql.js";
import { usuarioModelo } from "./modelo/PgModeloUsuario.js";

export async function sembrarUsuarioInicial() {
    await ormPostgres.query(
        'ALTER TABLE usuario ADD COLUMN IF NOT EXISTS correo VARCHAR(150);'
    );

    const existente = await usuarioModelo.findOne({
        where: { nombre: "juan" }
    });

    if (!existente) {
        await usuarioModelo.create({
            nombre: "juan",
            contrasena: "perez1",
            tipo: "Administrador",
            ciudad: "Machala",
            telefono: "099854213",
            correo: "juan@utmachala.edu.ec"
        });
        console.log("Seed inicial: usuario de prueba 'juan' creado en PostgreSQL");
    } else if (!existente.correo) {
        await usuarioModelo.update(
            { correo: "juan@utmachala.edu.ec" },
            { where: { id: existente.id }, fields: ["correo"] }
        );
    }
}
