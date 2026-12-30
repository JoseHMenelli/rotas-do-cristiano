/* REGRAS DO PROGRAMA: só contas e textos, sem tela e sem internet.
   Por isso dá para testar tudo com "node --test testes/". */

const FATOR_ESTRADA = 1.4;   // estrada real costuma ser ~40% maior que a linha reta
const KMH_MEDIA = 45;        // velocidade média usada só na estimativa sem internet
const MAX_PARADAS_LINK = 9;  // limite do link do Google Maps

const STATUS = [
  { id: 'novo', nome: 'Novo cliente', cor: '#0a84d6' },
  { id: 'contato', nome: 'Aguardando conta de luz', cor: '#0a84d6' },
  { id: 'agendado', nome: 'Visita agendada', cor: '#0a84d6' },
  { id: 'visitado', nome: 'Visitado, falta proposta', cor: '#c76a00' },
  { id: 'proposta', nome: 'Proposta enviada', cor: '#c76a00' },
  { id: 'negociacao', nome: 'Negociação / financiamento', cor: '#c76a00' },
  { id: 'fechado', nome: 'Fechado, passar para a DCN', cor: '#14804a' },
  { id: 'entregue', nome: 'Entregue à DCN Solar', cor: '#14804a' },
  { id: 'pausado', nome: 'Pausado', cor: '#6b7a8d' },
  { id: 'perdido', nome: 'Perdido', cor: '#6b7a8d' },
];
const ENCERRADOS = ['entregue', 'perdido', 'pausado', 'fechado'];
const ORIGENS = ['César', 'DCN Solar', 'Outro representante', 'Marcos William', 'Indicação', 'Próprio'];
const TELHADOS = ['Colonial', 'Fibrocimento', 'Metálico', 'PVC', 'Laje', 'Solo'];
const PADROES = ['Monofásico', 'Bifásico', 'Trifásico'];
const PAGAMENTOS = ['À vista', 'PRONAF', 'Carta de crédito', 'Financiamento', 'Cartão'];
const RESULTADOS = [
  { id: 'proposta', nome: 'Quer proposta', status: 'visitado' },
  { id: 'documento', nome: 'Faltou documento', status: 'contato' },
  { id: 'pensar', nome: 'Vai pensar', status: 'negociacao' },
  { id: 'fechou', nome: 'Fechou', status: 'fechado' },
  { id: 'ausente', nome: 'Não estava', status: null },
  { id: 'semInteresse', nome: 'Sem interesse', status: 'perdido' },
];

const statusDe = id => STATUS.find(s => s.id === id) || STATUS[0];
const temPonto = c => Number.isFinite(c?.lat) && Number.isFinite(c?.lng);
const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function novoId() {
  const b = crypto.getRandomValues(new Uint8Array(10));
  return Date.now().toString(36) + [...b].map(x => x.toString(36).padStart(2, '0')).join('').slice(0, 12);
}

/* ---------- LINK DO MAPS -> COORDENADA ---------- */

function pontoValido(lat, lng) {
  lat = Number(lat); lng = Number(lng);
  const noBrasil = lat > -34 && lat < 6 && lng > -75 && lng < -32;
  return noBrasil ? { lat: +lat.toFixed(6), lng: +lng.toFixed(6) } : null;
}

