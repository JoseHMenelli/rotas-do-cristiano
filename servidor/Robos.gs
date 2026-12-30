/* OS ROBÔS (RPA). Fazem sozinhos o que alguém faria na mão:
   abrir o link do Maps, perguntar a melhor rota, marcar a agenda e mandar e-mail. */

/* ---------- ROBÔ 1: LINK DO WHATSAPP -> PINO ---------- */

const HOSTS_DO_MAPS = /^https:\/\/((maps\.app\.goo\.gl|goo\.gl|g\.co|share\.google)|maps\.apple(\.com)?|([\w-]+\.)*google\.com(\.br)?)(\/|$|\?)/i;

/* Abre o link curto sem seguir sozinho: a cada passo olha se a coordenada já apareceu no endereço. */
function abrirLink(link) {
  let url = acharUrl(link).replace(/^http:/i, 'https:'), corpo = '';
  for (let passo = 0; passo < 6 && HOSTS_DO_MAPS.test(url); passo++) {
    const p = extrairCoordenada(url);
    if (p) return { lat: p.lat, lng: p.lng, precisao: 'link' };
    const r = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true }), h = r.getHeaders();
    const destino = h.Location || h.location;
    if (!destino) { corpo = r.getContentText().slice(0, 400000); break; }
    url = /^https?:/i.test(destino) ? destino : url.match(/^https:\/\/[^/]+/)[0] + destino;
    const seguir = url.match(/^https:\/\/consent\.google\.[^?]*\?.*?continue=([^&]+)/);
    if (seguir) url = decodeURIComponent(seguir[1]);
  }
  // Pino do lugar escrito na página vale como exato. Centro da tela é só palpite: fica por último e nunca passa por exato.
  const pino = corpo.match(/!3d(-?\d{1,2}\.\d{4,})!4d(-?\d{1,3}\.\d{4,})/), p = pino && pontoValido(pino[1], pino[2]);
  if (p) return { lat: p.lat, lng: p.lng, precisao: 'link', aviso: 'Confira o pino no mapa' };
  const lugar = url.match(/\/maps\/(?:place|search)\/([^/@?]+)/) || url.match(/[?&]address=([^&]+)/) || url.match(/[?&](?:q|query|daddr|destination|name)=([^&]+)/);
  if (!lugar) return centroDaTela(corpo);
  const nome = decodeURIComponent(lugar[1].replace(/\+/g, ' '));
  const g = Maps.newGeocoder().setRegion('br').setLanguage('pt-BR').setBounds(-21.31, -41.88, -17.89, -39.66).geocode(nome);
  const l = g.status === 'OK' && g.results[0].geometry.location, q = l && pontoValido(l.lat, l.lng), tipos = (l && g.results[0].types) || [];
  if (tipos.includes('country') || tipos.includes('administrative_area_level_1')) return null;      // só achou o país ou o estado: não serve
  if (tipos.includes('locality') || tipos.includes('administrative_area_level_2')) return { lat: q.lat, lng: q.lng, precisao: 'cidade', aviso: 'O link só trouxe a cidade. Use "minha localização" na visita' };
  return q ? { lat: q.lat, lng: q.lng, precisao: 'endereco', aviso: 'Pino pelo nome do lugar, confira no mapa' } : centroDaTela(corpo);
}
function centroDaTela(corpo) {
  const m = corpo.match(/center=(-?\d{1,2}\.\d{4,})(?:%2C|,)(-?\d{1,3}\.\d{4,})/), p = m && pontoValido(m[1], m[2]);
  return p ? { lat: p.lat, lng: p.lng, precisao: 'endereco', aviso: 'Pino aproximado, confira no mapa' } : null;
}

function completarLocal(c) {
  let a = null;
  if (!c.link && c.cidade) {                                          // digitado na planilha só com a cidade
    const g = Maps.newGeocoder().setRegion('br').geocode(c.cidade + ', Espírito Santo'), l = g.status === 'OK' && g.results[0].geometry.location, q = l && pontoValido(l.lat, l.lng);
    if (q) { c.lat = q.lat; c.lng = q.lng; c.precisao = 'cidade'; c.avisoLink = ''; }
    return !!q;
  }
  const direto = extrairCoordenada(c.link);
  if (direto) { c.lat = direto.lat; c.lng = direto.lng; c.precisao = 'link'; c.avisoLink = ''; return true; }
  try { a = abrirLink(c.link); } catch (e) { registrar('link', `${c.nome}: ${e.message}`); }
  if (!a) { c.avisoLink = 'Não consegui abrir o link. Use "minha localização" na visita'; return false; }
  c.lat = a.lat; c.lng = a.lng; c.precisao = a.precisao; c.avisoLink = a.aviso || '';
  return true;
}

