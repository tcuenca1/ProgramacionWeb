import promClient from "prom-client";

const registro = new promClient.Registry();

promClient.collectDefaultMetrics({ register: registro });

const peticiones = new promClient.Counter({
    name: "http_requests_total",
    help: "Total de peticiones HTTP completadas",
    labelNames: ["metodo", "ruta", "estado"],
    registers: [registro]
});

const duracion = new promClient.Histogram({
    name: "http_request_duration_seconds",
    help: "Tiempo de respuesta de las peticiones",
    labelNames: ["metodo", "ruta", "estado"],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
    registers: [registro]
});

export function middlewareMetricas(req, res, next) {
    if (req.path === "/metrics") return next();

    const finalizar = duracion.startTimer();

    res.on("finish", () => {
        const ruta = req.route?.path || "sin_ruta";
        const etiquetas = {
            metodo: req.method,
            ruta,
            estado: String(res.statusCode)
        };
        peticiones.inc(etiquetas);
        finalizar(etiquetas);

        console.log(JSON.stringify({
            evento: "consumo_api",
            requestId: req.requestId,
            metodo: req.method,
            ruta,
            estado: res.statusCode,
            fecha: new Date().toISOString()
        }));
    });

    next();
}

/**
 * @openapi
 * /metrics:
 *   get:
 *     summary: Exponer metricas de consumo HTTP
 *     tags: [Monitoreo]
 *     responses:
 *       200:
 *         description: Metricas Prometheus
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 */
export function configurarMetricas(app) {
    app.get("/metrics", async (req, res, next) => {
        try {
            res.setHeader("Content-Type", registro.contentType);
            res.send(await registro.metrics());
        } catch (error) {
            next(error);
        }
    });
}
