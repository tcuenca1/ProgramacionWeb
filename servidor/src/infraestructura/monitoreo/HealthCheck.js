async function comprobarPostgres(sequelize) {
    let temporizador;
    try {
        await Promise.race([
            sequelize.authenticate(),
            new Promise((_, reject) => {
                temporizador = setTimeout(
                    () => reject(new Error("Tiempo agotado")),
                    3000
                );
            })
        ]);
    } finally {
        clearTimeout(temporizador);
    }
}

export function configurarHealthCheck(app, sequelize) {
    /**
     * @openapi
     * /health/live:
     *   get:
     *     summary: Verificar estado de Node.js
     *     tags: [Monitoreo]
     *     responses:
     *       200:
     *         description: Servidor activo
     */
    app.get("/health/live", (req, res) => {
        res.status(200).json({
            servicio: "Node.js",
            estado: "UP",
            tiempoActivo: process.uptime(),
            fecha: new Date().toISOString()
        });
    });

    /**
     * @openapi
     * /health/ready:
     *   get:
     *     summary: Verificar disponibilidad de PostgreSQL
     *     tags: [Monitoreo]
     *     responses:
     *       200:
     *         description: Servicio disponible
     *       503:
     *         description: Servicio no disponible
     */
    app.get("/health/ready", async (req, res) => {
        try {
            await comprobarPostgres(sequelize);
            res.status(200).json({
                estado: "UP",
                dependencias: { postgres: "UP" }
            });
        } catch (error) {
            res.status(503).json({
                estado: "DOWN",
                dependencias: { postgres: "DOWN" }
            });
        }
    });
}