/* ---------- ROBÔ 2: MELHOR ORDEM PELAS ESTRADAS ---------- */

function calcularRota(p) {
  const paradas = (p.paradas || []).filter(temPonto).slice(0, 9);
  if (!temPonto(p.partida) || paradas.length < 2) throw erroParaUsuario('A rota precisa da partida e de 2 visitas ou mais.');
  const chave = 'r' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([p.partida.lat, p.partida.lng, !!p.voltar, paradas]))), memo = CacheService.getScriptCache();
  const pronta = memo.get(chave); if (pronta) return JSON.parse(pronta);
  // Com volta, o fim é a própria partida. Sem volta, testa cada cliente como última visita e fica com a mais rápida.
  const fins = p.voltar ? [null] : paradas;
  let melhor = null;
  fins.forEach(fim => {
    const meio = paradas.filter(x => x !== fim), d = Maps.newDirectionFinder().setOrigin(p.partida.lat, p.partida.lng).setMode(Maps.DirectionFinder.Mode.DRIVING).setOptimizeWaypoints(true);
    d.setDestination((fim || p.partida).lat, (fim || p.partida).lng); meio.forEach(x => d.addWaypoint(x.lat, x.lng));
    const r = d.getDirections(), rota = r && r.routes && r.routes[0]; if (!rota) return;
    const min = rota.legs.reduce((s, l) => s + l.duration.value, 0) / 60, km = rota.legs.reduce((s, l) => s + l.distance.value, 0) / 1000;
    if (!melhor || min < melhor.min) melhor = { ordem: rota.waypoint_order.map(i => meio[i].id).concat(fim ? [fim.id] : []), km: Math.round(km * 10) / 10, min: Math.round(min) };
    if (fins.length > 1) Utilities.sleep(120);
  });
  if (!melhor) throw erroParaUsuario('O Google Maps não achou caminho entre esses pontos.');
  memo.put(chave, JSON.stringify(melhor), 21600);
  return melhor;
}

/* ---------- ROBÔ 3: A CADA 10 MINUTOS (links pendentes, agenda e venda fechada) ---------- */

const CAMPOS_DOS_ROBOS = ['lat', 'lng', 'precisao', 'avisoLink', 'tentativas', 'eventoId', 'eventoData', 'emailEm', 'rev'];

function roboPendencias() {
  const semPino = lerTabela('clientes').filter(c => !c.excluido && !temPonto(c) && (c.link || c.cidade) && Number(c.tentativas || 0) < 5).slice(0, 15);
  const achados = semPino.map(c => { const n = { id: c.id, link: c.link, nome: c.nome, cidade: c.cidade }; completarLocal(n); return n; });
  comTrava(() => {
    lerTabela('clientes').forEach(c => {
      let mudou = false;
      const a = achados.find(x => x.id === c.id);
      if (a && a.link === c.link && !temPonto(c)) {
        c.tentativas = String(Number(c.tentativas || 0) + 1); c.avisoLink = a.avisoLink;
        if (temPonto(a)) { c.lat = a.lat; c.lng = a.lng; c.precisao = a.precisao; }
        mudou = true;
      }
      try { mudou = cuidarDaAgenda(c) || mudou; mudou = avisarOperacional(c) || mudou; } catch (e) { registrar('erro', `${c.nome}: ${e.message}`); }
      if (mudou) { c.rev = proximaRev(); gravarCampos('clientes', c, CAMPOS_DOS_ROBOS); }
    });
  });
  montarRotasNaPlanilha();
}

