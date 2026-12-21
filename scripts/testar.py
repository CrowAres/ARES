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
                    "musicas": list, "animes": list, "formula1": dict}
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


if __name__ == "__main__":
    unittest.main(verbosity=2)
