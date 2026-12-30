/* Sobe o app + o servidor DE VERDADE (servidor/*.gs) rodando sobre o Google falso.
   Uso: node testes/servidor-local.js 8123  -> abre http://localhost:8123 */
const http = require('http'), fs = require('fs'), path = require('path'), { criarGoogle } = require('./google-falso.js');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function subir(porta = 8123, opcoes = {}) {
  const g = criarGoogle(opcoes), raiz = path.join(__dirname, '../app'), estado = { atraso: 0, quebrado: false };
  const srv = http.createServer((q, r) => {
    if (q.method === 'POST' && q.url === '/exec') { let c = ''; q.on('data', d => { c += d; }); q.on('end', () => setTimeout(() => { if (estado.quebrado) return r.destroy(); r.setHeader('Content-Type', 'application/json'); r.end(g.G.doPost({ postData: { contents: c } }).getContent()); }, estado.atraso)); return; }
    const f = path.join(raiz, decodeURIComponent(new URL(q.url, 'http://x').pathname)), arq = f.endsWith(path.sep) ? f + 'index.html' : f;
    if (!arq.startsWith(raiz) || !fs.existsSync(arq)) { r.statusCode = 404; return r.end(); }
    r.setHeader('Content-Type', TIPOS[path.extname(arq)] || 'application/octet-stream'); r.end(fs.readFileSync(arq));
  });
  return new Promise(ok => srv.listen(porta, () => ok({ srv, g, estado, url: `http://localhost:${porta}/`, codigo: g.G.codigoDeAtivacao(`http://localhost:${porta}/exec`) })));
}
module.exports = { subir };
if (require.main === module) subir(+process.argv[2] || 8123).then(s => console.log(s.url + '#ativar=' + s.codigo));
