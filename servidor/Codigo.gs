/* PORTA DE ENTRADA. O app do celular conversa só com doPost.
   Cada pedido traz a chave; sem a chave certa, nada é lido nem gravado. */

const ACOES_SERVIDOR = { testar, sincronizar, rota: calcularRota, foto: guardarFoto, procuracao: gerarProcuracao };

function doPost(e) {
  try {
    const texto = (e && e.postData && e.postData.contents) || '';
    if (texto.length > 8e6) return responder({ ok: false, erro: 'Arquivo grande demais.' });
    const p = JSON.parse(texto);
    if (!chaveConfere(p.chave)) return responder({ ok: false, erro: 'Código de ativação inválido ou trocado.' });
    if (!Object.prototype.hasOwnProperty.call(ACOES_SERVIDOR, p.acao)) return responder({ ok: false, erro: 'Pedido desconhecido.' });
    return responder(Object.assign({ ok: true }, ACOES_SERVIDOR[p.acao](p)));
  } catch (erro) {
    registrar('erro', String((erro && erro.message) || erro));
    return responder({ ok: false, erro: erro && erro.paraUsuario ? erro.message : 'A planilha não conseguiu responder. Tente de novo em instantes.' });
  }
}
function doGet() { return ContentService.createTextOutput('Rotas do Cristiano: servidor no ar.'); }

function responder(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function testar() { return { planilha: planilha().getName() }; }
function erroParaUsuario(m) { const e = new Error(m); e.paraUsuario = true; return e; }
function chaveConfere(c) { const certa = props().getProperty('CHAVE'); return !!certa && typeof c === 'string' && c === certa; }
function props() { return PropertiesService.getScriptProperties(); }
function planilha() { return SpreadsheetApp.getActiveSpreadsheet(); }

/* Um de cada vez: evita que o app e um robô gravem na mesma linha ao mesmo tempo. */
function comTrava(f) {
  const t = LockService.getScriptLock();
  if (!t.tryLock(25000)) throw erroParaUsuario('A planilha está ocupada. O app tenta de novo sozinho.');
  try { return f(); } finally { SpreadsheetApp.flush(); t.releaseLock(); }
}

/* ---------- SINCRONIZAR ---------- */

function sincronizar(p) {
  const chegou = { clientes: limparLista('clientes', p.clientes), visitas: limparLista('visitas', p.visitas) };
  // Abrir links leva alguns segundos: faz antes de travar a planilha
  chegou.clientes.filter(c => !temPonto(c) && ehLinkCurto(c.link) && !c.excluido).slice(0, 5).forEach(completarLocal);
  return comTrava(() => {
    const cli = juntar('clientes', chegou.clientes), vis = juntar('visitas', chegou.visitas);
    const desde = Number(p.desde) || 0, novos = t => t.filter(r => r.rev > desde).map(semCamposInternos);
    return { rev: Number(props().getProperty('REV')) || 0, clientes: novos(cli), visitas: novos(vis), procuracao: ajuste('Procuração') === 'SIM' };
  });
}

/* Junta o que chegou com o que já existe. Ganha quem foi alterado por último. */
function juntar(aba, chegaram) {
  const t = lerTabela(aba), porId = new Map(t.map(r => [r.id, r]));
  chegaram.forEach(novo => {
    const velho = porId.get(novo.id);
    if (velho && String(velho.atualizadoEm) > String(novo.atualizadoEm)) return;
    const r = Object.assign({}, velho, novo);
    if (velho && !temPonto(novo) && temPonto(velho) && novo.link === velho.link && aba === 'clientes') Object.assign(r, { lat: velho.lat, lng: velho.lng, precisao: velho.precisao, cidade: novo.cidade || velho.cidade });
    if (velho && novo.link !== velho.link) { r.tentativas = ''; r.avisoLink = novo.avisoLink || ''; }
    if (velho && aba === 'visitas') r.fotos = velho.fotos;       // as fotos sobem por outro caminho
    r.rev = proximaRev(); r._linha = velho && velho._linha;
    gravarLinha(aba, r);
    if (velho) t[t.indexOf(velho)] = r; else t.push(r);
    porId.set(r.id, r);
  });
  return t;
}
function proximaRev() { const n = (Number(props().getProperty('REV')) || 0) + 1; props().setProperty('REV', String(n)); return n; }

/* Só aceita campos conhecidos, com tamanho limitado. */
function limparLista(aba, lista) {
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, 200).filter(r => r && /^[\w-]{6,40}$/.test(r.id)).map(r => {
    const o = {};
    COLUNAS[aba].forEach(([campo, , tipo]) => {
      if (tipo === 'interno') return;
      const v = r[campo];
      if (tipo === 'numero') { if (Number.isFinite(v)) o[campo] = v; }
      else if (tipo === 'simnao') o[campo] = v === true;
      else o[campo] = String(v === undefined || v === null ? '' : v).slice(0, campo === 'link' ? 2000 : 1000);
    });
    return o;
  });
}
function semCamposInternos(r) { const o = Object.assign({}, r); delete o._linha; delete o.eventoId; delete o.eventoData; delete o.emailEm; delete o.tentativas; delete o.ordem; delete o.rev; return o; }

/* ---------- FOTO DA VISITA -> GOOGLE DRIVE ---------- */

function guardarFoto(p) {
  if (!/^[\w-]{6,40}$/.test(p.id) || !p.dados) throw erroParaUsuario('Foto inválida.');
  const achar = () => lerTabela('visitas').find(v => v.id === p.visitaId);
  const v = achar();
  if (!v) throw erroParaUsuario('A visita dessa foto ainda não chegou.');
  const ja = String(v.fotos || '').split('\n').find(l => l.startsWith(p.id + ' '));
  if (ja) return { url: ja.split(' ')[1] };                         // repetiu o envio: não duplica
  const blob = Utilities.newBlob(Utilities.base64Decode(p.dados), 'image/jpeg', `visita-${v.em.slice(0, 10)}-${p.id}.jpg`);
  const arq = Drive.Files.create({ name: blob.getName(), parents: [pastaDasFotos()] }, blob, { fields: 'id,webViewLink' });
  comTrava(() => { const a = achar(); a.fotos = [a.fotos, `${p.id} ${arq.webViewLink}`].filter(Boolean).join('\n'); a.rev = proximaRev(); gravarLinha('visitas', a); });
  return { url: arq.webViewLink };
}
function pastaDasFotos() {
  let id = props().getProperty('PASTA_FOTOS');
  if (!id) { id = Drive.Files.create({ name: 'Rotas do Cristiano, fotos das visitas', mimeType: 'application/vnd.google-apps.folder' }, null, { fields: 'id' }).id; props().setProperty('PASTA_FOTOS', id); }
  return id;
}
