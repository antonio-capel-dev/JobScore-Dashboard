from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from extractor import AdzunaError, buscar_ofertas
from ingesta_adzuna import importar


class IngestaAdzunaTest(unittest.TestCase):
    def test_importa_una_vez_y_confirma_el_resultado(self):
        job_id = str(uuid4())
        pedir = Mock(side_effect=[
            Mock(status_code=202, **{"json.return_value": {"jobId": job_id}}),
            Mock(status_code=200, **{"json.return_value": {"status": "processing"}}),
            Mock(status_code=200, **{"json.return_value": {"status": "completed", "saved": 1}}),
        ])
        with tempfile.TemporaryDirectory() as tmp:
            archivo = Path(tmp) / "ofertas.csv"
            archivo.write_text("fuente,titulo_puesto\nAdzuna,Python Junior", encoding="utf-8-sig")
            self.assertEqual(importar(archivo, "test", pedir=pedir, esperar=Mock())["saved"], 1)
        self.assertEqual([llamada.args[0] for llamada in pedir.call_args_list], ["POST", "GET", "GET"])
        self.assertTrue(pedir.call_args.args[1].endswith(job_id))
        self.assertTrue(all(not llamada.kwargs["allow_redirects"] for llamada in pedir.call_args_list))

    @patch("extractor.requests.get", return_value=Mock(status_code=429))
    def test_cuota_detiene_la_captura_sin_reintentos(self, get):
        with self.assertRaisesRegex(AdzunaError, "HTTP 429"):
            buscar_ofertas("junior python", "IA")
        get.assert_called_once()
