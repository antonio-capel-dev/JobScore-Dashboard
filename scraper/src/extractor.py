import requests
from datetime import date
import time
import os
from dotenv import load_dotenv
load_dotenv()
APP_ID = os.getenv("ADZUNA_APP_ID")
APP_KEY = os.getenv("ADZUNA_APP_KEY")



# 20 consultas, como antes. Reasignamos las de web genérica a datos e IA junior,
# sin ampliar el presupuesto de páginas. El orden favorece el objetivo principal.
BUSQUEDAS = {
    "IA": [
        "junior python",
        "junior data",
        "practicas IA",
        "junior machine learning",
        "becario IA",
        "python trainee",
        "desarrollador python junior",
        "data engineer junior",
        "ingeniero datos junior",
        "analista datos junior",
        "data analyst trainee",
        "practicas datos",
        "becario datos",
        "automatizacion junior",
        "inteligencia artificial junior",
        "beca machine learning",
        "junior ETL",
        "graduate data engineer",
    ],
    "WEB": [
        "junior full stack IA",
        "junior backend FastAPI",
    ],
}

BUSQUEDAS_MALAGA = (
    "junior python", "data engineer junior", "practicas datos",
    "automatizacion junior", "inteligencia artificial junior",
    "desarrollador python", "analista datos", "integraciones API",
    "inteligencia artificial", "junior full stack IA",
)


class AdzunaError(RuntimeError):
    """Fallo de acceso o de cuota; nunca incluye el enlace con la clave."""



def buscar_ofertas(termino: str, categoria: str, paginas: int = 2, donde: str | None = None) -> list[dict]:
    """
    Llama a la API de Adzuna y devuelve ofertas para un término de búsqueda.
    """
    resultados = []

    for pagina in range(1, paginas + 1):
        url = f"https://api.adzuna.com/v1/api/jobs/es/search/{pagina}"
        params = {
            "app_id": APP_ID,
            "app_key": APP_KEY,
            "results_per_page": 10,
            "what": termino,
            "max_days_old": 30, # Solo ofertas de los últimos 30 días
        }
        
        if donde:
            params["where"] = donde

        try:
            respuesta = requests.get(url, params=params, timeout=10, allow_redirects=False)
            if respuesta.status_code in (401, 403, 429):
                raise AdzunaError(f"Adzuna devolvió HTTP {respuesta.status_code}; revisar credenciales o cuota.")
            if respuesta.status_code != 200:
                print(f"Advertencia: Adzuna devolvió status {respuesta.status_code} para '{termino}' (página {pagina})")
                continue
            datos = respuesta.json()
        except (requests.RequestException, ValueError):
            print(f"Error de conexión o respuesta no válida de Adzuna para '{termino}' (página {pagina}).")
            continue

        ofertas = datos.get("results", [])
        for oferta in ofertas:
            resultados.append({
                "fecha_scrape": date.today().isoformat(),
                "fuente": "Adzuna",
                "fecha_publicacion": oferta.get("created", None),
                "empresa": oferta.get("company", {}).get("display_name", None),
                "titulo_puesto": oferta.get("title", None),
                "categoria": categoria,
                "ubicacion": oferta.get("location", {}).get("display_name", None),
                "modalidad": None,
                "salario_min": oferta.get("salary_min", None),
                "salario_max": oferta.get("salary_max", None),
                "experiencia_requerida": None,
                "stack_tecnologico": None,
                "nivel_ingles": None,
                "url_oferta": oferta.get("redirect_url", None),
                "description": oferta.get("description", None)
            })
        
        time.sleep(1)
    return resultados

def extraer_todas():
    """
    Ejecuta búsquedas para todos los términos del diccionario BUSQUEDAS.
    """
    if not APP_ID or not APP_KEY:
        raise AdzunaError("Configura ADZUNA_APP_ID y ADZUNA_APP_KEY antes de ejecutar.")
    unicas = {}
    # Málaga primero: la mitad del presupuesto (10 consultas x 2 páginas) y una sola página
    # nacional por consulta. Se mantiene el máximo de 40 peticiones por ejecución.
    consultas = [(termino, "IA", 2, "Málaga") for termino in BUSQUEDAS_MALAGA]
    consultas += [
        (termino, categoria, 1, None)
        for categoria, terminos in BUSQUEDAS.items() for termino in terminos
    ]
    for termino, categoria, paginas, donde in consultas:
        for oferta in buscar_ofertas(termino, categoria, paginas=paginas, donde=donde):
            if oferta.get("url_oferta"):
                unicas.setdefault(oferta["url_oferta"], oferta)
    return list(unicas.values())

if __name__ == "__main__":
    resultados = extraer_todas()
    print(f"Total ofertas: {len(resultados)}")
    if resultados:
        print(resultados[0])