const acharUrl = texto => (String(texto ?? '').match(/https?:\/\/[^\s<>"]+/i) || [''])[0].replace(/[).,;]+$/, '');

/* Exato = veio de coordenada ou do GPS. Pino achado pela cidade ou pelo nome do lugar é só aproximado. */
const pontoExato = c => temPonto(c) && !['cidade', 'endereco'].includes(c.precisao);

/* Link do Google Maps ou do Apple Maps sem coordenada à vista: quem resolve é o robô da planilha. */
function ehLinkCurto(texto) {
  return /^https?:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps\/|g\.co\/kgs\/|share\.google\/|(www\.)?google\.com(\.br)?\/maps[/?]|maps\.google\.com(\.br)?[/?]|maps\.apple(\.com)?[/?])/i.test(acharUrl(texto)) && !extrairCoordenada(texto);
}

/* Procura a coordenada dentro do texto colado. Devolve {lat, lng} ou null.
   A ordem importa: "!3d..!4d.." é o pino do lugar; "@.." é só o centro da tela. */
function extrairCoordenada(texto) {
  let t = String(texto ?? '');
  try { t = decodeURIComponent(t.replace(/\+/g, ' ')); } catch { /* tinha % solto: usa como veio */ }
  const n = '(-?\\d{1,2}\\.\\d+)', m = '(-?\\d{1,3}\\.\\d+)';
  const formatos = [
    new RegExp(`!3d${n}!4d${m}`, 'g'),
    new RegExp(`[?&](?:q|query|ll|daddr|destination|sll|coordinate)=(?:loc:)?\\s*${n}\\s*,\\s*${m}`, 'g'),
    new RegExp(`geo:${n},${m}`, 'g'),
    new RegExp(`/(?:search|place|dir)/[^@]*?${n},\\s*${m}`, 'g'),
    new RegExp(`@${n},${m}`, 'g'),
  ];
  for (const f of formatos) {
    const todos = [...t.matchAll(f)];
    if (todos.length) { const u = todos[todos.length - 1], p = pontoValido(u[1], u[2]); if (p) return p; }
  }
  if (/https?:\/\//i.test(t)) return null;           // link sem coordenada: não adivinha
  const gms = [...t.matchAll(/(\d{1,3})\s*°\s*(\d{1,2})\s*['’′]\s*(\d{1,2}(?:[.,]\d+)?)\s*["”″]?\s*([NSLEWO])/gi)];
  if (gms.length >= 2) {
    const [a, b] = gms.map(g => (+g[1] + g[2] / 60 + g[3].replace(',', '.') / 3600) * (/[SWO]/i.test(g[4]) ? -1 : 1));
    return pontoValido(a, b);
  }
  const dec = t.match(/(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{1,3}\.\d{3,})/);
  if (dec) return pontoValido(dec[1], dec[2]);
  const br = t.match(/(-?\d{1,2},\d{3,})\s*[,;\s]\s*(-?\d{1,3},\d{3,})/);
  if (br) return pontoValido(br[1].replace(',', '.'), br[2].replace(',', '.'));
  return null;
}

/* ---------- MUNICÍPIO PELO PONTO (funciona sem internet) ---------- */

function dentroDoAnel(lat, lng, anel) {
  let dentro = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [y1, x1] = anel[i], [y2, x2] = anel[j];
    if ((y1 > lat) !== (y2 > lat) && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) dentro = !dentro;
  }
  return dentro;
}
/* Dentro do contorno é certeza. Na beira do mar e nas divisas o contorno é simplificado,
   então aceita o município mais próximo, desde que esteja a menos de 4 km. */
function municipioDoPonto(lat, lng, lista) {
  const certo = lista.find(m => m.a.some(a => dentroDoAnel(lat, lng, a)));
  if (certo) return certo.n;
  const k = Math.cos(lat * Math.PI / 180) * 111.2; let perto = '', menor = 4;
  for (const m of lista) for (const a of m.a) for (let i = 0; i < a.length; i++) {
    const b = a[i], c = a[(i + 1) % a.length];
    const x1 = (b[1] - lng) * k, y1 = (b[0] - lat) * 111.2, dx = (c[1] - b[1]) * k, dy = (c[0] - b[0]) * 111.2;
    const t = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x1 + t * dx, y1 + t * dy);
    if (d < menor) { menor = d; perto = m.n; }
  }
  return perto;
}
const sedeDoMunicipio = (nome, lista) => {
  const m = lista.find(x => semAcento(x.n) === semAcento(nome));
  return m ? { lat: m.s[0], lng: m.s[1] } : null;
};

/* ---------- DISTÂNCIA E ORDEM DAS VISITAS ---------- */

function distanciaKm(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/* Recebe a partida e as paradas; devolve as paradas na melhor ordem.
   Até 12 paradas testa TODAS as combinações possíveis de um jeito esperto (Held-Karp).
   Acima disso começa pelo vizinho mais próximo e desfaz cruzamentos (2-opt). */
function ordenarVisitas(partida, paradas, voltar = false) {
  const n = paradas.length;
  if (!n) return { ordem: [], km: 0 };
  const pts = [partida || paradas[0], ...paradas];
  const d = pts.map(a => pts.map(b => distanciaKm(a, b)));
  if (!partida) d[0] = d[0].map(() => 0);            // sem partida: pode começar por qualquer uma
  const caminho = n <= 12 ? heldKarp(d, n, voltar && partida) : vizinhoE2opt(d, n, voltar && partida);
  let km = 0, atual = 0;
  for (const i of caminho) { km += d[atual][i]; atual = i; }
  if (voltar && partida) km += d[atual][0];
  return { ordem: caminho.map(i => paradas[i - 1]), km: km * FATOR_ESTRADA };
}

function heldKarp(d, n, voltar) {
  const total = 1 << n;
  const custo = Array.from({ length: total }, () => new Float64Array(n).fill(Infinity));
  const veio = Array.from({ length: total }, () => new Int8Array(n).fill(-1));
  for (let i = 0; i < n; i++) custo[1 << i][i] = d[0][i + 1];
  for (let feitos = 1; feitos < total; feitos++)
    for (let i = 0; i < n; i++) {
      const c = custo[feitos][i];
      if (c === Infinity) continue;
      for (let j = 0; j < n; j++) {
        if (feitos & (1 << j)) continue;
        const prox = feitos | (1 << j), novo = c + d[i + 1][j + 1];
        if (novo < custo[prox][j]) { custo[prox][j] = novo; veio[prox][j] = i; }
      }
    }
  let feitos = total - 1, fim = 0, melhor = Infinity;
  for (let i = 0; i < n; i++) {
    const c = custo[feitos][i] + (voltar ? d[i + 1][0] : 0);
    if (c < melhor) { melhor = c; fim = i; }
  }
  const ordem = [];
  while (fim >= 0) { ordem.push(fim + 1); const antes = veio[feitos][fim]; feitos ^= 1 << fim; fim = antes; }
  return ordem.reverse();
}

function vizinhoE2opt(d, n, voltar) {
  const faltam = new Set(Array.from({ length: n }, (_, i) => i + 1));
  const cam = [0];
  while (faltam.size) {
    const atual = cam[cam.length - 1];
    const prox = [...faltam].reduce((a, b) => (d[atual][b] < d[atual][a] ? b : a));
    cam.push(prox); faltam.delete(prox);
  }
  const custo = c => c.reduce((s, x, i) => s + (i ? d[c[i - 1]][x] : 0), 0) + (voltar ? d[c[c.length - 1]][0] : 0);
  let melhor = custo(cam), mudou = true;
  while (mudou) {
    mudou = false;
    for (let i = 1; i < cam.length - 1; i++)
      for (let j = i + 1; j < cam.length; j++) {
        const novo = [...cam.slice(0, i), ...cam.slice(i, j + 1).reverse(), ...cam.slice(j + 1)];
        const c = custo(novo);
        if (c < melhor - 1e-9) { cam.splice(0, cam.length, ...novo); melhor = c; mudou = true; }
      }
  }
  return cam.slice(1);
}

/* O pedido original do Cristiano: "quem mais está perto de onde eu já vou?" */
function pertoDe(pontos, clientes, raioKm) {
  const ids = new Set(pontos.map(p => p.id));
  return clientes
    .filter(c => temPonto(c) && !ids.has(c.id) && !c.excluido && !ENCERRADOS.includes(c.status))
    .map(c => {
      const ref = pontos.filter(temPonto).map(p => ({ p, km: distanciaKm(p, c) })).sort((a, b) => a.km - b.km)[0];
      return ref && { cliente: c, km: ref.km, perto: ref.p };
    })
    .filter(x => x && x.km <= raioKm)
    .sort((a, b) => a.km - b.km);
}

/* ---------- LINKS DE NAVEGAÇÃO ---------- */

const coord = p => `${p.lat},${p.lng}`;
const linkMaps = p => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coord(p))}&travelmode=driving`;
const linkWaze = p => `https://waze.com/ul?ll=${encodeURIComponent(coord(p))}&navigate=yes`;

/* Um link do Maps aceita até 9 paradas + destino. Passou disso, vira parte 1, parte 2... */
function linksDaRota(partida, ordem, voltar = false) {
  const alvo = voltar && partida ? [...ordem, partida] : [...ordem];
  const links = [];
  let origem = partida;
  while (alvo.length) {
    const bloco = alvo.splice(0, MAX_PARADAS_LINK + 1), destino = bloco.pop();
    const q = ['api=1', 'travelmode=driving'];
    if (origem) q.push('origin=' + encodeURIComponent(coord(origem)));
    q.push('destination=' + encodeURIComponent(coord(destino)));
    if (bloco.length) q.push('waypoints=' + encodeURIComponent(bloco.map(coord).join('|')));
    links.push('https://www.google.com/maps/dir/?' + q.join('&'));
    origem = destino;
  }
  return links;
}

/* ---------- DATAS (sempre no fuso do celular) ---------- */

const doisDig = n => String(n).padStart(2, '0');
const dataLocal = (d = new Date()) => `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`;
function somarDias(iso, dias) { const [a, m, d] = iso.split('-').map(Number); return dataLocal(new Date(a, m - 1, d + dias)); }
function dataBr(iso) { return iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''; }
function diasEntre(de, ate) {
  const p = s => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d); };
  return Math.round((p(ate) - p(de)) / 864e5);
}
function textoRetorno(iso, hoje = dataLocal()) {
  const n = diasEntre(hoje, iso);
  if (n < -1) return `atrasado há ${-n} dias`;
  return n === -1 ? 'era ontem' : n === 0 ? 'é hoje' : n === 1 ? 'é amanhã' : `em ${n} dias`;
}

/* ---------- TELEFONE, VALIDAÇÃO E MENSAGENS ---------- */

function telefoneWhats(tel) {
  let n = String(tel ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (n.length === 10 || n.length === 11) n = '55' + n;
  return /^55\d{10,11}$/.test(n) ? n : '';
}

function validarCliente(c) {
  const erros = {};
  if (!String(c.nome ?? '').trim()) erros.nome = 'Escreva o nome do cliente.';
  if (c.telefone && !telefoneWhats(c.telefone)) erros.telefone = 'Telefone com DDD, por exemplo 27 99999-0000.';
  if (!temPonto(c) && !c.link && !c.cidade) erros.link = 'Cole a localização ou escolha a cidade.';
  return erros;
}

function faltaParaDcn(c) {
  const pede = { nome: 'nome', telefone: 'telefone', cpf: 'CPF ou CNPJ', cidade: 'cidade', consumo: 'consumo em kWh', telhado: 'telhado', padrao: 'padrão', pagamento: 'forma de pagamento' };
  const falta = Object.keys(pede).filter(k => !String(c[k] ?? '').trim()).map(k => pede[k]);
  if (!pontoExato(c)) falta.push('localização exata');
  return falta;
}

function mensagemDcn(c, vendedor = 'Cristiano') {
  const l = [`*CLIENTE FECHADO - ${String(c.nome).trim().toUpperCase()}*`, `Representante: ${vendedor}`, ''];
  const campo = (r, v) => { if (String(v ?? '').trim()) l.push(`*${r}:* ${v}`); };
  campo('CPF/CNPJ', c.cpf); campo('Telefone', c.telefone);
  campo('Endereço', [c.endereco, c.cidade].filter(Boolean).join(', '));
  campo('Referência', c.referencia);
  if (pontoExato(c)) campo('Localização', `https://maps.google.com/?q=${coord(c)}`);
  campo('Instalação (UC)', c.instalacao); campo('Consumo médio', c.consumo && `${c.consumo} kWh`);
  campo('Conta de luz', c.contaLuz && `R$ ${c.contaLuz}`); campo('Telhado', c.telhado);
  campo('Padrão', c.padrao); campo('Pagamento', c.pagamento); campo('Observações', c.observacoes);
  return l.join('\n');
}
const linkWhatsTexto = texto => 'https://wa.me/?text=' + encodeURIComponent(texto);

/* ---------- RESUMO DA SEMANA E PLANILHA ---------- */

function resumoPeriodo(clientes, visitas, de, ate) {
  const no = iso => iso && dataLocal(new Date(iso)) >= de && dataLocal(new Date(iso)) <= ate;
  const v = visitas.filter(x => !x.excluido && no(x.em));
  const vivos = clientes.filter(c => !c.excluido);
  return {
    visitas: v.length, clientesVisitados: new Set(v.map(x => x.clienteId)).size,
    novos: vivos.filter(c => no(c.criadoEm)).length,
    fechados: vivos.filter(c => no(c.fechadoEm)).length,
    retornosAtrasados: vivos.filter(c => c.retorno && c.retorno < ate && !ENCERRADOS.includes(c.status)).length,
  };
}

function paraCsv(linhas, colunas) {
  const cel = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + [colunas.join(';'), ...linhas.map(l => colunas.map(c => cel(l[c])).join(';'))].join('\r\n');
}

if (typeof module !== 'undefined') module.exports = {
  STATUS, ENCERRADOS, RESULTADOS, FATOR_ESTRADA, KMH_MEDIA, statusDe, temPonto, pontoExato, semAcento, novoId, acharUrl, ehLinkCurto,
  extrairCoordenada, municipioDoPonto, sedeDoMunicipio, distanciaKm, ordenarVisitas, vizinhoE2opt, pertoDe, linkMaps, linkWaze,
  linksDaRota, dataLocal, somarDias, dataBr, diasEntre, textoRetorno, telefoneWhats, validarCliente, faltaParaDcn,
  mensagemDcn, linkWhatsTexto, resumoPeriodo, paraCsv,
};
