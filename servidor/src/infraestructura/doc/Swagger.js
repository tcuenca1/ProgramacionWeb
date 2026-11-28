import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { fileURLToPath } from "node:url";

const opciones = {
    failOnErrors: true,
    definition: {
        openapi: "3.0.3",
        info: {
            title: "API Programacion Web",
            version: "1.0.0",
            description: "API de gestion de usuarios"
        },
        servers: [{ url: "/" }]
    },
    apis: [
        fileURLToPath(new URL("../../app.js", import.meta.url)),
        fileURLToPath(new URL("../monitoreo/HealthCheck.js", import.meta.url)),
        fileURLToPath(new URL("../monitoreo/Metricas.js", import.meta.url))
    ]
};

export function configurarSwagger(app) {
    const contrato = swaggerJsdoc(opciones);

    app.get("/openapi.json", (req, res) => {
        res.json(contrato);
    });

    app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(contrato));
}
