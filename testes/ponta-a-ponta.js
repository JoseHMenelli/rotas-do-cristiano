/* PROVA DOS NOVE: um celular de mentira (tamanho de iPhone) usa o app do começo ao fim,
   falando com o servidor de verdade sobre o Google falso. Liga e desliga a internet no meio.
   Uso: node testes/ponta-a-ponta.js [clientes.json] [pasta das telas] */
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
process.env.TZ = 'America/Sao_Paulo';
const { chromium, devices } = require(process.env.PLAYWRIGHT || 'playwright'), { subir } = require('./servidor-local.js');
const R = require('../app/js/regras.js'), { MUNICIPIOS_ES } = require('../app/js/mapa-es.js');
const FICTICIOS = ['Cariacica', 'Cariacica', 'Vitória', 'Vila Velha', 'Itarana', 'Santa Teresa', 'Viana', 'Serra'].map((cidade, i) => ({ nome: 'Cliente Teste ' + (i + 1), cidade, telefone: '27 90000-000' + i, telhado: 'Metálico' }));
const lista = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2])) : FICTICIOS, telas = process.argv[3];
let feitos = 0; const passo = async (nome, f) => { await f(); feitos++; console.log('ok', feitos, nome); };

(async () => {
  const curto = 'https://maps.app.goo.gl/TesteReal1', s = await subir(8123, { links: { [curto]: { vai: 'https://www.google.com/maps/place/X/@-20.3,-40.4,17z/data=!3d-20.3391!4d-40.3842' } } });
  const nav = await chromium.launch(), ctx = await nav.newContext({ ...devices['iPhone 14'], defaultBrowserType: undefined, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', geolocation: { latitude: -20.2638, longitude: -40.4165 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] });
  await ctx.route(/tile\.openstreetmap/, r => r.abort());
  let p = await ctx.newPage(); const erros = []; const vigia = q => { q.on('pageerror', e => erros.push(e.message)); q.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) erros.push(m.text()); }); }; vigia(p);
  const foto = async n => { if (telas) { await p.waitForTimeout(250); await p.screenshot({ path: path.join(telas, n + '.png') }); } };
  const acao = (a, id) => p.locator(`[data-acao="${a}"]${id ? `[data-id="${id}"]` : ''}:visible`).first().click();
  const emDia = async () => { await p.waitForTimeout(300); await p.waitForFunction(() => document.querySelector('#sinal').textContent.trim() === 'Em dia', null, { timeout: 15000 }); };
  const naPlanilha = () => s.g.G.lerTabela('clientes'), noApp = f => p.evaluate(f);

  await passo('abre vazio e liga na planilha pelo código', async () => {
    await p.goto(s.url); await p.waitForSelector('.vazio'); await foto('01-vazio');
    await acao('aba', 'mais'); await p.fill('#codigo', 'codigo-errado'); await acao('ativar'); await p.waitForSelector('#erro-codigo:not(:empty)');
    await p.fill('#codigo', s.codigo); await acao('ativar'); await emDia();
  });
  await passo('escolhe de onde sai, pelo GPS', async () => { await acao('aba', 'mais'); await acao('partida'); await p.click('[data-acao=usarGps]'); await p.waitForFunction(() => /certa: Cariacica/.test(document.querySelector('#achou').textContent)); await acao('salvarPartida'); });
  await passo('cadastra colando o link do iPhone: pino na hora e cidade sozinha', async () => {
    await acao('novo'); await p.evaluate(() => navigator.clipboard.writeText('https://maps.google.com/?q=-20.3297,-40.2925')); await acao('colar', 'link'); await p.waitForFunction(() => document.querySelector('#achou').textContent.trim());
    assert.match(await p.textContent('#achou'), /Vila Velha/); assert.equal(await p.inputValue('#cidade'), 'Vila Velha'); await foto('02-novo-cliente');
    await acao('salvarCliente'); assert.match(await p.textContent('#erro-nome'), /nome/); await p.fill('#nome', 'Cliente do link'); await p.fill('#telefone', '27 90000-1111'); await acao('salvarCliente'); await emDia();
    assert.equal(naPlanilha().length, 1); assert.equal(naPlanilha()[0].lat, -20.3297);
  });
  await passo('link curto do WhatsApp vira pino pelo robô', async () => {
    await acao('novo'); await p.fill('#link', curto); await p.fill('#nome', 'Cliente do link curto'); await acao('salvarCliente'); await p.waitForTimeout(1500); await emDia();
    assert.deepEqual(await noApp(() => { const c = S.clientes.find(x => /curto/.test(x.nome)); return [c.lat, c.lng]; }), [-20.3391, -40.3842]);
  });
  await passo(`carteira com ${lista.length} clientes chega ao celular`, async () => {
    const em = new Date().toISOString(), clientes = lista.map((c, i) => ({ id: 'real' + String(i).padStart(4, '0'), criadoEm: em, atualizadoEm: em, status: ['novo', 'visitado', 'proposta', 'negociacao'][i % 4], nome: c.nome, telefone: c.telefone, cidade: c.cidade, telhado: c.telhado, precisao: 'cidade', ...R.sedeDoMunicipio(c.cidade, MUNICIPIOS_ES) }));
    assert.equal(s.g.pedir({ acao: 'sincronizar', clientes }).ok, true); await acao('sincronizar'); await emDia();
    assert.equal(await noApp(() => vivos().length), lista.length + 2); await acao('aba', 'clientes'); await foto('03-clientes');
    await p.fill('#busca', R.semAcento(lista[0].nome).slice(0, 7)); await p.getByText(lista[0].nome).first().waitFor(); await p.fill('#busca', '');
  });
  const doDia = [0, 1, 3, 5, 6].filter(i => i < lista.length).map(i => 'real' + String(i).padStart(4, '0'));
  await passo('monta o dia pelo mapa e recebe a melhor ordem', async () => {
    await acao('aba', 'mapa'); await p.waitForSelector('.pino'); await p.locator('.pino').first().click({ force: true }); await p.waitForSelector('#cartaoMapa .lista'); await foto('04-mapa');
    await p.locator('#cartaoMapa [data-acao=marcar]').first().click();
    for (const id of doDia) await noApp(new Function(`return mudarVisita('${id}', dataLocal())`)); await p.waitForTimeout(1500);
    await acao('aba', 'hoje'); await p.waitForSelector('.rota'); await foto('05-hoje');
    const r = await noApp(() => { const r = rotaDoDia(dataLocal()); return { fonte: r.fonte, ids: r.ids, pts: r.ordem.map(c => ({ id: c.id, lat: c.lat, lng: c.lng })), partida: S.partida }; });
    assert.equal(r.fonte, 'google'); assert.equal(new Set(r.ids).size, r.ids.length); assert.ok(r.ids.length >= doDia.length);
    const km = o => o.reduce((t, x, i) => t + R.distanciaKm(i ? o[i - 1] : r.partida, x), 0); assert.ok(km(r.pts) <= km(R.ordenarVisitas(r.partida, r.pts).ordem) * 1.02, 'ordem ótima');
    const href = await p.locator('.rota a').first().getAttribute('href'); assert.equal(new URL(href).searchParams.get('waypoints').split('|').length, r.ids.length - 1);
    await acao('aba', 'mapa'); await foto('06-mapa-rota'); await acao('aba', 'hoje');
  });
  await passo('troca a ordem na mão e volta para a melhor', async () => {
    const antes = await noApp(() => S.rotas[dataLocal()].ids.join()); await p.locator('[data-acao=descer]').first().click(); await p.waitForFunction(() => S.rotas[dataLocal()].fonte === 'mao'); assert.notEqual(await noApp(() => S.rotas[dataLocal()].ids.join()), antes);
    await p.click('#recado button'); await p.waitForFunction(a => S.rotas[dataLocal()].ids.join() === a, antes);
  });
  const guardado = await p.evaluate(() => navigator.serviceWorker.ready.then(() => caches.keys())); assert.equal(guardado.length, 1);

  await passo('SEM INTERNET: fecha e abre o app, está tudo lá', async () => {
    await ctx.setOffline(true); await p.close(); p = await ctx.newPage(); vigia(p); await p.goto(s.url); await p.waitForSelector('.rota');
    await p.waitForFunction(() => /Sem sinal/.test(document.querySelector('#sinal').textContent)); assert.equal(await noApp(() => vivos().length), lista.length + 2); await foto('07-sem-sinal'); await acao('aba', 'mapa'); await p.waitForSelector('.pino'); await acao('aba', 'hoje');
  });
  const primeiro = await noApp(() => rotaDoDia(dataLocal()).ids[0]);
  await passo('SEM INTERNET: registra visita com foto e retorno, e cadastra na roça pelo GPS', async () => {
    await acao('visita', primeiro); await p.setInputFiles('#fotos', '/tmp/fotos/t.jpg'); await p.waitForSelector('#previas img'); await acao('opcao', 'proposta'); await p.fill('#obs', 'Telhado bom, sombra à tarde'); await p.getByText('Em 3 dias').click(); await p.fill('#proximoPasso', 'Levar proposta'); await foto('08-visita'); await p.locator('[data-acao=salvarVisita]').dblclick();
    await p.waitForSelector('#folha', { state: 'hidden' }); assert.equal(await noApp(() => S.visitas.length), 1, 'toque duplo não duplica');
    await acao('novo'); await p.click('[data-acao=usarGps]'); await p.waitForFunction(() => /certa/.test(document.querySelector('#achou').textContent)); await p.fill('#nome', 'Cliente da roça'); await acao('salvarCliente');
    assert.match(await p.textContent('#sinal'), /a enviar/); assert.equal(s.g.G.lerTabela('visitas').length, 0); await foto('09-pendente');
  });
  await passo('SEM INTERNET: reinicia o celular e nada some', async () => { await p.reload(); await p.waitForSelector('.rota'); assert.equal(await noApp(() => S.visitas.length), 1); assert.ok(await noApp(() => S.clientes.some(c => c.nome === 'Cliente da roça'))); });
  await passo('servidor falha no meio: fica na fila', async () => { s.estado.quebrado = true; await ctx.setOffline(false); await p.evaluate(() => Sincronia.agora()); assert.match(await p.textContent('#sinal'), /a enviar/); s.estado.quebrado = false; });
  await passo('SINAL VOLTOU: sobe tudo, uma vez só, com a foto', async () => {
    await acao('sincronizar'); await emDia(); assert.equal(naPlanilha().filter(c => c.nome === 'Cliente da roça').length, 1); const v = s.g.G.lerTabela('visitas'); assert.equal(v.length, 1); assert.equal(v[0].obs, 'Telhado bom, sombra à tarde'); assert.match(v[0].fotos, /https:/);
    const kb = s.g.log.arquivos.at(-1).bytes / 1024; assert.ok(kb < 900, `foto reduzida para ${Math.round(kb)} KB`); assert.equal(await noApp(() => Sincronia.contar()), 0);
    s.g.G.roboPendencias(); assert.ok([...s.g.log.eventos.values()].some(e => /^Retorno: /.test(e.t)), 'retorno foi para a agenda');
  });
  await passo('fecha a venda e manda para a DCN', async () => {
    const id = 'real0001'; await noApp(new Function(`folhaVisita('${id}')`)); await acao('opcao', 'fechou'); await acao('salvarVisita'); await p.waitForSelector('#cpf'); await p.fill('#consumo', '620'); await p.locator('[data-acao=opcao][data-id="Trifásico"]').click(); await p.locator('[data-acao=opcao][data-id="PRONAF"]').click(); await acao('conferirFechamento');
    await p.waitForSelector('.previa'); assert.match(await p.textContent('#folha .dica h2'), /CPF/); await foto('10-fechou'); const t = new URL(await p.locator('a.verde').getAttribute('href')).searchParams.get('text'); assert.match(t, /620 kWh/); assert.match(t, /PRONAF/); await acao('entregue');
    await p.waitForTimeout(1500); await emDia(); assert.equal(naPlanilha().find(c => c.id === id).status, 'entregue');
  });
  await passo('correção na planilha aparece no celular', async () => { const a = s.g.abas.find(x => x.n === 'Clientes'); a.getRange(2, 1).setValue('Nome corrigido'); s.g.G.onEdit({ range: a.getRange(2, 1) }); await acao('sincronizar'); await emDia(); assert.ok(await noApp(() => S.clientes.some(c => c.nome === 'Nome corrigido'))); });
  await passo('chave trocada (celular perdido): o app antigo para de entrar', async () => { const r = s.g.pedir({ acao: 'sincronizar' }, 'x'.repeat(64)); assert.equal(r.ok, false); });
  await acao('aba', 'mais'); await foto('11-mais'); await noApp(new Function(`folhaFicha('${primeiro}')`)); await foto('12-ficha');
  await passo('nada passa da largura da tela e nenhum erro no console', async () => { for (const w of [320, 390]) { await p.setViewportSize({ width: w, height: 740 }); for (const a of ['hoje', 'mapa', 'clientes', 'mais']) { await noApp(new Function(`fecharFolha();ACOES.aba('${a}')`)); assert.ok(await noApp(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('main>section:not([hidden]):not(#tela-mapa)')].every(s => s.scrollWidth <= s.clientWidth + 1)), a + w); } } assert.deepEqual(erros, []); });
  console.log(`\n${feitos} etapas, todas certas.`); await nav.close(); s.srv.close();
})().catch(e => { console.error('\nFALHOU:', e.message); console.error(e.stack.split('\n').slice(0, 6).join('\n')); process.exit(1); });
