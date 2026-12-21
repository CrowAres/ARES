#!/usr/bin/env python3
"""Testes do robô diário (scripts/atualizar.py), sem rede.

Rode com:  python3 scripts/testar.py

O que é conferido:
- o robô compila;
- importar o robô NÃO dispara rede nem grava arquivo: primeiro o AST
  confirma que a execução está atrás de `if __name__ == "__main__":`
  e que não há chamadas soltas no nível do módulo; só então importa;
- as funções de validação (texto/numero/inteiro/link_https) aceitam o
  que devem e recusam o resto — é a camada que impede dado envenenado
  de uma fonte externa de ir parar na página;
- tentar() isola a falha de uma fonte;
- buscar() recusa resposta maior que o teto (com urlopen falso);
- o dados.json atual tem o formato que o painel espera.

Nenhum teste toca a rede: onde o robô buscaria algo, entra um dublê.
"""
import ast
import importlib.util
import io
import json
import py_compile
import tempfile
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

RAIZ = Path(__file__).resolve().parent.parent
CAMINHO_ROBO = RAIZ / "scripts" / "atualizar.py"


def carregar_robo():
    """Importa atualizar.py como módulo (sem executar o main)."""
    especificacao = importlib.util.spec_from_file_location(
        "atualizar", CAMINHO_ROBO)
    modulo = importlib.util.module_from_spec(especificacao)
    especificacao.loader.exec_module(modulo)
    return modulo


class TestaEstruturaDoRobo(unittest.TestCase):
    def test_compila(self):
        with tempfile.TemporaryDirectory() as pasta:
            py_compile.compile(str(CAMINHO_ROBO),
                               cfile=str(Path(pasta) / "atualizar.pyc"),
                               doraise=True)

    def test_importar_nao_executa(self):
        """A guarda __main__ existe e o nível do módulo não chama nada
        que busque rede ou grave arquivo — importar é seguro."""
        arvore = ast.parse(CAMINHO_ROBO.read_text(encoding="utf-8"))
        tem_guarda = any(
            isinstance(no, ast.If)
            and isinstance(no.test, ast.Compare)
            and isinstance(no.test.left, ast.Name)
            and no.test.left.id == "__name__"
            for no in arvore.body)
        self.assertTrue(tem_guarda,
                        'falta a guarda if __name__ == "__main__":')
        chamadas_soltas = [no for no in arvore.body
                           if isinstance(no, ast.Expr)
                           and isinstance(no.value, ast.Call)]
        self.assertEqual(chamadas_soltas, [],
                         "há chamada solta no nível do módulo: importar "
                         "o robô passaria a executar código")

    def test_importa_sem_rede(self):
        with mock.patch.object(
                urllib.request, "urlopen",
                side_effect=AssertionError("rede ao importar!")):
            robo = carregar_robo()
        for nome in ("texto", "numero", "inteiro", "link_https",
                     "tentar", "buscar", "main"):
            self.assertTrue(callable(getattr(robo, nome)), nome)


