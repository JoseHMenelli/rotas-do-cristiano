/* TELAS DO APP. Cada função desenhaXxx() monta uma tela com o que está na memória (S)
   e cada função em ACOES é o que acontece quando ele toca num botão com data-acao="...". */

const VERSAO = '1.0.0';
const $ = s => document.querySelector(s);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IC = {
  rota: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-6h6"/>',
  mapa: '<path d="M9 4 3 6.500v13L9 17l6 3 6-2.500v-13L15 7 9 4zM9 4v13M15 7v13"/>', gente: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.500M18 14.500c2 .8 3.2 2.6 3.5 5.5"/>',
  ajuste: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', mais: '<path d="M12 5v14M5 12h14"/>',
  fone: '<path d="M5 4h4l1.5 5L8 10.500a12 12 0 0 0 5.5 5.500L15 13.500l5 1.500v4c0 1-1 1.5-2 1.500C10.5 20 4 13.5 3.5 6c0-1 .5-2 1.5-2z"/>',
  zap: '<path d="M4 20l1.2-4A8 8 0 1 1 8 18.900L4 20z"/><path d="M9 9.500c.3 2.5 2.5 4.7 5 5"/>', ir: '<path d="M21 3 3 10.500l7 3.5 3.5 7L21 3z"/>', ok: '<path d="m5 12.5 4.5 4.500L19 7.5"/>',
  mira: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.500v4M12 17.500v4M2.5 12h4M17.5 12h4"/>', cima: '<path d="m6 14.5 6-6 6 6"/>', baixo: '<path d="m6 9.5 6 6 6-6"/>', foto: '<path d="M4 8h3.500L9 5.500h6L16.5 8H20v11H4z"/><circle cx="12" cy="13" r="3.3"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

const S = { clientes: [], visitas: [], aba: 'hoje', dia: 'hoje', busca: '', filtro: 'ativos', filtroMapa: 'todos', partida: null, voltar: false, raio: 8, vendedor: 'Cristiano', rotas: {}, ativo: false, procuracao: false };
const cliente = id => S.clientes.find(c => c.id === id);
const vivos = () => S.clientes.filter(c => !c.excluido);
const visitasDe = id => S.visitas.filter(v => v.clienteId === id && !v.excluido).sort((a, b) => b.em.localeCompare(a.em));
const diaEscolhido = () => (S.dia === 'amanha' ? somarDias(dataLocal(), 1) : dataLocal());
const visitadoNoDia = (c, dia) => S.visitas.some(v => v.clienteId === c.id && !v.excluido && dataLocal(new Date(v.em)) === dia);
const doDia = dia => vivos().filter(c => c.visitarEm === dia);

/* ---------- INÍCIO ---------- */

async function carregar() {
  [S.clientes, S.visitas] = await Promise.all([Banco.ler('clientes'), Banco.ler('visitas')]);
  for (const k of ['partida', 'voltar', 'raio', 'vendedor', 'rotas', 'procuracao']) S[k] = await Banco.config(k, S[k]);
  S.ativo = !!(await Banco.config('ativacao'));
}

async function iniciar() {
  await Banco.abrir(window.DEMO ? 'rotas-demonstracao' : undefined);
  if (window.DEMO && !(await Banco.ler('clientes')).length) await window.DEMO(Banco);
  await lerAtivacaoDoLink();
  await carregar();
  $('#abas').innerHTML = [['hoje', 'rota', 'Hoje'], ['mapa', 'mapa', 'Mapa'], ['novo', 'mais', ''], ['clientes', 'gente', 'Clientes'], ['mais', 'ajuste', 'Mais']]
    .map(([a, i, t]) => a === 'novo' ? `<button class="mais" data-acao="novo" aria-label="Novo cliente"><span>${ic(i)}</span></button>` : `<button data-acao="aba" data-id="${a}">${ic(i)}${t}</button>`).join('');
  $('#ondeEstou').innerHTML = ic('mira');
  Sincronia.escutar(async e => { desenhaSinal(e); if (e.situacao === 'emDia') { await carregar(); desenhar(); } });
  desenhar(); desenhaSinal(Sincronia.estado);
  navigator.storage?.persist?.().catch(() => {});       // pede ao celular para não apagar os dados
  if (!window.DEMO) {
    Sincronia.agora();
    addEventListener('online', Sincronia.agora); addEventListener('offline', Sincronia.agora);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { desenhar(); Sincronia.agora(); } });
    registrarServiceWorker();
  }
}

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(r => r.addEventListener('updatefound', () => {
    r.installing.addEventListener('statechange', e => { if (e.target.state === 'installed' && tinha) recado('Há uma versão nova do app.', 'Atualizar', () => location.reload()); });
  })).catch(() => {});
}

/* O código de ativação junta o endereço da planilha e a chave. Vem pelo link (#ativar=...) ou colado em Mais. */
async function lerAtivacaoDoLink() {
  const m = location.hash.match(/ativar=([\w-]+)/);
  if (!m) return;
  history.replaceState(null, '', location.pathname);
  await ativar(m[1]).catch(() => {});
}
async function ativar(codigo) {
  const limpo = codigo.trim().replace(/^.*ativar=/, '');
  let a;
  try { a = JSON.parse(atob(limpo.replace(/-/g, '+').replace(/_/g, '/'))); } catch { throw new Error('Esse código não está completo. Copie de novo, inteiro.'); }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(a.u) && !(location.hostname === 'localhost' && /^http:\/\/localhost/.test(a.u))) throw new Error('Esse código não é da planilha do app.');
  const antiga = await Banco.config('ativacao');
  await Banco.salvarConfig('ativacao', { url: a.u, chave: a.k });
  if (antiga?.url !== a.u) await Banco.salvarConfig('rev', 0);
}

/* ---------- DESENHO GERAL ---------- */

