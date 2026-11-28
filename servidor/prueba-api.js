import { performance } from "node:perf_hooks";

const url = "http://localhost:3000/6A/v2/usuario";

for (let i = 1; i <= 8; i++) {
    const inicio = performance.now();
    const respuesta = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            nombre: "estudiante",
            contrasena: "prueba"
        })
    });
    await respuesta.arrayBuffer();
    const tiempo = performance.now() - inicio;

    console.log({
        peticion: i,
        estado: respuesta.status,
        tiempo: tiempo.toFixed(2) + " ms",
        rateLimit: respuesta.headers.get("ratelimit"),
        rateLimitPolicy: respuesta.headers.get("ratelimit-policy"),
        retryAfter: respuesta.headers.get("retry-after")
    });
}
