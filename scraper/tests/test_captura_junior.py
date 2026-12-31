import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from extractor import extraer_todas, buscar_ofertas
from transformer import transformar_ofertas


class CapturaJuniorTest(unittest.TestCase):
    @patch("extractor.buscar_ofertas", return_value=[])
    def test_prioriza_consultas_junior_sin_ampliar_presupuesto(self, buscar):
        with patch("extractor.APP_ID", "test"), patch("extractor.APP_KEY", "test"):
            extraer_todas()
        consultas = buscar.call_args_list
        self.assertEqual(len(consultas), 30)
        self.assertEqual(sum(c.kwargs["paginas"] for c in consultas), 40)
        self.assertEqual(sum(c.kwargs["paginas"] for c in consultas if c.kwargs["donde"] == "Málaga"), 20)
        self.assertEqual(
            [c.args for c in consultas if c.kwargs["donde"] == "Málaga"][:2],
            [("junior python", "IA"), ("data engineer junior", "IA")],
        )
        self.assertTrue(any(c.args == ("automatizacion junior", "IA") for c in consultas))
        self.assertFalse(any(c.args == ("desarrollador wordpress", "WEB") for c in consultas))

    @patch("extractor.time.sleep")
    @patch("extractor.requests.get")
    def test_preserva_evidencia_de_experiencia_en_el_csv(self, get, _sleep):
        descripcion = "Remoto en España. Python y SQL. Se valoran 3 años de experiencia."
        get.return_value.status_code = 200
        get.return_value.json.return_value = {"results": [{
            "title": "Data Engineer Junior",
            "created": "2026-12-10T00:00:00Z",
            "description": descripcion,
            "redirect_url": "https://example.com/oferta/123",
        }]}
        [oferta] = transformar_ofertas(buscar_ofertas("data engineer junior", "IA", paginas=1))
        self.assertEqual(oferta["description"], descripcion)
        self.assertEqual(oferta["fuente"], "Adzuna")
        self.assertEqual(oferta["modalidad"], "remoto")
        self.assertEqual(oferta["fecha_publicacion"], "2026-12-10")


if __name__ == "__main__":
    unittest.main()
