"""Ejecuta Adzuna fuera del servidor web y verifica la importación en JobScore."""
import argparse
import os
import time
from pathlib import Path
from uuid import UUID

import requests

from extractor import AdzunaError, extraer_todas
from loader import guardar_csv
from transformer import transformar_ofertas

BASE = "https://jobscore-dashboard.onrender.com"


def importar(archivo: Path, token: str, pedir=requests.request, esperar=time.sleep) -> dict:
    headers = {"x-api-key": token}
    recibido = pedir("POST", f"{BASE}/offers/upload", headers=headers,
                     json={"csvText": archivo.read_text(encoding="utf-8-sig")},
                     timeout=110, allow_redirects=False)
    if recibido.status_code != 202:
        raise RuntimeError(f"JobScore no aceptó el CSV (HTTP {recibido.status_code}).")
    try:
        job_id = UUID(recibido.json()["jobId"])
    except (ValueError, KeyError, TypeError) as exc:
        raise RuntimeError("JobScore no devolvió un identificador de importación válido.") from exc

    for _ in range(90):
        esperar(5)
        estado = pedir("GET", f"{BASE}/offers/import-jobs/{job_id}", headers=headers,
                       timeout=15, allow_redirects=False)
        if estado.status_code != 200:
            raise RuntimeError(f"No se pudo consultar la importación (HTTP {estado.status_code}); no se reenvió el lote.")
        datos = estado.json()
        if datos.get("status") == "completed":
            return datos
        if datos.get("status") == "failed":
            raise RuntimeError("La API informó que la importación falló.")
    raise RuntimeError("La importación no quedó confirmada; no se reenvió el lote.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--solo-captura", action="store_true", help="No envía ofertas ni activa avisos.")
    args = parser.parse_args()
    token = os.environ.get("JOBSCORE_API_KEY")
    if not token and not args.solo_captura:
        parser.exit(1, "Falta JOBSCORE_API_KEY; no se consultó Adzuna.\n")
    try:
        ofertas = extraer_todas()
        if not ofertas:
            parser.exit(1, "Adzuna no devolvió ofertas utilizables; no se importó nada.\n")
        archivo = Path(guardar_csv(transformar_ofertas(ofertas)))
        print(f"Adzuna: {len(ofertas)} ofertas únicas capturadas.")
        if args.solo_captura:
            return
        resumen = importar(archivo, token)
        for campo in ("total", "saved", "duplicates", "discarded", "errors", "pending"):
            valor = resumen.get(campo, 0)
            if isinstance(valor, int):
                print(f"{campo}: {valor}")
        if resumen.get("errors", 0):
            parser.exit(1, "La importación acabó con errores; revisar el resumen.\n")
    except (AdzunaError, RuntimeError) as exc:
        parser.exit(1, f"{exc}\n")
    except (requests.RequestException, ValueError):
        parser.exit(1, "Error de conexión o respuesta no válida; no se reenvió automáticamente.\n")


if __name__ == "__main__":
    main()
