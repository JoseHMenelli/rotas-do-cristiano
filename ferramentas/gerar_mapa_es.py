"""Gera app/js/mapa-es.js: contorno simplificado dos 78 municípios do ES + coordenada da sede.
Uso: python gerar_mapa_es.py <ES.json> <municipios.csv>
Fontes: IBGE via luizpedone/municipal-brazilian-geodata (MIT) e kelvins/municipios-brasileiros (MIT)."""
import csv, json, sys, unicodedata
from pathlib import Path

TOLERANCIA = 0.0018  # em graus (~200 m). Menor = mais detalhe e arquivo maior.

def simplificar(pts, tol):
    """Douglas-Peucker: joga fora os pontos que quase não mudam o desenho."""
    if len(pts) < 3: return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    base = (dx * dx + dy * dy) ** 0.5
    pior, i_pior = 0, 0
    for i in range(1, len(pts) - 1):
        x, y = pts[i]
        d = abs(dy * (x - x1) - dx * (y - y1)) / base if base else ((x - x1) ** 2 + (y - y1) ** 2) ** 0.5
        if d > pior: pior, i_pior = d, i
    if pior <= tol: return [pts[0], pts[-1]]
    return simplificar(pts[:i_pior + 1], tol)[:-1] + simplificar(pts[i_pior:], tol)

def anel(coords):
    meio = len(coords) // 2  # anel fechado: divide em dois para o algoritmo não colapsar
    s = simplificar(coords[:meio + 1], TOLERANCIA)[:-1] + simplificar(coords[meio:], TOLERANCIA)
    return [[round(lat, 4), round(lng, 4)] for lng, lat in s]

def main():
    sys.setrecursionlimit(10000)
    geo = json.load(open(sys.argv[1], encoding="utf-8-sig"))
    sedes = {l["codigo_ibge"]: (float(l["latitude"]), float(l["longitude"]))
             for l in csv.DictReader(open(sys.argv[2], encoding="utf-8-sig")) if l["codigo_uf"] == "32"}
    nomes = {l["codigo_ibge"]: l["nome"] for l in csv.DictReader(open(sys.argv[2], encoding="utf-8-sig"))}
    saida = []
    for f in geo["features"]:
        g = f["geometry"]
        poligonos = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        aneis = [anel(p[0]) for p in poligonos]
        aneis = [a for a in aneis if len(a) > 3 and max(p[1] for p in a) < -38 and max(p[0] for p in a) - min(p[0] for p in a) > 0.004]  # tira Trindade e ilhotas
        la, lo = sedes[f["properties"]["GEOCODIGO"]]
        saida.append({"n": nomes[f["properties"]["GEOCODIGO"]], "s": [round(la, 4), round(lo, 4)], "a": aneis})
    saida.sort(key=lambda m: unicodedata.normalize("NFD", m["n"]))
    txt = json.dumps(saida, ensure_ascii=False, separators=(",", ":"))
    destino = Path(__file__).parent.parent / "app/js/mapa-es.js"
    destino.write_text("// Gerado por ferramentas/gerar_mapa_es.py. Não edite à mão.\n"
        "// Contornos: IBGE via luizpedone/municipal-brazilian-geodata (MIT). Sedes: kelvins/municipios-brasileiros (MIT).\n"
        f"const MUNICIPIOS_ES = {txt};\nif (typeof module !== 'undefined') module.exports = {{ MUNICIPIOS_ES }};\n", encoding="utf-8")
    print(len(saida), "municípios,", destino.stat().st_size // 1024, "KB")
main()
