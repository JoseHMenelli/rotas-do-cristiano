const test = require('node:test'), assert = require('node:assert/strict');
const R = require('../app/js/regras.js'), { MUNICIPIOS_ES } = require('../app/js/mapa-es.js');
const ponto = (lat, lng) => ({ lat, lng });

test('acha a coordenada em cada formato de link', () => {
  const casos = {
    'WhatsApp do iPhone': 'https://maps.google.com/?q=-20.263810,-40.416530',
    'WhatsApp com %2C': 'https://maps.google.com/maps?q=-20.263810%2C-40.416530&z=17&hl=pt-BR',
    'pino do lugar vence o centro da tela': 'https://www.google.com/maps/place/Casa/@-20.9000000,-40.9000000,17z/data=!3m1!4b1!4m6!3m5!1s0x0!8m2!3d-20.263810!4d-40.416530!16s',
    'só o centro': 'https://www.google.com/maps/@-20.263810,-40.416530,15z',
    'busca': 'https://www.google.com/maps/search/-20.263810,+-40.416530?entry=tts',
    'Waze': 'https://waze.com/ul?ll=-20.263810,-40.416530&navigate=yes',
    'texto em volta': 'Oi, segue: https://maps.google.com/?q=-20.263810,-40.416530 obrigado!',
    'coordenada copiada': '-20.263810, -40.416530',
    'vírgula decimal': '-20,263810, -40,416530',
  };
  for (const [nome, t] of Object.entries(casos)) assert.deepEqual(R.extrairCoordenada(t), ponto(-20.26381, -40.41653), nome);
  const g = R.extrairCoordenada(`20°15'49.7"S 40°24'59.5"W`);
  assert.ok(Math.abs(g.lat + 20.26381) < 1e-4 && Math.abs(g.lng + 40.41653) < 1e-4, 'graus e minutos');
});
test('não inventa coordenada', () => {
  for (const t of ['', null, 'Rua 7 de Setembro, 120', '27 99999-0000', 'https://maps.app.goo.gl/AbCd123', 'https://maps.google.com/?q=0,0', 'https://maps.google.com/?q=Padaria+Central', '48.8566, 2.3522', '100%'])
    assert.equal(R.extrairCoordenada(t), null, String(t));
});
test('reconhece link curto', () => {
  assert.ok(R.ehLinkCurto('veja https://maps.app.goo.gl/AbCd123?g_st=iw'));
  for (const u of ['https://www.google.com/maps/search/?api=1&query=Prefeitura+de+Vila+Velha', 'https://maps.google.com?q=Rua+A,+Viana&ftid=0x1:0x2', 'https://maps.apple.com/?q=Padaria', 'https://maps.apple/p/AbC'])
    assert.ok(R.ehLinkCurto(u), u);
  assert.deepEqual(R.extrairCoordenada('https://maps.apple.com/place?coordinate=-20.26381,-40.41653&name=Casa'), ponto(-20.26381, -40.41653));
  assert.ok(!R.ehLinkCurto('https://maps.google.com/?q=-20.1,-40.1') && !R.ehLinkCurto('https://drive.google.com/x') && !R.ehLinkCurto('https://site-falso.com/maps.app.goo.gl/x'));
});
test('pino pelo nome do lugar não vai para a DCN como localização exata', () => {
  const c = { nome: 'Ana', lat: -20.1, lng: -40.1, precisao: 'endereco' };
  assert.ok(!R.mensagemDcn(c, 'X').includes('-20.1') && R.faltaParaDcn(c).includes('localização exata'));
  assert.ok(R.mensagemDcn({ ...c, precisao: 'gps' }, 'X').includes('-20.1'));
});
test('descobre o município pelo ponto, sem internet: as 78 sedes', () => {
  const erradas = MUNICIPIOS_ES.filter(m => R.municipioDoPonto(m.s[0], m.s[1], MUNICIPIOS_ES) !== m.n).map(m => m.n);
  assert.equal(MUNICIPIOS_ES.length, 78);
  assert.deepEqual(erradas, []);
  assert.equal(R.municipioDoPonto(-22.9, -43.2, MUNICIPIOS_ES), '');
  assert.deepEqual(R.sedeDoMunicipio('vitoria', MUNICIPIOS_ES), R.sedeDoMunicipio('Vitória', MUNICIPIOS_ES));
});
test('distância conhecida: Vitória a Cachoeiro de Itapemirim, ~100 km em linha reta', () => {
  const km = R.distanciaKm(R.sedeDoMunicipio('Vitória', MUNICIPIOS_ES), R.sedeDoMunicipio('Cachoeiro de Itapemirim', MUNICIPIOS_ES));
  assert.ok(km > 95 && km < 110, km);
});