function desenhar() {
  const nomes = { hoje: S.dia === 'amanha' ? 'Amanhã' : 'Hoje', mapa: 'Mapa', clientes: 'Clientes', mais: 'Mais' };
  $('#titulo').textContent = nomes[S.aba];
  document.querySelectorAll('#abas [data-id]').forEach(b => b.dataset.id === S.aba ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  for (const t of ['hoje', 'mapa', 'clientes', 'mais']) $('#tela-' + t).hidden = t !== S.aba;
  ({ hoje: desenhaHoje, mapa: desenhaMapa, clientes: desenhaClientes, mais: desenhaMais })[S.aba]();
}

function desenhaSinal({ situacao, pendentes }) {
  const b = $('#sinal'), n = pendentes;
  const [t, alerta] = window.DEMO ? ['Demonstração', false]
    : situacao === 'enviando' ? ['Enviando', false] : situacao === 'emDia' ? ['Em dia', false]
    : situacao === 'guardado' ? [`${n || 1} a enviar`, false]
    : situacao === 'semSinal' ? [n ? `Sem sinal, ${n} a enviar` : 'Sem sinal', true]
    : situacao === 'erro' ? [n ? `${n} a enviar` : 'Tentar de novo', true]
    : situacao === 'desligado' ? ['Só neste celular', true] : ['', false];
  b.className = (alerta ? 'alerta ' : '') + (situacao === 'enviando' ? 'girando' : '');
  b.innerHTML = t ? `<i></i>${t}` : ''; b.hidden = !t;
}

let relogioRecado;
function recado(texto, botao, aoTocar) {
  const d = document.createElement('div'); d.textContent = texto;
  if (botao) { const b = document.createElement('button'); b.textContent = botao; b.onclick = () => { $('#recado').replaceChildren(); aoTocar(); }; d.append(b); }
  $('#recado').replaceChildren(d); clearTimeout(relogioRecado);
  relogioRecado = setTimeout(() => $('#recado').replaceChildren(), botao ? 9000 : 3800);
}

/* ---------- TELA HOJE ---------- */

function rotaDoDia(dia) {
  const lista = doDia(dia).filter(c => !visitadoNoDia(c, dia));
  const comPonto = lista.filter(temPonto), semPonto = lista.filter(c => !temPonto(c));
  const chave = comPonto.map(c => `${c.id}@${c.lat},${c.lng}`).sort().join('|') + '#' + (S.partida ? coord(S.partida) : '') + S.voltar;
  const guardada = S.rotas[dia];
  if (guardada?.chave === chave) {
    const ordem = guardada.ids.map(cliente).filter(Boolean);
    if (ordem.length === comPonto.length) return { ...guardada, ordem, semPonto };
  }
  const { ordem, km } = ordenarVisitas(S.partida, comPonto, S.voltar);
  const nova = { chave, ids: ordem.map(c => c.id), km, min: km / KMH_MEDIA * 60, fonte: 'celular' };
  S.rotas = { ...Object.fromEntries(Object.entries(S.rotas).filter(([d]) => d >= dataLocal())), [dia]: nova };
  Banco.salvarConfig('rotas', S.rotas);
  if (ordem.length > 1) pedirRotaAoGoogle(dia, nova, ordem);
  return { ...nova, ordem, semPonto };
}

/* Com sinal, confere a ordem com as estradas de verdade. Se falhar, vale a do celular. */
async function pedirRotaAoGoogle(dia, base, paradas) {
  if (window.DEMO || !S.ativo || !navigator.onLine || !S.partida || paradas.length > 9) return;
  try {
    const r = await Sincronia.chamar({ acao: 'rota', partida: S.partida, voltar: S.voltar, paradas: paradas.map(({ id, lat, lng }) => ({ id, lat, lng })) });
    if (S.rotas[dia]?.chave !== base.chave || S.rotas[dia].fonte === 'mao') return;
    S.rotas[dia] = { ...base, ids: r.ordem, km: r.km, min: r.min, fonte: 'google' };
    await Banco.salvarConfig('rotas', S.rotas);
    if (S.aba === 'hoje' || S.aba === 'mapa') desenhar();
  } catch { /* fica a ordem do celular */ }
}

const horas = min => min < 60 ? `${Math.max(1, Math.round(min))} min` : `${Math.floor(min / 60)}h${doisDig(Math.round(min % 60))}`;

function desenhaHoje() {
  const hoje = dataLocal(), dia = diaEscolhido(), r = rotaDoDia(dia), ehHoje = dia === hoje;
  const feitos = doDia(dia).filter(c => visitadoNoDia(c, dia));
  const atrasouVisita = ehHoje ? vivos().filter(c => c.visitarEm && c.visitarEm < hoje && !visitadoNoDia(c, c.visitarEm) && !ENCERRADOS.includes(c.status)) : [];
  const retornos = vivos().filter(c => c.retorno && c.retorno <= dia && c.visitarEm !== dia && !ENCERRADOS.includes(c.status)).sort((a, b) => a.retorno.localeCompare(b.retorno));
  const perto = pertoDe(r.ordem, vivos().filter(c => c.visitarEm !== dia), S.raio).slice(0, 5);
  const passar = vivos().filter(c => c.status === 'fechado');
  let h = `<div class="seg"><button data-acao="dia" data-id="hoje" aria-pressed="${ehHoje}">Hoje</button><button data-acao="dia" data-id="amanha" aria-pressed="${!ehHoje}">Amanhã</button></div>`;

  if (r.ordem.length) {
    const links = linksDaRota(S.partida, r.ordem, S.voltar);
    const fonte = { google: 'pelas estradas, com o Google Maps', celular: 'estimativa do celular', mao: 'ordem ajustada por você' }[r.fonte];
    h += `<div class="rota"><b>${r.ordem.length} ${r.ordem.length === 1 ? 'visita' : 'visitas'}${r.ordem.length > 1 || S.partida ? `, ${Math.max(1, Math.round(r.km))} km` : ''}</b>
      <p>${r.ordem.length > 1 || S.partida ? `Cerca de ${horas(r.min)} dirigindo, ${fonte}` : 'Marque mais clientes para montar a rota'}</p>
      ${links.map((l, i) => `<a class="b g" href="${esc(l)}" target="_blank" rel="noopener">${ic('ir')}${links.length > 1 ? `Abrir parte ${i + 1} no Google Maps` : 'Abrir rota no Google Maps'}</a>`).join('')}
      <button class="troca" data-acao="partida">${S.partida ? `Saindo de ${esc(S.partida.nome)}${S.voltar ? ', com volta' : ''}. Mudar` : 'Escolher de onde você sai'}</button></div>`;
  }
  if (perto.length) h += `<div class="dica"><h2>${perto.length === 1 ? 'Tem mais 1 cliente perto do seu caminho' : `Tem mais ${perto.length} clientes perto do seu caminho`}</h2>
    ${perto.map(p => `<div class="item"><span><span class="nome">${esc(p.cliente.nome)}</span><span class="sub">${longe(p)} de ${esc(p.perto.nome)}</span></span><button class="b" data-acao="marcar" data-id="${p.cliente.id}" data-dia="${dia}">Incluir</button></div>`).join('')}</div>`;
  if (r.ordem.length || r.semPonto.length) h += `<ul class="lista">${[...r.ordem, ...r.semPonto].map((c, i) => cartaoVisita(c, i, r.ordem.length)).join('')}</ul>`;
  if (passar.length && ehHoje) h += grupo('Falta passar para a DCN', passar.map(c => itemCliente(c)));
  if (atrasouVisita.length) h += grupo('Ficou para trás', atrasouVisita.map(c => itemCliente(c, `era para ${dataBr(c.visitarEm)}`, `<button class="b" data-acao="marcar" data-id="${c.id}" data-dia="${dia}">Hoje</button>`)));
  if (retornos.length) h += grupo('Retornos combinados', retornos.map(c => itemCliente(c, `<span class="tempo ${c.retorno < hoje ? 'late' : ''}">${textoRetorno(c.retorno)}</span>${c.proximoPasso ? ', ' + esc(c.proximoPasso) : ''}`, `<button class="b" data-acao="marcar" data-id="${c.id}" data-dia="${dia}">Incluir</button>`)));
  if (feitos.length) h += grupo('Já visitados', feitos.map(c => itemCliente(c, esc(visitasDe(c.id)[0]?.resultado || ''))));
  if (!doDia(dia).length) {
    const total = vivos().length;
    h = h.replace('</div>', '</div>' + `<div class="vazio">${desenhoVazio}<h2>${total ? `Nenhuma visita marcada para ${ehHoje ? 'hoje' : 'amanhã'}` : 'Comece pelo primeiro cliente'}</h2><p>${total ? 'Escolha no mapa quem fica perto e toque em Visitar.' : 'Copie a localização que ele mandou no WhatsApp e toque no botão abaixo.'}</p>
      <button class="b cheio" data-acao="${total ? 'aba' : 'novo'}" data-id="mapa">${total ? 'Escolher no mapa' : 'Cadastrar cliente'}</button></div>`);
  }
  $('#tela-hoje').innerHTML = h;
}
const kmTxt = km => km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : `${km.toFixed(1).replace('.', ',')} km`;
const longe = x => x.cliente.precisao === 'cidade' || x.perto.precisao === 'cidade' ? (x.cliente.cidade === x.perto.cidade ? 'na mesma cidade' : 'na cidade vizinha') : `a ${kmTxt(x.km)}`;
const grupo = (t, itens) => `<h2 class="grupo">${t}<small>${itens.length}</small></h2><ul class="lista">${itens.map(i => `<li>${i}</li>`).join('')}</ul>`;
const desenhoVazio = '<svg viewBox="0 0 170 96" aria-hidden="true"><path d="M8 84c30-4 24-34 54-34s26 26 52 20 18-34 44-36" fill="none" stroke="#9dbdd9" stroke-width="5" stroke-dasharray="2 11" stroke-linecap="round"/><path d="M62 10a14 14 0 0 0-14 14c0 11 14 24 14 24s14-13 14-24a14 14 0 0 0-14-14z" fill="#1b5fa8"/><circle cx="62" cy="24" r="5" fill="#fff"/><path d="M150 2a11 11 0 0 0-11 11c0 9 11 19 11 19s11-10 11-19a11 11 0 0 0-11-11z" fill="#0aa8e0"/><circle cx="150" cy="13" r="4" fill="#fff"/></svg>';

function cartaoVisita(c, i, total) {
  const p = temPonto(c);
  return `<li><div class="item"><span class="num">${p ? i + 1 : '?'}</span><button class="item" style="padding:0;display:block" data-acao="ficha" data-id="${c.id}"><span class="nome">${esc(c.nome)}</span><span class="sub">${esc([c.cidade, c.referencia].filter(Boolean).join(', ') || 'Sem localização ainda')}</span></button>
    ${p && total > 1 ? `<span class="setas"><button data-acao="subir" data-id="${c.id}" ${i ? '' : 'disabled'} aria-label="Visitar ${esc(c.nome)} antes">${ic('cima')}</button><button data-acao="descer" data-id="${c.id}" ${i < total - 1 ? '' : 'disabled'} aria-label="Visitar ${esc(c.nome)} depois">${ic('baixo')}</button></span>` : ''}</div>
    <div class="fila">${p ? `<a class="b" href="${esc(linkWaze(c))}" target="_blank" rel="noopener">Waze</a>` : ''}${telefoneWhats(c.telefone) ? `<a class="b" href="tel:+${telefoneWhats(c.telefone)}">Ligar</a>` : ''}<button class="b cheio" data-acao="visita" data-id="${c.id}">Registrar visita</button></div></li>`;
}
function itemCliente(c, sub, lado = '') {
  return `<div class="item"><i class="bola" style="background:${statusDe(c.status).cor}"></i><button class="item" style="padding:0;display:block" data-acao="ficha" data-id="${c.id}"><span class="nome">${esc(c.nome)}</span><span class="sub">${sub ?? esc([c.cidade, statusDe(c.status).nome].filter(Boolean).join(', '))}</span></button>${lado}</div>`;
}

/* ---------- MAPA E CLIENTES ---------- */

const GRUPOS_MAPA = { todos: ['Todos', () => true], abertos: ['Em aberto', c => !ENCERRADOS.includes(c.status)], proposta: ['Com proposta', c => ['visitado', 'proposta', 'negociacao'].includes(c.status)], fechados: ['Fechados', c => ['fechado', 'entregue'].includes(c.status)] };

function desenhaMapa() {
  if (!Mapa.pronto()) Mapa.iniciar($('#mapa'));
  $('#filtroMapa').innerHTML = Object.entries(GRUPOS_MAPA).map(([k, [t]]) => `<button class="ficha" data-acao="filtroMapa" data-id="${k}" aria-pressed="${S.filtroMapa === k}">${t}</button>`).join('');
  const r = rotaDoDia(diaEscolhido());
  Mapa.desenhar(vivos().filter(GRUPOS_MAPA[S.filtroMapa][1]), r.ordem, S.partida, cartaoNoMapa);
}
function cartaoNoMapa(id) {
  const c = cliente(id), hoje = dataLocal(), am = somarDias(hoje, 1);
  const n = pertoDe([c], vivos(), S.raio).length;
  $('#cartaoMapa').innerHTML = `<div class="lista">${itemCliente(c, `${esc([c.cidade, statusDe(c.status).nome].filter(Boolean).join(', '))}${n ? `<br>${n === 1 ? 'Mais 1 cliente' : `Mais ${n} clientes`} a menos de ${S.raio} km` : ''}`, '<button class="b" data-acao="fecharCartao" aria-label="Fechar">OK</button>')}
    <div class="fila">${[[hoje, 'hoje'], [am, 'amanhã']].map(([d, t]) => c.visitarEm === d ? `<button class="b" data-acao="desmarcar" data-id="${id}">Tirar de ${t}</button>` : `<button class="b cheio" data-acao="marcar" data-id="${id}" data-dia="${d}">Visitar ${t}</button>`).join('')}</div></div>`;
}

const FILTROS = { ativos: ['Em aberto', c => !ENCERRADOS.includes(c.status)], retorno: ['Com retorno', c => c.retorno && !ENCERRADOS.includes(c.status)], semPonto: ['Sem localização', c => !temPonto(c) || c.precisao === 'cidade'], fechados: ['Fechados', c => ['fechado', 'entregue'].includes(c.status)], fora: ['Pausados e perdidos', c => ['pausado', 'perdido'].includes(c.status)], todos: ['Todos', () => true] };

function desenhaClientes() {
  if (!$('#busca')) $('#tela-clientes').innerHTML = '<div class="campo" style="margin-bottom:10px"><input id="busca" type="search" placeholder="Buscar nome, cidade ou telefone" aria-label="Buscar cliente"></div><div id="filtros" class="opcoes" style="flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding-bottom:4px"></div><div id="achados"></div>';
  $('#filtros').innerHTML = Object.entries(FILTROS).map(([k, [t, f]]) => `<button class="ficha" data-acao="filtro" data-id="${k}" aria-pressed="${S.filtro === k}">${t} ${vivos().filter(f).length}</button>`).join('');
  desenhaAchados();
}
function desenhaAchados() {
  const q = semAcento(S.busca), num = q.replace(/\D/g, '');
  const lista = vivos().filter(q ? c => semAcento([c.nome, c.cidade, c.endereco, c.referencia].join(' ')).includes(q) || (num.length > 3 && String(c.telefone).replace(/\D/g, '').includes(num)) : FILTROS[S.filtro][1]);
  const porCidade = Map.groupBy ? Map.groupBy(lista, c => c.cidade || 'Sem cidade') : lista.reduce((m, c) => m.set(c.cidade || 'Sem cidade', [...(m.get(c.cidade || 'Sem cidade') || []), c]), new Map());
  $('#achados').innerHTML = [...porCidade].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([cid, cs]) => grupo(esc(cid), cs.sort((a, b) => a.nome.localeCompare(b.nome)).map(c => itemCliente(c, `${statusDe(c.status).nome}${c.retorno && !ENCERRADOS.includes(c.status) ? `, retorno ${textoRetorno(c.retorno)}` : ''}`)))).join('')
    || `<div class="vazio"><h2>${q ? 'Não achei esse cliente' : 'Nada por aqui'}</h2><p>${q ? 'Confira o nome ou cadastre um novo.' : 'Escolha outro filtro acima.'}</p></div>`;
}