class TestaValidacao(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.robo = carregar_robo()

    def test_texto(self):
        t = self.robo.texto
        self.assertEqual(t("  Ares  "), "Ares")
        self.assertEqual(t("abcdef", 3), "abc")
        self.assertIsNone(t(""))
        self.assertIsNone(t("   "))
        self.assertIsNone(t(None))
        self.assertIsNone(t(42))
        self.assertIsNone(t(["Ares"]))

    def test_numero_e_inteiro(self):
        n, i = self.robo.numero, self.robo.inteiro
        self.assertEqual(n("5.25"), 5.25)
        self.assertEqual(n(7), 7.0)
        self.assertIsNone(n("não é número"))
        self.assertIsNone(n(None))
        self.assertIsNone(n(5, minimo=10))
        self.assertIsNone(n(50, maximo=10))
        self.assertEqual(i("42"), 42)
        self.assertEqual(i(42.9), 42)
        self.assertIsNone(i("x"))
        self.assertIsNone(i(61, minimo=1, maximo=60))  # dezena inválida

    def test_link_https(self):
        link = self.robo.link_https
        dominios = ("bbc.com", "bbci.co.uk")
        self.assertEqual(link("https://www.bbc.com/portuguese", dominios),
                         "https://www.bbc.com/portuguese")
        self.assertEqual(link("https://bbc.com/x", dominios),
                         "https://bbc.com/x")
        # recusas: esquema errado, domínio de fora, domínio disfarçado
        self.assertIsNone(link("http://www.bbc.com/x", dominios))
        self.assertIsNone(link("javascript:alert(1)", dominios))
        self.assertIsNone(link("https://exemplo.com/x", dominios))
        self.assertIsNone(link("https://bbc.com.exemplo.com/x", dominios))
        self.assertIsNone(link("https://evilbbc.com/x", dominios))
        self.assertIsNone(link(None, dominios))
        self.assertIsNone(link(123, dominios))
        self.assertIsNone(link("https://www.bbc.com/" + "a" * 600, dominios))

    def test_tentar_isola_falha(self):
        self.assertEqual(self.robo.tentar("ok", lambda: 7), 7)
        def explode():
            raise RuntimeError("fonte caiu")
        self.assertIsNone(self.robo.tentar("caiu", explode))
        self.assertEqual(self.robo.tentar("caiu", explode, []), [])

    def test_buscar_recusa_resposta_gigante(self):
        robo = self.robo
        gigante = io.BytesIO(b"x" * (robo.TETO_RESPOSTA + 10))
        gigante.__enter__ = lambda s: s
        gigante.__exit__ = lambda s, *a: False
        with mock.patch.object(urllib.request, "urlopen",
                               return_value=gigante):
            with self.assertRaises(ValueError):
                robo.buscar("https://exemplo.invalid/dados")

    def test_buscar_aceita_resposta_normal(self):
        robo = self.robo
        normal = io.BytesIO(b'{"ok": true}')
        normal.__enter__ = lambda s: s
        normal.__exit__ = lambda s, *a: False
        with mock.patch.object(urllib.request, "urlopen",
                               return_value=normal):
            self.assertEqual(robo.buscar("https://exemplo.invalid/dados"),
                             b'{"ok": true}')


class TestaDadosJson(unittest.TestCase):
    """O dados.json gravado pelo robô tem o formato que o painel lê."""

    @classmethod
    def setUpClass(cls):
        cls.dados = json.loads((RAIZ / "dados.json").read_text("utf-8"))

    def test_chaves_e_tipos(self):
        esperado = {"atualizado_em": str, "fonte": str, "cotacoes": dict,
                    "noticias": list, "asteroides": list,
                    "pessoas_espaco": dict, "megasena": dict, "co2": dict,
                    "musicas": list, "animes": list, "formula1": dict,
                    "palavra_dia": dict, "bolsas": list,
                    "combustiveis": dict, "loterias": dict,
                    "alertas_inmet": list, "queimadas": dict,
                    "satelites": dict, "exoplaneta": dict,
                    "cometas": list, "vulcoes": list,
                    "populacao": dict, "jogos_gratis": list}
        for chave, tipo in esperado.items():
            self.assertIn(chave, self.dados)
            # uma fonte pode ter falhado no dia (None é aceito pelo painel),
            # mas se veio algo, tem de ser do tipo certo
            if self.dados[chave] is not None:
                self.assertIsInstance(self.dados[chave], tipo, chave)

    def test_noticias_so_com_link_https(self):
        for noticia in self.dados.get("noticias") or []:
            self.assertTrue(noticia["titulo"])
            self.assertTrue(noticia["link"].startswith("https://"),
                            noticia["link"])

    def test_megasena_dezenas_validas(self):
        mega = self.dados.get("megasena")
        if mega:
            self.assertEqual(len(mega["dezenas"]), 6)
            self.assertTrue(all(1 <= d <= 60 for d in mega["dezenas"]))


class TestaFontesNovas(unittest.TestCase):
    """Validação das fontes da expansão, sem rede (dublês onde precisa)."""

    @classmethod
    def setUpClass(cls):
        cls.robo = carregar_robo()
        cls.dados = json.loads((RAIZ / "dados.json").read_text("utf-8"))

    def test_definicao_limpa(self):
        f = self.robo._definicao_limpa
        xml = ("<entry><sense><def>\nEdifício para habitação: "
               "_uma casa_.\nMorada.\n</def></sense></entry>")
        self.assertEqual(f(xml), "Edifício para habitação: uma casa.")
        self.assertIsNone(f("<def>Cf. Camilo, _Queda_, 157.</def>"))
        self.assertIsNone(f("<def>Curta.</def>"))
        self.assertIsNone(f(""))
        self.assertIsNone(f(None))

    def test_preco_anp(self):
        f = self.robo._preco_anp
        self.assertEqual(f("6,49"), 6.49)
        self.assertEqual(f("6.49"), 6.49)
        self.assertIsNone(f("0,10"))      # abaixo da faixa plausível
        self.assertIsNone(f("99,99"))     # acima
        self.assertIsNone(f("grátis"))
        self.assertIsNone(f(None))
        self.assertIsNone(f(6.49))        # CSV entrega texto

    def test_tle_valida_e_recusas(self):
        # TLE real da ISS (checksum confere)
        l1 = ("1 25544U 98067A   26354.54458139  .00003552  00000+0 "
              " 70354-4 0  9996")
        l2 = ("2 25544  51.6320  97.7367 0006902 149.1063 211.0333 "
              "15.49931960600645")
        self.assertEqual((len(l1), len(l2)), (69, 69))
        self.assertTrue(self.robo._tle_valida(l1, l2))
        self.assertFalse(self.robo._tle_valida(l1[:-1] + "0", l2))
        self.assertFalse(self.robo._tle_valida(l1[:40], l2))
        self.assertFalse(self.robo._tle_valida(l2, l1))
        tles = self.robo._ler_tles(f"ISS (ZARYA)\n{l1}\n{l2}\nlixo\n")
        self.assertEqual(len(tles), 1)
        self.assertEqual(tles[0]["nome"], "ISS (ZARYA)")

    def test_linhas_fluxo_e_teto(self):
        robo = self.robo
        corpo = io.BytesIO("a;1\r\nb;2\n".encode("utf-8-sig"))
        corpo.__enter__ = lambda s: s
        corpo.__exit__ = lambda s, *a: False
        with mock.patch.object(urllib.request, "urlopen",
                               return_value=corpo):
            self.assertEqual(list(robo.linhas_fluxo("https://x.invalid/c")),
                             ["a;1", "b;2"])
        grande = io.BytesIO(b"x\n" * 100)
        grande.__enter__ = lambda s: s
        grande.__exit__ = lambda s, *a: False
        with mock.patch.object(urllib.request, "urlopen",
                               return_value=grande):
            with self.assertRaises(ValueError):
                list(robo.linhas_fluxo("https://x.invalid/c", teto=50))

    def test_loteria_recusa_dezenas_invalidas(self):
        robo = self.robo
        falsa = {"concurso": 1, "data": "01/01/2026",
                 "dezenas": ["01", "02", "03", "04", "05", "81"],
                 "valorEstimadoProximoConcurso": 1000}
        with mock.patch.object(robo, "buscar_json", return_value=falsa):
            with self.assertRaises(ValueError):
                robo._loteria("quina", 5, 80)  # 81 fora da faixa
            falsa["dezenas"] = ["01", "01", "02", "03", "04"]
            with self.assertRaises(ValueError):
                robo._loteria("quina", 5, 80)  # repetida
            falsa["dezenas"] = ["01", "02", "03", "04", "05"]
            ok = robo._loteria("quina", 5, 80)
            self.assertEqual(ok["dezenas"], [1, 2, 3, 4, 5])

    def test_populacao_estimativa_rotulada(self):
        pop = self.robo.populacao()
        self.assertGreater(pop["base"], 8_000_000_000)
        self.assertTrue(0 < pop["crescimento_por_segundo"] < 10)
        self.assertIn("ONU", pop["fonte"])

    # ---- formato gravado no dados.json (None/[] = fonte caiu no dia)
    def test_campos_novos_presentes(self):
        for chave in ("palavra_dia", "bolsas", "combustiveis", "loterias",
                      "alertas_inmet", "queimadas", "satelites",
                      "exoplaneta", "cometas", "vulcoes", "populacao",
                      "jogos_gratis"):
            self.assertIn(chave, self.dados)

    def test_bolsas_e_combustiveis_faixas(self):
        for bolsa in self.dados.get("bolsas") or []:
            self.assertGreater(bolsa["valor"], 0)
            self.assertTrue(-50 < bolsa["variacao_pct"] < 50)
        comb = self.dados.get("combustiveis")
        if comb:
            for produto in ("gasolina", "etanol", "diesel"):
                self.assertTrue(0.5 < comb[produto]["preco"] < 30, produto)

    def test_loterias_dezenas(self):
        loterias = self.dados.get("loterias") or {}
        for nome, (qtd, teto) in (("lotofacil", (15, 25)),
                                  ("quina", (5, 80)),
                                  ("timemania", (7, 80))):
            loteria = loterias.get(nome)
            if loteria:
                self.assertEqual(len(loteria["dezenas"]), qtd, nome)
                self.assertTrue(
                    all(1 <= d <= teto for d in loteria["dezenas"]), nome)

    def test_alertas_queimadas_satelites(self):
        alertas = self.dados.get("alertas_inmet") or []
        self.assertLessEqual(len(alertas), 10)
        for alerta in alertas:
            self.assertTrue(alerta["titulo"])
            self.assertRegex(alerta["inicio"],
                             r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$")
        queimadas = self.dados.get("queimadas")
        if queimadas:
            self.assertEqual(
                queimadas["focos"],
                sum(e["focos"] for e in queimadas["por_estado"]))
            self.assertTrue(all(len(e["uf"]) == 2
                                for e in queimadas["por_estado"]))
        satelites = self.dados.get("satelites")
        if satelites:
            self.assertLessEqual(len(satelites["tle"]), 12)
            for tle in satelites["tle"]:
                self.assertTrue(self.robo._tle_valida(
                    tle["linha1"], tle["linha2"]), tle["nome"])

    def test_exoplaneta_cometas_vulcoes_jogos(self):
        exo = self.dados.get("exoplaneta")
        if exo:
            self.assertGreater(exo["distancia_anos_luz"], 0)
            self.assertTrue(1980 <= exo["ano_descoberta"] <= 2100)
        self.assertLessEqual(len(self.dados.get("cometas") or []), 8)
        for cometa in self.dados.get("cometas") or []:
            self.assertRegex(cometa["perihelio"], r"^\d{4}-\d{2}-\d{2}$")
            self.assertTrue(0 <= cometa["distancia_au"] <= 100)
        self.assertLessEqual(len(self.dados.get("vulcoes") or []), 8)
        for vulcao in self.dados.get("vulcoes") or []:
            if vulcao["nivel"] is not None:
                self.assertTrue(0 <= vulcao["nivel"] <= 8)
        jogos = self.dados.get("jogos_gratis") or []
        self.assertLessEqual(len(jogos), 8)
        for jogo in jogos:
            self.assertTrue(jogo["link"].startswith(
                "https://www.freetogame.com/"), jogo["link"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
