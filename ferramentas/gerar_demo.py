"""Junta o app inteiro em UM arquivo com clientes inventados: python3 ferramentas/gerar_demo.py saida.html"""
import base64, re, sys, pathlib
r = pathlib.Path(__file__).parent.parent; a = r / 'app'; h = (a / 'index.html').read_text('utf8')
ic = base64.b64encode((a / 'icones/icone-180.png').read_bytes()).decode()
h = re.sub(r'<link rel="(manifest|apple-touch-icon)"[^>]*>\n', '', h)
h = re.sub(r'<link rel="icon"[^>]*>', f'<link rel="icon" href="data:image/png;base64,{ic}">', h)
h = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: '<style>' + re.sub(r'url\(images/[^)]+\)', 'none', (a / m[1]).read_text('utf8')) + '</style>', h)
demo = '<script>' + (r / 'ferramentas/demo-dados.js').read_text('utf8') + '</script>\n'
h = h.replace('<script src="js/app.js">', demo + '<script src="js/app.js">')
h = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>' + (a / m[1]).read_text('utf8').replace('</script', '<\\/script') + '</script>', h)
h = h.replace('<title>Rotas do Cristiano</title>', '<title>Rotas do Cristiano, demonstração</title>\n<meta name="claude:search" content="App de demonstração Rotas do Cristiano: clientes inventados no mapa, rota do dia, registro de visita e venda fechada.">')
pathlib.Path(sys.argv[1]).write_text(h, 'utf8'); print(len(h) // 1024, 'KB')
