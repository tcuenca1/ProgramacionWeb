import { z } from "zod";

export const EsquemaUsuario = z.strictObject({
    nombre: z.string({ error: "El nombre es obligatorio y debe ser texto" })
        .trim()
        .min(3, "El nombre debe tener al menos 3 caracteres")
        .max(100, "El nombre es demasiado largo"),

    correo: z.string({ error: "El correo es obligatorio y debe ser texto" })
        .trim()
        .max(150, "El correo es demasiado largo")
        .pipe(z.email("El correo electrónico no es válido"))
});

export const EsquemaActualizarPerfilUsuario = EsquemaUsuario;

export const EsquemaAutenticacionUsuario = z.strictObject({
    nombre: z.string({ error: "El nombre es obligatorio y debe ser texto" })
        .trim()
        .min(3, "El nombre debe tener al menos 3 caracteres")
        .max(100, "El nombre es demasiado largo"),

    contrasena: z.string({ error: "La contraseña es obligatoria y debe ser texto" })
        .min(1, "La contraseña no puede estar vacía")
        .max(100, "La contraseña es demasiado larga")
});

export const EsquemaCrearUsuario = z.strictObject({
    nombre: z.string({ error: "El nombre es obligatorio y debe ser texto" })
        .trim()
        .min(3, "El nombre debe tener al menos 3 caracteres")
        .max(100, "El nombre es demasiado largo"),
    contrasena: z.string({ error: "La contraseña es obligatoria y debe ser texto" })
        .min(4, "La contraseña debe tener al menos 4 caracteres")
        .max(100, "La contraseña es demasiado larga"),
    correo: z.string()
        .trim()
        .max(150, "El correo es demasiado largo")
        .pipe(z.email("El correo electrónico no es válido"))
        .optional(),
    ciudad: z.string().trim().min(2).max(100).optional(),
    telefono: z.string().trim().min(7).max(20).optional(),
    tipo: z.enum(["Administrador", "Personal", "Invitado"]),
    nivelAcceso: z.union([z.string(), z.number()]).nullable().optional(),
    departamento: z.string().trim().max(100).nullable().optional(),
    turno: z.string().trim().max(50).nullable().optional(),
    codigoEmpleado: z.string().trim().max(50).nullable().optional(),
    motivoVisita: z.string().trim().max(200).nullable().optional(),
    fechaExpiracion: z.string().trim().nullable().optional()
});