/* PROVA DOS NOVE da rota: compara com testar todas as ordens, uma por uma. */
function permutacoes(l) { return l.length < 2 ? [l] : l.flatMap((x, i) => permutacoes([...l.slice(0, i), ...l.slice(i + 1)]).map(p => [x, ...p])); }
let semente = 7; const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const sorteia = n => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, lat: -21 + sorte() * 2.5, lng: -41.5 + sorte() * 1.5 }));
const total = (p, o, v) => { let k = 0, a = p; for (const x of o) { if (a) k += R.distanciaKm(a, x); a = x; } return k + (v && p ? R.distanciaKm(a, p) : 0); };

test('a ordem é a melhor possível em 200 rotas sorteadas (até 7 visitas)', () => {
  for (let i = 0; i < 200; i++) {
    const n = 1 + i % 7, par = sorteia(n), partida = i % 5 ? sorteia(1)[0] : null, volta = i % 2 === 1;
    const melhor = Math.min(...permutacoes(par).map(o => total(partida, o, volta)));
    const r = R.ordenarVisitas(partida, par, volta);
    assert.equal(new Set(r.ordem.map(x => x.id)).size, n, 'nenhum cliente some nem repete');
    assert.ok(Math.abs(total(partida, r.ordem, volta) - melhor) < 1e-6, `rota ${i}`);
    assert.ok(Math.abs(r.km - melhor * R.FATOR_ESTRADA) < 1e-6);
  }
});
test('12 visitas em menos de 1 segundo; 30 visitas sem perder ninguém', () => {
  const t = Date.now(); R.ordenarVisitas(sorteia(1)[0], sorteia(12), true); assert.ok(Date.now() - t < 1000);
  const r = R.ordenarVisitas(sorteia(1)[0], sorteia(30)); assert.equal(new Set(r.ordem.map(x => x.id)).size, 30);
});
test('o caso que o Cristiano contou: quem é vizinho fica junto e o longe fica por último', () => {
  const s = n => R.sedeDoMunicipio(n, MUNICIPIOS_ES), casa = s('Cariacica');
  const cl = [{ id: 'itarana', ...s('Itarana') }, { id: 'vitoria1', ...s('Vitória') }, { id: 'cariacica', lat: casa.lat + .01, lng: casa.lng }, { id: 'vitoria2', lat: s('Vitória').lat + .01, lng: s('Vitória').lng }];
  const ids = R.ordenarVisitas(casa, cl).ordem.map(x => x.id);
  assert.equal(ids[3], 'itarana'); assert.equal(Math.abs(ids.indexOf('vitoria1') - ids.indexOf('vitoria2')), 1);
  const avisa = R.pertoDe([cl[1]], cl.map(c => ({ ...c, status: 'novo' })), 8).map(x => x.cliente.id);
  assert.ok(avisa.includes('vitoria2') && !avisa.includes('itarana'));
});
test('não sugere quem já fechou, foi excluído ou está sem ponto', () => {
  const b = { lat: -20.3, lng: -40.3, status: 'novo' };
  assert.deepEqual(R.pertoDe([{ id: 'x', ...b }], [{ id: 'a', ...b, status: 'perdido' }, { id: 'b', ...b, excluido: true }, { id: 'c', status: 'novo' }, { id: 'x', ...b }, { id: 'd', ...b }], 5).map(x => x.cliente.id), ['d']);
});
test('link do Maps: até 9 paradas + destino, senão divide e emenda', () => {
  const p = sorteia(23), casa = sorteia(1)[0], ls = R.linksDaRota(casa, p, true).map(l => new URL(l).searchParams);
  assert.equal(ls.length, 3);
  const passou = [];
  ls.forEach((q, i) => { const w = q.get('waypoints').split('|'); assert.ok(w.length <= 9); if (i) assert.equal(q.get('origin'), ls[i - 1].get('destination')); passou.push(...w, q.get('destination')); });
  assert.deepEqual(passou, [...p, casa].map(x => `${x.lat},${x.lng}`));
  assert.ok(R.linksDaRota(casa, sorteia(10)).every(l => l.length < 2048));
  assert.equal(new URL(R.linksDaRota(null, sorteia(2))[0]).searchParams.has('origin'), false);
});
test('datas não erram na virada do ano nem à noite', () => {
  assert.equal(R.somarDias('2026-12-30', 3), '2027-01-02'); assert.equal(R.somarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(R.dataLocal(new Date(2026, 11, 29, 23, 50)), '2026-12-29');
  assert.equal(R.textoRetorno('2026-12-20', '2026-12-30'), 'atrasado há 10 dias'); assert.equal(R.textoRetorno('2026-12-31', '2026-12-30'), 'é amanhã');
});
test('telefone vira link do WhatsApp', () => {
  assert.equal(R.telefoneWhats('27 90000-1234'), '5527900001234'); assert.equal(R.telefoneWhats('+55 (27) 90000-1234'), '5527900001234');
  assert.equal(R.telefoneWhats('027 3333-4444'), '552733334444'); assert.equal(R.telefoneWhats('90000-1234'), ''); assert.equal(R.telefoneWhats(''), '');
});
test('mensagem para a DCN sai completa e avisa o que falta', () => {
  const c = { nome: 'Fulano de Teste', telefone: '27 90000-0000', cidade: 'Viana', lat: -20.39, lng: -40.49, consumo: '450', telhado: 'Colonial', padrao: 'Bifásico', pagamento: 'PRONAF' };
  assert.deepEqual(R.faltaParaDcn(c), ['CPF ou CNPJ']);
  const m = R.mensagemDcn(c); assert.match(m, /FULANO DE TESTE/); assert.match(m, /450 kWh/); assert.match(m, /q=-20\.39,-40\.49/);
  assert.equal(new URL(R.linkWhatsTexto('a & b\nç')).searchParams.get('text'), 'a & b\nç');
});
test('planilha exportada não executa fórmula', () => assert.match(R.paraCsv([{ nome: '=HYPERLINK("x")' }], ['nome']), /'=HYPERLINK/));
test('bairros da Grande Vitória caem na cidade certa', () => {
  for (const [cidade, la, lo] of [['Vitória', -20.256, -40.269], ['Vitória', -20.299, -40.293], ['Vila Velha', -20.376, -40.308], ['Vila Velha', -20.333, -40.279], ['Cariacica', -20.339, -40.384], ['Serra', -20.196, -40.256], ['Serra', -20.149, -40.185]])
    assert.equal(R.municipioDoPonto(la, lo, MUNICIPIOS_ES), cidade);
});
test('ponto aproximado nunca vai para a DCN como endereço do cliente', () => {
  const c = { nome: 'Fulano', lat: -20.26, lng: -40.41, precisao: 'cidade' };
  assert.doesNotMatch(R.mensagemDcn(c), /Localização/); assert.ok(R.faltaParaDcn(c).includes('localização exata'));
});
