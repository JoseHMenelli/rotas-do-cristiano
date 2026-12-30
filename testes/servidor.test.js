process.env.TZ = 'America/Sao_Paulo'; // o servidor roda no fuso de Brasília
const test = require('node:test'), assert = require('node:assert/strict');
const { criarGoogle } = require('./google-falso.js'), R = require('../app/js/regras.js');
const cli = (id, x = {}) => ({ id: id.padEnd(8, '_'), nome: 'Cliente ' + id, status: 'novo', atualizadoEm: '2026-12-30T10:00:00.000Z', criadoEm: '2026-12-30T10:00:00.000Z', ...x });
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const curto = 'https://maps.app.goo.gl/AbCd123';

test('sem a chave certa nada entra nem sai', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', clientes: [cli('a')] });
  for (const k of ['', 'errada', null, undefined, ['x']]) { const r = JSON.parse(g.G.doPost({ postData: { contents: JSON.stringify({ chave: k, acao: 'sincronizar' }) } }).getContent()); assert.equal(r.ok, false); assert.equal(r.clientes, undefined); }
  assert.equal(g.pedir({ acao: 'constructor' }).ok, false); assert.equal(g.cru('isso não é json').ok, false); assert.equal(g.pedir({ acao: 'testar' }).ok, true);
});
test('cliente vai para a planilha e volta igual, com acento e aspas', () => {
  const g = criarGoogle(), c = cli('a', { nome: 'José "Zé" d\'Ávila', telefone: '27 99999-0000', lat: -20.263812, lng: -40.416531, observacoes: '=SOMA(1;1)\nlinha 2', retorno: '2027-01-05' });
  g.pedir({ acao: 'sincronizar', desde: 0, clientes: [c] });
  const v = g.pedir({ acao: 'sincronizar', desde: 0 }).clientes[0];
  for (const k of ['nome', 'telefone', 'lat', 'lng', 'observacoes', 'retorno', 'status']) assert.equal(v[k], c[k], k);
  assert.equal(v.rev, undefined); assert.equal(v.eventoId, undefined);
});
test('reenviar não duplica; só desce o que mudou; ganha a alteração mais nova', () => {
  const g = criarGoogle(), c = cli('a');
  for (let i = 0; i < 3; i++) g.pedir({ acao: 'sincronizar', clientes: [c, cli('b')], visitas: [{ id: 'visita01', clienteId: c.id, em: c.criadoEm, resultado: 'Fechou', atualizadoEm: c.criadoEm }] });
  assert.equal(g.G.lerTabela('clientes').length, 2); assert.equal(g.G.lerTabela('visitas').length, 1);
  const { rev } = g.pedir({ acao: 'sincronizar', desde: 0 }); assert.equal(g.pedir({ acao: 'sincronizar', desde: rev }).clientes.length, 0);
  g.pedir({ acao: 'sincronizar', clientes: [cli('a', { nome: 'Novo', atualizadoEm: '2026-12-30T12:00:00.000Z' })] });
  g.pedir({ acao: 'sincronizar', clientes: [cli('a', { nome: 'Velho', atualizadoEm: '2026-12-30T11:00:00.000Z' })] });
  assert.equal(g.pedir({ acao: 'sincronizar', desde: rev }).clientes[0].nome, 'Novo');
});
test('campo desconhecido, id ruim e robô não passam', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', clientes: [cli('a', { invasor: 1, eventoId: 'x', emailEm: 'x', rev: 999 }), { id: '../..', nome: 'ruim' }, null] });
  const [c, ...resto] = g.G.lerTabela('clientes'); assert.equal(resto.length, 0); assert.equal(c.eventoId, ''); assert.equal(c.emailEm, ''); assert.equal(c.rev, 1);
});
test('robô do link: abre o link curto e acha o pino', () => {
  const g = criarGoogle({ links: { [curto]: { vai: 'https://www.google.com/maps/place/Sitio/@-20.9,-40.9,17z/data=!3d-20.026512!4d-40.743221' } } });
  const c = g.pedir({ acao: 'sincronizar', desde: 0, clientes: [cli('a', { link: 'Segue ' + curto })] }).clientes[0];
  assert.equal(c.lat, -20.026512); assert.equal(c.lng, -40.743221); assert.equal(c.precisao, 'link');
});
test('robô do link: passa pela tela de consentimento, usa o nome do lugar e não sai do Google', () => {
  const g = criarGoogle({ links: { [curto]: { vai: 'https://consent.google.com/ml?continue=' + encodeURIComponent('https://maps.google.com/?q=Padaria+Central,+Itarana') }, 'https://maps.app.goo.gl/fora': { vai: 'https://site-ruim.com/x' } }, lugares: { 'Padaria Central, Itarana': { lat: -19.87, lng: -40.87 } } });
  const p = g.G.abrirLink(curto); assert.equal(p.lat, -19.87); assert.equal(p.precisao, 'endereco'); assert.match(p.aviso, /confira/);
  assert.equal(g.G.abrirLink('https://www.google.com/maps/search/?api=1&query=Padaria+Central,+Itarana').lat, -19.87);
  assert.equal(g.G.abrirLink('https://maps.app.goo.gl/fora'), null); assert.ok(!g.log.buscas.some(u => u.includes('site-ruim')));
});
test('robô do link: centro da tela não passa por lugar exato, e nome vale mais que ele', () => {
  const u = 'https://maps.apple.com/?q=Loja', g = criarGoogle({ links: { [u]: { corpo: 'center=-20.33,-40.28' } }, lugares: { Loja: { lat: -20.3597, lng: -40.2989 } } });
  assert.deepEqual({ ...g.G.abrirLink(u), aviso: '' }, { lat: -20.3597, lng: -40.2989, precisao: 'endereco', aviso: '' });
  const h = criarGoogle({ links: { [u]: { corpo: 'center=-20.33,-40.28' } } }); assert.equal(h.G.abrirLink(u), null);
});
test('robô do link: falhou, avisa e desiste depois de 5 tentativas', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', clientes: [cli('a', { link: curto })] });
  for (let i = 0; i < 8; i++) g.G.roboPendencias();
  const c = g.G.lerTabela('clientes')[0]; assert.equal(c.tentativas, '5'); assert.match(c.avisoLink, /minha localização/); assert.equal(g.log.buscas.length, 6);
});
test('pino achado pelo robô não some quando o celular manda versão sem pino', () => {
  const g = criarGoogle({ links: { [curto]: { vai: 'https://maps.google.com/?q=-20.026512,-40.743221' } } });
  g.pedir({ acao: 'sincronizar', clientes: [cli('a', { link: curto })] });
  g.pedir({ acao: 'sincronizar', clientes: [cli('a', { link: curto, nome: 'Outro', atualizadoEm: '2026-12-30T11:00:00.000Z' })] });
  const c = g.G.lerTabela('clientes')[0]; assert.equal(c.nome, 'Outro'); assert.equal(c.lat, -20.026512);
});
test('robô da rota: sem volta e com volta, igual à melhor ordem', () => {
  const g = criarGoogle(), partida = { lat: -20.26, lng: -40.41 };
  const paradas = [['longe', -19.87, -40.87], ['perto', -20.27, -40.4], ['meio', -20.1, -40.6]].map(([id, lat, lng]) => ({ id, lat, lng }));
  const r = g.pedir({ acao: 'rota', partida, paradas }); assert.deepEqual(r.ordem, ['perto', 'meio', 'longe']); assert.ok(r.km > 50 && r.min > 50); assert.equal(g.log.rotas, 3);
  g.pedir({ acao: 'rota', partida, paradas }); assert.equal(g.log.rotas, 3, 'repetida vem da memória, sem gastar cota');
  assert.equal(g.pedir({ acao: 'rota', partida, paradas, voltar: true }).ordem.length, 3); assert.equal(g.pedir({ acao: 'rota', paradas }).ok, false);
});
test('robô da agenda: cria, muda e apaga o retorno, sem repetir', () => {
  const g = criarGoogle(), envia = (x, h) => { g.pedir({ acao: 'sincronizar', clientes: [cli('a', { ...x, atualizadoEm: `2026-12-30T1${h}:00:00.000Z` })] }); g.G.roboPendencias(); g.G.roboPendencias(); };
  envia({ retorno: '2027-01-05', proximoPasso: 'Levar proposta' }, 1); assert.equal(g.log.eventos.size, 1); assert.equal([...g.log.eventos.values()][0].d.getDate(), 5);
  envia({ retorno: '2027-01-08' }, 2); assert.equal(g.log.eventos.size, 1); assert.equal([...g.log.eventos.values()][0].d.getDate(), 8);
  envia({ retorno: '2027-01-08', status: 'perdido' }, 3); assert.equal(g.log.eventos.size, 0);
});
test('venda fechada: e-mail só com o Operacional preenchido, e uma vez só', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', clientes: [cli('a', { status: 'fechado', consumo: '450' })] });
  g.G.roboPendencias(); assert.equal(g.log.emails.length, 0);
  g.ajustar('E-mail do Operacional', 'operacional@exemplo.com'); g.G.roboPendencias(); g.G.roboPendencias();
  assert.equal(g.log.emails.length, 1); assert.match(g.log.emails[0].body, /450 kWh/);
});
test('resumos: manhã com visitas e retornos, sexta com os números; dia vazio não manda', () => {
  const g = criarGoogle(); g.G.roboDaManha(); assert.equal(g.log.emails.length, 0);
  const agora = new Date().toISOString();
  g.pedir({ acao: 'sincronizar', clientes: [cli('a', { visitarEm: hoje, lat: -20.3, lng: -40.3, nome: '<b>X' }), cli('b', { retorno: R.somarDias(hoje, -2) }), cli('c', { status: 'fechado', fechadoEm: agora })], visitas: [{ id: 'visita01', clienteId: 'a_______', em: agora, atualizadoEm: agora, resultado: 'Fechou' }] });
  g.G.roboDaManha(); const e = g.log.emails[0]; assert.match(e.subject, /1 visita e 1 retorno$/); assert.match(e.htmlBody, /&lt;b&gt;X/); assert.match(e.htmlBody, /atrasado há 2 dias/); assert.equal(e.to, 'dono@exemplo.com');
  g.G.roboDaSemana(); assert.match(g.log.emails[1].subject, /1 visitas, 1 vendas/);
});
test('foto sobe uma vez só e fica ligada à visita', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', visitas: [{ id: 'visita01', clienteId: 'a_______', em: '2026-12-30T10:00:00.000Z', atualizadoEm: '1' }] });
  const f = { acao: 'foto', id: 'foto0001', visitaId: 'visita01', dados: Buffer.from('jpg').toString('base64') }, a = g.pedir(f), b = g.pedir(f);
  assert.equal(a.url, b.url); assert.equal(g.log.arquivos.length, 2); assert.match(g.G.lerTabela('visitas')[0].fotos, /foto0001 https/);
  assert.equal(g.pedir({ ...f, id: 'foto0002', visitaId: 'naoexiste' }).ok, false);
});
test('correção feita direto na planilha desce para o app, e cliente digitado lá ganha código', () => {
  const g = criarGoogle(); const { rev } = g.pedir({ acao: 'sincronizar', desde: 0, clientes: [cli('a')] }), a = g.abas.find(x => x.n === 'Clientes');
  a.getRange(2, 1).setValue('Corrigido'); g.G.onEdit({ range: a.getRange(2, 1) }); a.getRange(3, 1).setValue('Digitado na planilha'); g.G.onEdit({ range: a.getRange(3, 1) });
  assert.deepEqual(g.pedir({ acao: 'sincronizar', desde: rev }).clientes.map(c => c.nome), ['Corrigido', 'Digitado na planilha']);
});
test('coluna trocada de lugar não estraga; planilha ocupada não perde dado', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', clientes: [cli('a', { cidade: 'Viana' })] }); const a = g.abas.find(x => x.n === 'Clientes');
  a.d.forEach(l => { [l[0], l[2]] = [l[2], l[0]]; }); assert.equal(g.G.lerTabela('clientes')[0].nome, 'Cliente a');
  g.travar(true); const r = g.pedir({ acao: 'sincronizar', clientes: [cli('b')] }); assert.equal(r.ok, false); assert.match(r.erro, /ocupada/); g.travar(false);
  assert.equal(g.pedir({ acao: 'sincronizar', desde: 0, clientes: [cli('b')] }).clientes.length, 2);
});
test('instalar de novo não apaga nada nem duplica robô', () => {
  const g = criarGoogle(), k = g.chave(); g.pedir({ acao: 'sincronizar', clientes: [cli('a')] }); g.G.instalar();
  assert.equal(g.G.lerTabela('clientes').length, 1); assert.equal(g.log.gatilhos.length, 3); assert.equal(g.chave(), k); assert.ok(k.length >= 60);
});
test('procuração: desligada por padrão; ligada, preenche o texto oficial', () => {
  const g = criarGoogle(), c = cli('a', { cpf: '000.000.000-00', endereco: 'Rua A', cidade: 'Viana' }); g.pedir({ acao: 'sincronizar', clientes: [c] });
  assert.match(g.pedir({ acao: 'procuracao', id: c.id }).erro, /não foi liberada/);
  g.ajustar('Procuração', 'sim'); g.texto('OUTORGANTE: {{NOME}}, CPF {{CPF}}, {{ENDERECO}}.');
  const t = Buffer.from(g.pedir({ acao: 'procuracao', id: c.id }).pdf, 'base64').toString(); assert.match(t, /CLIENTE A, CPF 000\.000\.000-00, Rua A, Viana\/ES/);
});
test('300 clientes sincronizam rápido', () => {
  const g = criarGoogle(), t = Date.now(); for (let i = 0; i < 3; i++) g.pedir({ acao: 'sincronizar', clientes: Array.from({ length: 100 }, (_, k) => cli('n' + i + 'x' + k)) });
  assert.equal(g.G.lerTabela('clientes').length, 300); assert.ok(Date.now() - t < 8000);
});
test('versão AppSheet: o robô escreve a rota pronta na planilha', () => {
  const g = criarGoogle(); g.ajustar('Ponto de partida', 'https://maps.google.com/?q=-20.26,-40.41');
  const v = [['a', -19.87, -40.87], ['b', -20.27, -40.4], ['c', -20.1, -40.6]].map(([i, lat, lng]) => cli(i, { lat, lng, visitarEm: hoje }));
  g.pedir({ acao: 'sincronizar', clientes: [...v, cli('d', { visitarEm: hoje })] }); g.G.roboPendencias();
  const l = g.abas.find(x => x.n === 'Rota').d[1]; assert.equal(l[0], hoje); assert.equal(l[1], '3'); assert.match(l[4], /^https:\/\/www\.google\.com\/maps\/dir/); assert.match(l[5], /Cliente b.*Cliente c.*Cliente a/s);
  assert.deepEqual(g.G.lerTabela('clientes').map(c => c.ordem), ['3', '1', '2', '']);
  const antes = g.log.rotas; g.G.roboPendencias(); assert.equal(g.log.rotas, antes, 'nada mudou: não calcula de novo');
});
test('cliente digitado na planilha só com a cidade ganha pino aproximado', () => {
  const g = criarGoogle({ lugares: { 'Viana, Espírito Santo': { lat: -20.39, lng: -40.49 } } }); g.pedir({ acao: 'sincronizar', clientes: [cli('a', { cidade: 'Viana' })] }); g.G.roboPendencias();
  const c = g.G.lerTabela('clientes')[0]; assert.equal(c.lat, -20.39); assert.equal(c.precisao, 'cidade');
});
test('linha escrita pelo AppSheet: data dia/mês/ano e link com coordenada funcionam', () => {
  const g = criarGoogle(); g.pedir({ acao: 'sincronizar', clientes: [cli('a', { link: '-20.3297, -40.2925', visitarEm: '05/01/2027', retorno: '7/1/2027 00:00:00' })] }); g.G.roboPendencias();
  const c = g.G.lerTabela('clientes')[0]; assert.equal(c.lat, -20.3297); assert.equal(c.visitarEm, '2027-01-05'); assert.equal(c.retorno, '2027-01-07');
});