/* Para a versão AppSheet, que não calcula rota: o robô deixa a ordem e o link prontos na aba Rota. */
function montarRotasNaPlanilha() {
  const partida = extrairCoordenada(ajuste('Ponto de partida'));
  if (!partida) return;
  const hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'), dias = [hoje, somarDias(hoje, 1)];
  const cli = lerTabela('clientes').filter(c => !c.excluido && temPonto(c));
  const resumo = JSON.stringify([partida, dias, cli.filter(c => dias.includes(c.visitarEm)).map(c => [c.id, c.visitarEm, c.lat, c.lng])]);
  const marca = 'm' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, resumo));
  if (props().getProperty('ROTA_MARCA') === marca) return;
  const ordemDe = new Map(), linhas = dias.map(dia => {
    let lista = cli.filter(c => c.visitarEm === dia); if (!lista.length) return null;
    let r = ordenarVisitas(partida, lista), min = r.km / KMH_MEDIA * 60; lista = r.ordem;
    if (lista.length > 1 && lista.length <= 9) try { const g = calcularRota({ partida, paradas: lista }); lista = g.ordem.map(id => lista.find(c => c.id === id)); r = g; min = g.min; } catch (e) { registrar('rota', e.message); }
    lista.forEach((c, i) => ordemDe.set(c.id, String(i + 1)));
    return [dia, String(lista.length), String(Math.round(r.km)), String(Math.round(min)), linksDaRota(partida, lista)[0], lista.map((c, i) => `${i + 1}. ${c.nome}`).join('\n')];
  }).filter(Boolean);
  comTrava(() => {
    const a = aba('Rota'), vazio = ['', '', '', '', '', ''];
    a.getRange(2, 1, 2, 6).setNumberFormat('@').setValues([linhas[0] || vazio, linhas[1] || vazio]);
    lerTabela('clientes').forEach(c => { const o = ordemDe.get(c.id) || ''; if (c.ordem !== o) { c.ordem = o; gravarCampos('clientes', c, ['ordem']); } });
    props().setProperty('ROTA_MARCA', marca);
  });
}

function cuidarDaAgenda(c) {
  if (ajuste('Retornos na agenda') !== 'SIM') return false;
  const quer = !c.excluido && !ENCERRADOS.includes(c.status) && /^\d{4}-\d{2}-\d{2}$/.test(c.retorno) ? c.retorno : '';
  if (quer === (c.eventoData || '')) return false;
  const agenda = CalendarApp.getDefaultCalendar();
  if (c.eventoId) { const velho = agenda.getEventById(c.eventoId); if (velho) try { velho.deleteEvent(); } catch (e) { /* já tinha sido apagado na agenda */ } }
  c.eventoId = ''; c.eventoData = quer;
  if (!quer) return true;
  const [a, m, d] = quer.split('-').map(Number);
  const ev = agenda.createAllDayEvent(`Retorno: ${c.nome}`, new Date(a, m - 1, d), { location: temPonto(c) ? `${c.lat},${c.lng}` : c.cidade, description: [c.proximoPasso, c.telefone, 'Criado pelo app Rotas do Cristiano.'].filter(Boolean).join('\n') });
  c.eventoId = ev.getId();
  return true;
}

function avisarOperacional(c) {
  const para = ajuste('E-mail do Operacional');
  if (!para || c.excluido || c.emailEm || !['fechado', 'entregue'].includes(c.status)) return false;
  MailApp.sendEmail({ to: para, subject: `Cliente fechado: ${c.nome}`, body: mensagemDcn(c, ajuste('Nome do representante')).replace(/\*/g, '') + '\n\nEnviado pelo app Rotas do Cristiano.' });
  c.emailEm = new Date().toISOString(); registrar('email', `Venda fechada enviada: ${c.nome}`);
  return true;
}

/* ---------- ROBÔ 4: RESUMO DA MANHÃ ---------- */

function roboDaManha() {
  if (ajuste('Resumo da manhã') !== 'SIM') return;
  const hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd');
  const vivos = lerTabela('clientes').filter(c => !c.excluido && !ENCERRADOS.includes(c.status));
  const visitas = vivos.filter(c => c.visitarEm === hoje), retornos = vivos.filter(c => c.retorno && c.retorno <= hoje && c.visitarEm !== hoje).sort((a, b) => a.retorno.localeCompare(b.retorno));
  if (!visitas.length && !retornos.length) return;
  const { ordem } = ordenarVisitas(null, visitas.filter(temPonto)), perto = pertoDe(ordem, vivos, 8).slice(0, 5);
  const li = x => `<li style="margin:4px 0">${x}</li>`, bloco = (t, l) => l.length ? `<h3 style="margin:18px 0 6px">${t}</h3><ul style="padding-left:20px;margin:0">${l.join('')}</ul>` : '';
  const html = `<div style="font:16px/1.5 Arial,sans-serif;color:#10233d;max-width:560px"><h2 style="margin:0">Bom dia, ${html_(ajuste('Nome do representante'))}</h2>` +
    bloco(`Visitas de hoje (${visitas.length})`, ordem.concat(visitas.filter(c => !temPonto(c))).map(c => li(`<b>${html_(c.nome)}</b>, ${html_(c.cidade || 'sem cidade')}${c.telefone ? ', ' + html_(c.telefone) : ''}`))) +
    bloco('Perto do seu caminho', perto.map(p => li(`<b>${html_(p.cliente.nome)}</b>, a ${p.km.toFixed(1).replace('.', ',')} km de ${html_(p.perto.nome)}`))) +
    bloco('Retornos combinados', retornos.slice(0, 15).map(c => li(`<b>${html_(c.nome)}</b>, ${textoRetorno(c.retorno, hoje)}${c.proximoPasso ? ', ' + html_(c.proximoPasso) : ''}`))) +
    '<p style="color:#51647c;font-size:14px;margin-top:20px">A rota na ordem certa está no app, na tela Hoje.</p></div>';
  MailApp.sendEmail({ to: emailDosResumos(), subject: `Seu dia: ${visitas.length} ${visitas.length === 1 ? 'visita' : 'visitas'} e ${retornos.length} ${retornos.length === 1 ? 'retorno' : 'retornos'}`, htmlBody: html });
  registrar('email', 'Resumo da manhã enviado');
}

