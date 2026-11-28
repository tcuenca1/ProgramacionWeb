import { rateLimit } from "express-rate-limit";
import { slowDown } from "express-slow-down";

export const limitarPeticiones = rateLimit({
    windowMs: 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    statusCode: 429,
    message: {
        estado: "ERROR",
        mensaje: "Demasiadas peticiones. Intente mas tarde"
    }
});

export const controlarVelocidad = slowDown({
    windowMs: 60 * 1000,
    delayAfter: 3,
    delayMs: (peticiones) => (peticiones - 3) * 500,
    maxDelayMs: 2000
});