/* ---------- FOLHAS (telas que sobem por cima) ---------- */

let folhaAtual = null, focoAntes = null;
function abrirFolha(titulo, corpo, pe = '', dados = {}) {
  if ($('#folha').hidden) focoAntes = document.activeElement;
  folhaAtual = dados;
  $('#folha').innerHTML = `<header><button data-acao="fecharFolha">Voltar</button><h2 id="tituloFolha" tabindex="-1">${esc(titulo)}</h2><span style="width:64px"></span></header><div class="corpo">${corpo}</div>${pe ? `<div class="pe">${pe}</div>` : ''}`;
  $('#folha').setAttribute('aria-labelledby', 'tituloFolha');
  $('#folha').hidden = false; $('#tituloFolha').focus({ preventScroll: true });
}
function fecharFolha() { $('#folha').hidden = true; $('#folha').innerHTML = ''; folhaAtual = null; focoAntes?.focus?.({ preventScroll: true }); desenhar(); }

const campo = (id, rotulo, valor = '', attrs = '', dica = '') => `<div class="campo"><label for="${id}">${rotulo}</label><input id="${id}" name="${id}" value="${esc(valor)}" ${attrs}>${dica ? `<small>${dica}</small>` : ''}<div class="erro" id="erro-${id}"></div></div>`;
const opcoes = (nome, rotulo, lista, valor) => `<div class="campo"><span class="r" id="r-${nome}">${rotulo}</span><div class="opcoes" role="group" aria-labelledby="r-${nome}" data-opcao="${nome}">${lista.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<button type="button" class="ficha" data-acao="opcao" data-id="${esc(v)}" aria-pressed="${v === valor}">${esc(t)}</button>`; }).join('')}</div></div>`;
const seletorCidade = v => `<div class="campo"><label for="cidade">Cidade</label><select id="cidade" name="cidade"><option value="">Escolher</option>${MUNICIPIOS_ES.map(m => `<option ${m.n === v ? 'selected' : ''}>${esc(m.n)}</option>`).join('')}</select></div>`;
const campoLocal = (id, valor = '') => `<div class="campo"><label for="${id}">Localização</label><div class="colar"><input id="${id}" name="${id}" value="${esc(valor)}" placeholder="Cole o link do WhatsApp" autocomplete="off" autocapitalize="off"><button type="button" class="b" data-acao="colar" data-id="${id}">Colar</button></div><span class="achou" id="achou"></span><div class="erro" id="erro-${id}"></div><button type="button" class="b" style="width:100%;margin-top:9px" data-acao="usarGps" data-id="${id}">${ic('mira')}Estou no cliente, usar minha localização</button></div>`;

function lerCampos() {
  const d = {};
  $('#folha').querySelectorAll('[name]').forEach(e => { d[e.name] = e.value.trim(); });
  $('#folha').querySelectorAll('[data-opcao]').forEach(g => { d[g.dataset.opcao] = g.querySelector('[aria-pressed=true]')?.dataset.id || ''; });
  return d;
}

function folhaCliente(c = {}) {
  const novo = !c.id;
  if (novo) { try { c = { ...JSON.parse(localStorage.rascunho || '{}') }; } catch { c = {}; } }
  abrirFolha(novo ? 'Novo cliente' : 'Editar cliente', `
    ${campoLocal('link', c.link)}
    ${campo('nome', 'Nome', c.nome, 'autocomplete="off" autocapitalize="words"')}
    ${campo('telefone', 'WhatsApp', c.telefone, 'type="tel" inputmode="tel" autocomplete="off"')}
    ${seletorCidade(c.cidade)}
    ${opcoes('origem', 'Quem passou', ORIGENS, c.origem)}
    ${opcoes('prioridade', 'Interesse', ['Quente', 'Morno', 'Frio'], c.prioridade)}
    ${campo('referencia', 'Ponto de referência', c.referencia, 'placeholder="Depois da ponte, porteira azul"')}
    ${novo ? '' : `${campo('endereco', 'Endereço', c.endereco)}${opcoes('status', 'Situação', STATUS.map(s => [s.id, s.nome]), c.status)}
    ${campo('retorno', 'Data de retorno', c.retorno, 'type="date"')}${campo('proximoPasso', 'Próximo passo', c.proximoPasso)}
    <h3 class="grupo">Dados para o projeto</h3>${camposSolar(c)}
    <button type="button" class="b perigo" style="width:100%" data-acao="excluir" data-id="${c.id}">Excluir cliente</button>`}`,
    '<button class="b cheio g" data-acao="salvarCliente">Salvar cliente</button>', { tipo: 'cliente', id: c.id, novo });
  if (c.link) conferirLocal('link');
}
const camposSolar = c => `<div class="duas">${campo('consumo', 'Consumo (kWh/mês)', c.consumo, 'inputmode="numeric"')}${campo('contaLuz', 'Conta de luz (R$)', c.contaLuz, 'inputmode="decimal"')}</div>${campo('instalacao', 'Instalação (UC)', c.instalacao, 'inputmode="numeric"')}
  ${opcoes('telhado', 'Telhado', TELHADOS, c.telhado)}${opcoes('padrao', 'Padrão de entrada', PADROES, c.padrao)}${opcoes('pagamento', 'Pagamento', PAGAMENTOS, c.pagamento)}
  <div class="campo"><label for="observacoes">Observações</label><textarea id="observacoes" name="observacoes">${esc(c.observacoes)}</textarea></div>`;

/* Mostra na hora se o link já virou ponto no mapa. */
function conferirLocal(id) {
  const t = $('#' + id).value, p = extrairCoordenada(t), a = $('#achou');
  a.className = 'achou';
  if (p) { const m = municipioDoPonto(p.lat, p.lng, MUNICIPIOS_ES); a.textContent = m ? `Localização certa: ${m}` : 'Localização certa'; const s = $('#cidade'); if (s && m) s.value = m; }
  else if (ehLinkCurto(t)) { a.classList.add('espera'); a.textContent = S.ativo ? 'O pino aparece assim que houver sinal.' : 'Link curto: precisa da planilha ligada para virar pino.'; }
  else a.textContent = '';
  if (folhaAtual) folhaAtual.ponto = p;
  return p;
}

async function salvarCliente() {
  const d = lerCampos(), antes = cliente(folhaAtual.id), agora = new Date().toISOString();
  const c = { status: 'novo', ...(antes || { id: novoId(), criadoEm: agora }), ...d };
  const p = extrairCoordenada(d.link);
  if (p && d.link !== antes?.link) Object.assign(c, p, { precisao: folhaAtual.gps ? 'gps' : 'link' });
  else if (d.link !== (antes?.link || '') && !p) { delete c.lat; delete c.lng; c.precisao = ''; }
  if (!temPonto(c) && !ehLinkCurto(c.link) || (c.precisao === 'cidade' && c.cidade !== antes?.cidade)) { const s = sedeDoMunicipio(c.cidade, MUNICIPIOS_ES); if (s) Object.assign(c, s, { precisao: 'cidade' }); }
  const erros = validarCliente(c);
  $('#folha').querySelectorAll('.erro').forEach(e => { const k = e.id.slice(5); e.textContent = erros[k] || ''; $('#' + k)?.setAttribute('aria-invalid', !!erros[k]); });
  if (Object.keys(erros).length) return $('#' + Object.keys(erros)[0])?.focus();
  if (c.status === 'fechado' && !c.fechadoEm) c.fechadoEm = agora;
  await gravarCliente(c);
  if (folhaAtual.novo) try { delete localStorage.rascunho; } catch { /* sem armazenamento */ }
  const n = temPonto(c) && c.precisao !== 'cidade' ? pertoDe([c], vivos(), S.raio).length : 0;
  if (antes) folhaFicha(c.id); else fecharFolha();
  recado(antes ? 'Alterações salvas' : n ? `Salvo. ${n === 1 ? 'Há 1 cliente' : `Há ${n} clientes`} a menos de ${S.raio} km dele.` : 'Cliente salvo');
}
async function gravarCliente(c, extras) {
  await Sincronia.salvar('clientes', c, extras);
  const i = S.clientes.findIndex(x => x.id === c.id); if (i < 0) S.clientes.push(c); else S.clientes[i] = c;
  if (!window.DEMO) Sincronia.daquiAPouco();
}

/* ---------- FICHA ---------- */

function folhaFicha(id) {
  const c = cliente(id), s = statusDe(c.status), hoje = dataLocal(), tel = telefoneWhats(c.telefone), p = temPonto(c);
  const linha = (r, v) => String(v ?? '').trim() ? `<dt>${r}</dt><dd>${v}</dd>` : '';
  const dados = [linha('Interesse', esc(c.prioridade)), linha('Quem passou', esc(c.origem)), linha('Endereço', esc(c.endereco)), linha('Referência', esc(c.referencia)), linha('Consumo', c.consumo && esc(c.consumo) + ' kWh/mês'), linha('Conta de luz', c.contaLuz && 'R$ ' + esc(c.contaLuz)), linha('Instalação', esc(c.instalacao)), linha('Telhado', esc(c.telhado)), linha('Padrão', esc(c.padrao)), linha('Pagamento', esc(c.pagamento)), linha('Observações', esc(c.observacoes))].join('');
  const perto = p ? pertoDe([c], vivos(), S.raio).slice(0, 4) : [], vs = visitasDe(id);
  const am = somarDias(hoje, 1);
  abrirFolha(c.nome, `<div class="cab"><span class="selo" style="background:${s.cor}">${s.nome}</span><h3>${esc(c.nome)}</h3>
      <p class="sub">${esc(c.cidade || 'Cidade não informada')}${c.precisao === 'cidade' ? '. Localização aproximada, só a cidade' : p ? '' : ehLinkCurto(c.link) ? '. O pino aparece quando houver sinal' : '. Sem localização'}${c.avisoLink ? `. ${esc(c.avisoLink)}` : ''}</p>
      <div class="acoes">${p ? `<a class="b" href="${esc(linkMaps(c))}" target="_blank" rel="noopener">${ic('ir')}Maps</a><a class="b" href="${esc(linkWaze(c))}" target="_blank" rel="noopener">${ic('rota')}Waze</a>` : ''}${tel ? `<a class="b" href="tel:+${tel}">${ic('fone')}Ligar</a><a class="b" href="https://wa.me/${tel}" target="_blank" rel="noopener">${ic('zap')}Zap</a>` : ''}</div>
      ${c.visitarEm === hoje || c.visitarEm === am ? `<button class="b" style="width:100%" data-acao="desmarcar" data-id="${id}">Tirar da lista de ${c.visitarEm === hoje ? 'hoje' : 'amanhã'}</button>` : `<div class="duas"><button class="b" data-acao="marcar" data-id="${id}" data-dia="${hoje}">Visitar hoje</button><button class="b" data-acao="marcar" data-id="${id}" data-dia="${am}">Visitar amanhã</button></div>`}</div>
    ${c.retorno && !ENCERRADOS.includes(c.status) ? `<div class="dica"><h2>Retorno em ${dataBr(c.retorno)}, ${textoRetorno(c.retorno)}</h2>${c.proximoPasso ? `<p>${esc(c.proximoPasso)}</p>` : ''}</div>` : ''}
    ${c.status === 'fechado' ? `<button class="b verde g" style="margin-bottom:14px" data-acao="fechar" data-id="${id}">Enviar para a DCN</button>` : c.status === 'entregue' ? '' : `<button class="b verde" style="width:100%;margin-bottom:14px" data-acao="fechar" data-id="${id}">${ic('ok')}Fechou a venda</button>`}
    ${perto.length ? grupo('Perto dele', perto.map(x => itemCliente(x.cliente, longe(x), `<button class="b" data-acao="marcar" data-id="${x.cliente.id}" data-dia="${hoje}">Hoje</button>`))) : ''}
    ${dados ? `<h2 class="grupo">Dados</h2><div class="lista"><dl>${dados}</dl></div>` : ''}
    <h2 class="grupo">Visitas<small>${vs.length}</small></h2>${vs.length ? `<ul class="lista">${vs.map(v => `<li style="padding:12px 14px"><span class="nome">${esc(v.resultado)}</span><span class="sub">${new Date(v.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>${v.obs ? `<span>${esc(v.obs)}</span>` : ''}<div class="fotos" data-visita="${v.id}"></div></li>`).join('')}</ul>` : '<p class="txt">Nenhuma visita registrada ainda.</p>'}
    <button class="b" style="width:100%;margin-top:14px" data-acao="editar" data-id="${id}">Editar dados</button>`,
    `<button class="b cheio g" data-acao="visita" data-id="${id}">Registrar visita</button>`, { tipo: 'ficha', id });
  Banco.ler('fotos').then(fs => fs.forEach(f => { const d = document.querySelector(`[data-visita="${CSS.escape(f.visitaId)}"]`); if (d) { const i = new Image(); i.src = f.dados; i.alt = 'Foto da visita'; d.append(i); } }));
}

/* ---------- REGISTRAR VISITA ---------- */

function folhaVisita(id) {
  const c = cliente(id), hoje = dataLocal();
  abrirFolha('Registrar visita', `<p class="grupo" style="margin-top:0">${esc(c.nome)}</p>
    ${opcoes('resultado', 'Como foi?', RESULTADOS.map(r => [r.id, r.nome]), '')}<div class="erro" id="erro-resultado" style="margin:-8px 0 12px"></div>
    <div class="campo"><label for="obs">Anotação</label><textarea id="obs" name="obs" placeholder="Pode ditar pelo microfone do teclado"></textarea></div>
    ${opcoes('quando', 'Voltar quando?', [[somarDias(hoje, 1), 'Amanhã'], [somarDias(hoje, 3), 'Em 3 dias'], [somarDias(hoje, 7), 'Em 1 semana'], [somarDias(hoje, 15), 'Em 15 dias']], '')}
    ${campo('retorno', 'Ou escolha a data', '', `type="date" min="${hoje}"`)}
    ${campo('proximoPasso', 'O que falta fazer?', '', 'placeholder="Levar proposta, pegar conta de luz"')}
    <div class="campo"><span class="r">Fotos</span><label class="b" for="fotos" style="width:100%">${ic('foto')}Telhado, padrão ou conta de luz</label><input id="fotos" type="file" accept="image/*" multiple hidden><div class="fotos" id="previas"></div></div>
    ${!temPonto(c) || c.precisao === 'cidade' ? `<label class="linha b" style="justify-content:flex-start"><input type="checkbox" id="gravarPonto" checked>Guardar este lugar como a localização dele</label>` : ''}`,
    '<button class="b cheio g" data-acao="salvarVisita">Salvar visita</button>', { tipo: 'visita', id, fotos: [], gps: null });
  const f = folhaAtual;
  pegarGps().then(p => { f.gps = p; }).catch(() => {});
}
const pegarGps = () => new Promise((ok, erro) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => ok({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), erroM: Math.round(p.coords.accuracy) }), e => erro(new Error(e.code === 1 ? 'Libere a localização nos ajustes do celular.' : 'Não consegui a localização agora.')), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 }) : erro(new Error('Este aparelho não informa a localização.')));

/* A foto do celular tem uns 4 MB; reduzida fica com uns 200 KB e sobe rápido no interior. */
async function reduzirFoto(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const f = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
    cv.width = Math.round(img.naturalWidth * f); cv.height = Math.round(img.naturalHeight * f);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', .72);
  } finally { URL.revokeObjectURL(url); }
}

async function salvarVisita() {
  const f = folhaAtual, d = lerCampos(), c = { ...cliente(f.id) }, r = RESULTADOS.find(x => x.id === d.resultado);
  if (!r) { $('#erro-resultado').textContent = 'Toque em como foi a visita.'; return; }
  const agora = new Date().toISOString(), hoje = dataLocal();
  const v = { id: novoId(), clienteId: c.id, em: agora, resultado: r.nome, obs: d.obs, proximoPasso: d.proximoPasso, retorno: d.retorno || d.quando, criadoEm: agora };
  if (f.gps) Object.assign(v, { lat: f.gps.lat, lng: f.gps.lng });
  if (r.status) c.status = r.status;
  if (c.status === 'fechado') c.fechadoEm = c.fechadoEm || agora;
  c.retorno = v.retorno; c.proximoPasso = v.proximoPasso;
  if (c.visitarEm !== hoje) c.visitarEm = hoje;                       // aparece em "Já visitados"
  if ($('#gravarPonto')?.checked && f.gps) Object.assign(c, { lat: f.gps.lat, lng: f.gps.lng, precisao: 'gps', cidade: municipioDoPonto(f.gps.lat, f.gps.lng, MUNICIPIOS_ES) || c.cidade });
  await Sincronia.salvar('visitas', v, f.fotos.map(x => ({ loja: 'fotos', valor: { id: novoId(), visitaId: v.id, dados: x } })));
  S.visitas.push(v); await gravarCliente(c);
  if (r.id === 'fechou') return folhaFechar(c.id);
  fecharFolha(); recado('Visita registrada');
}

/* ---------- FECHOU A VENDA ---------- */

function folhaFechar(id) {
  const c = cliente(id);
  abrirFolha('Enviar para a DCN', `<p class="txt" style="margin-bottom:14px">Complete o que a DCN precisa para começar o projeto.</p>
    ${campo('nome', 'Nome completo', c.nome)}${campo('cpf', 'CPF ou CNPJ', c.cpf, 'inputmode="numeric" autocomplete="off"')}${campo('telefone', 'WhatsApp', c.telefone, 'type="tel"')}
    ${campo('endereco', 'Endereço', c.endereco)}${seletorCidade(c.cidade)}${camposSolar(c)}`,
    '<button class="b cheio g" data-acao="conferirFechamento">Conferir mensagem</button>', { tipo: 'fechar', id });
}
async function conferirFechamento() {
  const c = { ...cliente(folhaAtual.id), ...lerCampos(), status: 'fechado' }; c.fechadoEm = c.fechadoEm || new Date().toISOString();
  if (!c.nome) { $('#erro-nome').textContent = 'Escreva o nome do cliente.'; return; }
  await gravarCliente(c);
  const falta = faltaParaDcn(c), texto = mensagemDcn(c, S.vendedor);
  abrirFolha('Enviar para a DCN', `${falta.length ? `<div class="dica"><h2>Ainda falta: ${falta.join(', ')}</h2><p>Dá para enviar assim mesmo e completar depois.</p></div>` : ''}
    <div class="previa">${esc(texto)}</div>
    <a class="b verde g" href="${esc(linkWhatsTexto(texto))}" target="_blank" rel="noopener">${ic('zap')}Abrir no WhatsApp</a>
    <div class="duas" style="margin-top:10px"><button class="b" data-acao="copiarTexto">Copiar texto</button>${navigator.share ? '<button class="b" data-acao="compartilhar">Outra forma</button>' : `<button class="b" data-acao="fechar" data-id="${c.id}">Corrigir dados</button>`}</div>
    <p class="txt" style="margin-top:12px">No WhatsApp, escolha o seu grupo com a DCN e toque em enviar. Depois volte aqui.</p>${S.procuracao ? `<button class="b" style="width:100%;margin-top:12px" id="btProcuracao" data-acao="procuracao" data-id="${c.id}">Gerar procuração em PDF</button>` : ''}`,
    `<button class="b cheio g" data-acao="entregue" data-id="${c.id}">Já enviei para a DCN</button>`, { tipo: 'mensagem', id: c.id, texto });
}

/* ---------- TELA MAIS ---------- */

async function desenhaMais() {
  const hoje = dataLocal(), dSem = (new Date().getDay() + 6) % 7, r = resumoPeriodo(S.clientes, S.visitas, somarDias(hoje, -dSem), hoje);
  const ult = await Banco.config('ultimaSincronia'), pend = await Sincronia.contar(), e = Sincronia.estado;
  const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#tela-mais').innerHTML = `<h2 class="grupo" style="margin-top:0">Sua semana</h2><div class="numeros"><div><b>${r.visitas}</b>visitas feitas</div><div><b>${r.novos}</b>clientes novos</div><div><b>${r.fechados}</b>vendas fechadas</div><div><b>${r.retornosAtrasados}</b>retornos atrasados</div></div>
    <h2 class="grupo">Suas rotas</h2><div class="lista"><div class="linha"><span><span class="nome">Você sai de</span><span class="sub">${S.partida ? esc(S.partida.nome) : 'Ainda não escolhido'}</span></span><button class="b" data-acao="partida">Mudar</button></div>
      <div class="linha" style="border-top:1px solid var(--linha)"><label for="raio" class="nome">Avisar de clientes a até</label><select id="raio" style="width:auto">${[3, 5, 8, 12, 20].map(k => `<option value="${k}" ${k === S.raio ? 'selected' : ''}>${k} km</option>`).join('')}</select></div>
      <div class="linha" style="border-top:1px solid var(--linha)"><label for="vendedor" class="nome">Seu nome</label><input id="vendedor" value="${esc(S.vendedor)}" style="width:55%"></div></div>
    ${window.DEMO ? '<p class="txt">Demonstração: tudo o que você fizer aqui fica só neste aparelho e nada vai para a planilha.</p><button class="b" data-acao="recomecar">Recomeçar a demonstração</button>' : `
    <h2 class="grupo">Planilha Google</h2>${S.ativo ? `<div class="lista"><div class="linha"><span><span class="nome">${pend ? `${pend} a enviar` : 'Tudo enviado'}</span><span class="sub">${e.erro ? esc(e.erro) : ult ? 'Última vez em ' + new Date(ult).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Ainda não sincronizou'}</span></span><button class="b" data-acao="sincronizar">Enviar</button></div></div>`
      : '<p class="txt">Os dados estão só neste celular. Cole o código de ativação que o José enviou para guardar tudo na sua planilha.</p>'}
    <div class="campo" style="margin-top:12px"><label for="codigo">${S.ativo ? 'Trocar código de ativação' : 'Código de ativação'}</label><div class="colar"><input id="codigo" autocomplete="off" autocapitalize="off"><button class="b cheio" data-acao="ativar">Ligar</button></div><div class="erro" id="erro-codigo"></div></div>
    ${instalado ? '' : '<h2 class="grupo">Colocar na tela inicial</h2><div class="lista"><div class="linha"><p>No iPhone, abra no Safari, toque em Compartilhar e depois em <b>Adicionar à Tela de Início</b>. Use sempre pelo ícone.</p></div></div>'}
    <button class="b" style="width:100%" data-acao="exportar">Baixar meus clientes (planilha)</button>`}
    <p class="txt" style="text-align:center;margin-top:20px">Rotas do Cristiano, versão ${VERSAO}<br>Desenvolvido por José Henrique Menelli</p>`;
}

function folhaPartida() {
  abrirFolha('De onde você sai', `<p class="txt" style="margin-bottom:14px">A ordem das visitas é calculada a partir daqui. Pode ser sua casa ou onde você está agora.</p>
    ${campo('nomePartida', 'Nome', S.partida?.nome === 'onde estou' ? 'casa' : S.partida?.nome || 'casa')}${campoLocal('linkPartida', S.partida ? coord(S.partida) : '').replace('Estou no cliente, usar minha localização', 'Usar onde estou agora')}
    <label class="linha b" style="justify-content:flex-start"><input type="checkbox" id="voltar" ${S.voltar ? 'checked' : ''}>Contar também a volta</label>`,
    '<button class="b cheio g" data-acao="salvarPartida">Salvar</button>', { tipo: 'partida' });
}

/* ---------- O QUE CADA BOTÃO FAZ ---------- */

async function mudarVisita(id, dia) {
  await gravarCliente({ ...cliente(id), visitarEm: dia });
  if (folhaAtual?.tipo === 'ficha') folhaFicha(folhaAtual.id); else desenhar();
  if ($('#cartaoMapa').innerHTML) cartaoNoMapa(id);
}
async function moverNaRota(id, passo) {
  const dia = diaEscolhido(), r = S.rotas[dia], ids = [...r.ids], i = ids.indexOf(id), j = i + passo;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const pts = [S.partida, ...ids.map(cliente), S.voltar ? S.partida : null].filter(Boolean);
  const km = pts.reduce((s, p, k) => s + (k ? distanciaKm(pts[k - 1], p) : 0), 0) * FATOR_ESTRADA;
  S.rotas[dia] = { ...r, ids, km, min: km / KMH_MEDIA * 60, fonte: 'mao' };
  await Banco.salvarConfig('rotas', S.rotas); desenhar();
  recado('Ordem ajustada', 'Voltar à melhor', async () => { delete S.rotas[dia]; desenhar(); });
}

const ACOES = {
  aba: id => { S.aba = id; $('#cartaoMapa').innerHTML = ''; desenhar(); },
  dia: id => { S.dia = id; desenhar(); $('#tela-hoje').scrollTop = 0; },
  novo: () => folhaCliente(),
  ficha: id => folhaFicha(id), editar: id => folhaCliente(cliente(id)), visita: id => folhaVisita(id), fechar: id => folhaFechar(id),
  fecharFolha: () => (['cliente', 'visita', 'fechar', 'mensagem'].includes(folhaAtual?.tipo) && folhaAtual.id && S.aba !== 'hoje' ? folhaFicha(folhaAtual.id) : fecharFolha()),
  salvarCliente, salvarVisita, conferirFechamento, partida: folhaPartida,
  marcar: async (id, b) => { await mudarVisita(id, b.dataset.dia); recado(b.dataset.dia === dataLocal() ? 'Na lista de hoje' : 'Na lista de amanhã'); },
  desmarcar: async id => { await mudarVisita(id, ''); recado('Tirado da lista'); },
  subir: id => moverNaRota(id, -1), descer: id => moverNaRota(id, 1),
  filtro: id => { S.filtro = id; S.busca = ''; $('#busca').value = ''; desenhar(); }, filtroMapa: id => { S.filtroMapa = id; $('#cartaoMapa').innerHTML = ''; desenhar(); },
  fecharCartao: () => { $('#cartaoMapa').innerHTML = ''; },
  opcao: (id, b) => { const era = b.getAttribute('aria-pressed') === 'true'; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', String(!era)); guardarRascunho(); },
  colar: async id => { try { $('#' + id).value = await navigator.clipboard.readText(); conferirLocal(id); guardarRascunho(); } catch { $('#' + id).focus(); recado('Segure o dedo no campo e toque em Colar'); } },
  usarGps: async id => { const a = $('#achou'); a.className = 'achou espera'; a.textContent = 'Procurando você...'; try { const p = await pegarGps(); if (!$('#' + id)) return; $('#' + id).value = coord(p); folhaAtual.gps = p; conferirLocal(id); $('#achou').textContent += ` (margem de ${p.erroM} m)`; guardarRascunho(); } catch (e) { if ($('#achou')) $('#achou').textContent = e.message; } },
  ondeEstou: async () => { try { Mapa.mostrarEu(await pegarGps()); } catch (e) { recado(e.message); } },
  salvarPartida: async () => {
    const p = extrairCoordenada($('#linkPartida').value);
    if (!p) { $('#erro-linkPartida').textContent = ehLinkCurto($('#linkPartida').value) ? 'Link curto não serve aqui. Use "onde estou agora" quando estiver no lugar.' : 'Cole a localização ou use onde você está agora.'; return; }
    S.partida = { nome: $('#nomePartida').value.trim() || 'casa', ...p }; S.voltar = $('#voltar').checked;
    await Banco.salvarConfig('partida', S.partida); await Banco.salvarConfig('voltar', S.voltar);
    fecharFolha(); recado('Rotas recalculadas');
  },
  entregue: async id => { await gravarCliente({ ...cliente(id), status: 'entregue', enviadoDcnEm: new Date().toISOString(), visitarEm: cliente(id).visitarEm }); fecharFolha(); recado('Venda entregue à DCN'); },
  procuracao: async (id, b) => {
    if (folhaAtual.pdf) return navigator.share({ files: [folhaAtual.pdf] }).catch(() => {});   // o iPhone só compartilha logo após um toque
    b.disabled = true; b.textContent = 'Gerando...';
    try { await Sincronia.agora(); const r = await Sincronia.chamar({ acao: 'procuracao', id }); const arq = new File([Uint8Array.from(atob(r.pdf), x => x.charCodeAt(0))], r.nome, { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [arq] })) { folhaAtual.pdf = arq; b.textContent = 'Enviar procuração ao cliente'; } else { const a = document.createElement('a'); a.href = URL.createObjectURL(arq); a.download = r.nome; a.click(); b.textContent = 'Procuração baixada'; }
    } catch (e) { b.textContent = 'Gerar procuração em PDF'; recado(e.message); } finally { b.disabled = false; }
  },
  copiarTexto: async () => { try { await navigator.clipboard.writeText(folhaAtual.texto); recado('Texto copiado'); } catch { recado('Segure o dedo no texto para copiar'); } },
  compartilhar: () => navigator.share({ text: folhaAtual.texto }).catch(() => {}),
  excluir: async (id, b) => { if (!b.dataset.certeza) { b.dataset.certeza = 1; b.textContent = 'Toque de novo para excluir'; return; } await gravarCliente({ ...cliente(id), excluido: true, visitarEm: '' }); fecharFolha(); recado('Cliente excluído', 'Desfazer', async () => { await gravarCliente({ ...cliente(id), excluido: false }); desenhar(); }); },
  sincronizar: async () => { if (window.DEMO) return recado('Na demonstração nada sai deste aparelho'); if (!S.ativo) return ACOES.aba('mais'); await Sincronia.agora(); recado(Sincronia.estado.erro || (Sincronia.estado.situacao === 'semSinal' ? 'Sem sinal. Está tudo guardado no celular.' : 'Tudo em dia com a planilha')); if (S.aba === 'mais') desenhar(); },
  ativar: async () => { try { await ativar($('#codigo').value); await carregar(); await Sincronia.agora(); if (Sincronia.estado.erro) throw new Error(Sincronia.estado.erro); S.aba = 'hoje'; desenhar(); recado('Planilha ligada'); } catch (e) { if ($('#erro-codigo')) $('#erro-codigo').textContent = e.message; } },
  exportar: () => { if (window.DEMO) return recado('Na demonstração a planilha não é baixada'); const col = ['nome', 'telefone', 'cidade', 'endereco', 'referencia', 'status', 'prioridade', 'origem', 'retorno', 'proximoPasso', 'consumo', 'contaLuz', 'telhado', 'padrao', 'pagamento', 'lat', 'lng', 'observacoes']; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([paraCsv(vivos(), col)], { type: 'text/csv' })); a.download = `clientes-${dataLocal()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  recomecar: async () => { for (const l of ['clientes', 'visitas', 'fotos', 'fila', 'config']) for (const x of await Banco.ler(l)) await Banco.apagar(l, x.id); await window.DEMO(Banco); S.rotas = {}; await carregar(); S.aba = 'hoje'; S.dia = 'hoje'; desenhar(); },
};

/* O iPhone pode fechar o app quando ele vai ao WhatsApp copiar o telefone: o rascunho fica guardado. */
function guardarRascunho() { if (folhaAtual?.tipo === 'cliente' && folhaAtual.novo) try { localStorage.rascunho = JSON.stringify(lerCampos()); } catch { /* sem armazenamento */ } }

let ocupado = false;
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-acao]'); if (!b || b.disabled) return;
  const lento = /^salvar|^conferir|^ativar|^entregue/.test(b.dataset.acao);
  if (lento && ocupado) return;                      // toque duplo não grava duas vezes
  if (lento) ocupado = true;
  try { await ACOES[b.dataset.acao](b.dataset.id, b); } catch (x) { console.error(x); recado('Não consegui salvar. Tente de novo.'); } finally { if (lento) ocupado = false; }
});
document.addEventListener('input', e => {
  if (e.target.id === 'busca') { S.busca = e.target.value; desenhaAchados(); }
  if (e.target.id === 'link' || e.target.id === 'linkPartida') { if (folhaAtual) folhaAtual.gps = null; conferirLocal(e.target.id); }
  guardarRascunho();
});
document.addEventListener('change', async e => {
  const id = e.target.id;
  if (id === 'raio') { S.raio = +e.target.value; Banco.salvarConfig('raio', S.raio); }
  if (id === 'vendedor') { S.vendedor = e.target.value.trim() || 'Cristiano'; Banco.salvarConfig('vendedor', S.vendedor); }
  if (id === 'fotos') { const f = folhaAtual; for (const a of [...e.target.files].slice(0, 6)) { try { const d = await reduzirFoto(a); f.fotos.push(d); const i = new Image(); i.src = d; i.alt = 'Foto escolhida'; $('#previas')?.append(i); } catch { recado('Uma foto não abriu. Tente outra.'); } } e.target.value = ''; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && folhaAtual) ACOES.fecharFolha(); });

iniciar();
