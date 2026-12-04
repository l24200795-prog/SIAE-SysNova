
import asyncio
import os
import time
import math
from collections import Counter

import httpx


API_BASE = os.getenv(
    "API_BASE",
    "http://127.0.0.1:8000/api/ventanilla/expediente"
)

NUMERO_CONTROL = os.getenv("NUMERO_CONTROL", "")

TOTAL_PETICIONES = 100
CONCURRENCIA = 100
TIMEOUT = 15.0


def percentil(valores, porcentaje):
    ordenados = sorted(valores)
    posicion = max(0, math.ceil(len(ordenados) * porcentaje) - 1)
    return ordenados[posicion]


async def realizar_peticion(cliente, semaforo, numero):
    async with semaforo:
        inicio = time.perf_counter()

        try:
            respuesta = await cliente.get(
                f"{API_BASE}/{numero}"
            )

            duracion = time.perf_counter() - inicio

            return {
                "estado": respuesta.status_code,
                "tiempo": duracion,
                "error": None
            }

        except Exception as exc:
            duracion = time.perf_counter() - inicio

            return {
                "estado": None,
                "tiempo": duracion,
                "error": str(exc)
            }


async def ejecutar_prueba():
    if not NUMERO_CONTROL.isdigit() or len(NUMERO_CONTROL) != 8:
        raise ValueError(
            "Configura NUMERO_CONTROL con exactamente 8 dígitos."
        )

    semaforo = asyncio.Semaphore(CONCURRENCIA)

    limites = httpx.Limits(
        max_connections=CONCURRENCIA,
        max_keepalive_connections=CONCURRENCIA
    )

    async with httpx.AsyncClient(
        timeout=TIMEOUT,
        limits=limites
    ) as cliente:

        print("Iniciando prueba de carga...")
        print(f"Peticiones: {TOTAL_PETICIONES}")
        print(f"Concurrencia: {CONCURRENCIA}")
        print("Enviando solicitudes...\n")

        inicio_total = time.perf_counter()

        resultados = await asyncio.gather(
            *[
                realizar_peticion(
                    cliente,
                    semaforo,
                    NUMERO_CONTROL
                )
                for _ in range(TOTAL_PETICIONES)
            ]
        )

        tiempo_total = time.perf_counter() - inicio_total

    tiempos = [r["tiempo"] for r in resultados]
    estados = Counter(r["estado"] for r in resultados)
    errores = [r for r in resultados if r["error"]]

    exitos = estados.get(200, 0)
    fallos = len(errores)

    print("========== RESULTADOS ==========")
    print(f"Total de peticiones: {TOTAL_PETICIONES}")
    print(f"HTTP 200: {exitos}")
    print(f"HTTP 404: {estados.get(404, 0)}")
    print(f"Otros estados: {sum(v for k, v in estados.items() if k not in (200, 404))}")
    print(f"Errores de conexión: {fallos}")

    print("\n========== TIEMPOS ==========")
    print(f"Tiempo total: {tiempo_total:.3f} s")
    print(f"P50: {percentil(tiempos, 0.50):.3f} s")
    print(f"P95: {percentil(tiempos, 0.95):.3f} s")
    print(f"P99: {percentil(tiempos, 0.99):.3f} s")
    print(f"Máximo: {max(tiempos):.3f} s")

    print("\n========== CRITERIOS ==========")

    p95 = percentil(tiempos, 0.95)
    maximo = max(tiempos)

    print(
        "P95 <= 2 segundos:",
        "CUMPLE" if p95 <= 2 else "NO CUMPLE"
    )

    print(
        "Máximo <= 7 segundos:",
        "CUMPLE" if maximo <= 7 else "NO CUMPLE"
    )

    print(
        "Sin errores de conexión:",
        "CUMPLE" if fallos == 0 else "NO CUMPLE"
    )

    if errores:
        print("\nPrimer error de conexión:")
        print(errores[0]["error"])


if __name__ == "__main__":
    asyncio.run(ejecutar_prueba())