/* ---------- ROBÔ 5: RESUMO DA SEXTA ---------- */

function roboDaSemana() {
  if (ajuste('Resumo de sexta') !== 'SIM') return;
  const hoje = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy-MM-dd'), de = somarDias(hoje, -6);
  const cli = lerTabela('clientes'), r = resumoPeriodo(cli, lerTabela('visitas'), de, hoje);
  const parados = cli.filter(c => !c.excluido && !ENCERRADOS.includes(c.status) && !c.retorno && !c.visitarEm).length;
  const l = (n, t) => `<tr><td style="font-size:26px;font-weight:bold;padding:4px 14px 4px 0">${n}</td><td>${t}</td></tr>`;
  MailApp.sendEmail({ to: emailDosResumos(), subject: `Sua semana: ${r.visitas} visitas, ${r.fechados} vendas`, htmlBody: `<div style="font:16px/1.5 Arial,sans-serif;color:#10233d"><h2>De ${dataBr(de)} a ${dataBr(hoje)}</h2><table>${l(r.visitas, 'visitas feitas')}${l(r.novos, 'clientes novos')}${l(r.fechados, 'vendas fechadas')}${l(r.retornosAtrasados, 'retornos atrasados')}${l(parados, 'clientes sem data de retorno')}</table></div>` });
  registrar('email', 'Resumo da semana enviado');
}
function emailDosResumos() { return ajuste('E-mail dos resumos') || Session.getEffectiveUser().getEmail(); }
function html_(t) { return String(t === undefined || t === null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

/* ---------- ROBÔ 6: PROCURAÇÃO EM PDF (desligado até ter o texto oficial) ---------- */

function gerarProcuracao(p) {
  if (ajuste('Procuração') !== 'SIM') throw erroParaUsuario('A procuração ainda não foi liberada.');
  const c = lerTabela('clientes').find(x => x.id === p.id); if (!c) throw erroParaUsuario('Cliente não encontrado na planilha.');
  if (!c.cpf || !c.endereco) throw erroParaUsuario('Preencha CPF e endereço do cliente antes.');
  const texto = String(aba('Procuração').getRange('A2').getValue());
  if (!/\{\{NOME\}\}/.test(texto)) throw erroParaUsuario('Falta o texto oficial na aba Procuração.');
  const dados = { NOME: c.nome.toUpperCase(), CPF: c.cpf, ENDERECO: [c.endereco, c.cidade && c.cidade + '/ES'].filter(Boolean).join(', '), CIDADE: c.cidade, ANO: String(new Date().getFullYear()) };
  const corpo = html_(texto).replace(/\{\{(\w+)\}\}/g, (_, k) => html_(dados[k])).split(/\n{2,}/).map(x => `<p>${x.replace(/\n/g, '<br>')}</p>`).join('');
  const pdf = Utilities.newBlob(`<html><head><meta charset="utf-8"><style>@page{margin:2.5cm}body{font:12pt/1.6 Arial}p{text-align:justify;margin:0 0 14pt}h1{font-size:15pt;text-align:center}</style></head><body><h1>PROCURAÇÃO PARTICULAR</h1>${corpo}</body></html>`, 'text/html').getAs('application/pdf');
  return { nome: `Procuração - ${c.nome}.pdf`, pdf: Utilities.base64Encode(pdf.getBytes()) };
}
