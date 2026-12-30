/* A PLANILHA É O BANCO DE DADOS. Cada linha é um cliente ou uma visita.
   [campo no app, título da coluna, tipo]. "interno" = só os robôs usam, o app não altera. */

const COLUNAS = {
  clientes: [
    ['nome', 'Nome'], ['telefone', 'WhatsApp'], ['cidade', 'Cidade'], ['status', 'Situação'], ['prioridade', 'Interesse'], ['visitarEm', 'Visitar em'], ['retorno', 'Retorno'],
    ['proximoPasso', 'Próximo passo'], ['origem', 'Quem passou'], ['endereco', 'Endereço'], ['referencia', 'Referência'], ['link', 'Link do Maps'], ['lat', 'Latitude', 'numero'], ['lng', 'Longitude', 'numero'],
    ['precisao', 'Precisão'], ['avisoLink', 'Aviso do link'], ['consumo', 'Consumo kWh'], ['contaLuz', 'Conta de luz R$'], ['instalacao', 'Instalação UC'], ['telhado', 'Telhado'], ['padrao', 'Padrão'],
    ['pagamento', 'Pagamento'], ['cpf', 'CPF/CNPJ'], ['observacoes', 'Observações'], ['criadoEm', 'Criado em'], ['fechadoEm', 'Fechado em'], ['enviadoDcnEm', 'Enviado à DCN em'], ['excluido', 'Excluído', 'simnao'],
    ['id', 'Código'], ['atualizadoEm', 'Atualizado em'], ['rev', 'Revisão', 'interno'], ['eventoId', 'Agenda', 'interno'], ['eventoData', 'Agenda data', 'interno'], ['emailEm', 'E-mail DCN em', 'interno'], ['tentativas', 'Tentativas link', 'interno'], ['ordem', 'Ordem do dia', 'interno'],
  ],
  visitas: [
    ['em', 'Data e hora'], ['clienteId', 'Código do cliente'], ['resultado', 'Resultado'], ['obs', 'Anotação'], ['proximoPasso', 'Próximo passo'], ['retorno', 'Retorno'], ['lat', 'Latitude', 'numero'], ['lng', 'Longitude', 'numero'],
    ['fotos', 'Fotos'], ['criadoEm', 'Criado em'], ['excluido', 'Excluído', 'simnao'], ['id', 'Código'], ['atualizadoEm', 'Atualizado em'], ['rev', 'Revisão', 'interno'],
  ],
};
const NOME_ABA = { clientes: 'Clientes', visitas: 'Visitas' };

function aba(nome) { const a = planilha().getSheetByName(NOME_ABA[nome] || nome); if (!a) throw erroParaUsuario('A planilha não foi instalada. Rode a função instalar.'); return a; }

/* Acha a coluna pelo título: se alguém mudar as colunas de lugar, continua funcionando. */
function posicoes(nome) {
  const a = aba(nome), titulos = a.getRange(1, 1, 1, a.getLastColumn()).getValues()[0].map(String), pos = {};
  COLUNAS[nome].forEach(([campo, titulo]) => { const i = titulos.indexOf(titulo); if (i < 0) throw erroParaUsuario(`Falta a coluna "${titulo}" na aba ${NOME_ABA[nome]}.`); pos[campo] = i; });
  return { pos, total: titulos.length };
}

function lerTabela(nome) {
  const a = aba(nome), n = a.getLastRow() - 1;
  if (n < 1) return [];
  const { pos, total } = posicoes(nome);
  return a.getRange(2, 1, n, total).getValues().map((l, i) => {
    const r = { _linha: i + 2 };
    COLUNAS[nome].forEach(([campo, , tipo]) => {
      let v = l[pos[campo]];
      if (v instanceof Date) v = Utilities.formatDate(v, 'America/Sao_Paulo', 'yyyy-MM-dd');
      v = String(v === null || v === undefined ? '' : v).replace(/^'(?=[=+\-@])/, '');
      if (campo === 'visitarEm' || campo === 'retorno') v = v.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4}).*$/, (_, d, m, a) => `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);   // o AppSheet e quem digita usam dia/mês/ano
      if (tipo === 'numero') { const x = v === '' ? NaN : Number(v.replace(',', '.')); if (Number.isFinite(x)) r[campo] = x; }
      else if (tipo === 'simnao') r[campo] = v === 'SIM';
      else if (campo === 'rev') r.rev = Number(v) || 0;
      else r[campo] = v;
    });
    return r;
  }).filter(r => r.id);
}

function paraCelula(v, tipo) {
  v = tipo === 'simnao' ? (v ? 'SIM' : '') : v === undefined || v === null ? '' : String(v);
  return /^[=+@]/.test(v) ? "'" + v : v;                            // texto que parece fórmula continua sendo texto
}
function gravarLinha(nome, r) {
  const a = aba(nome), { pos, total } = posicoes(nome), linha = r._linha || a.getLastRow() + 1;
  if (linha > a.getMaxRows()) a.insertRowsAfter(a.getMaxRows(), 100);
  const faixa = a.getRange(linha, 1, 1, total), valores = r._linha ? faixa.getValues()[0] : Array(total).fill('');
  COLUNAS[nome].forEach(([campo, , tipo]) => { valores[pos[campo]] = paraCelula(r[campo], tipo); });
  faixa.setNumberFormat('@').setValues([valores]);
  r._linha = linha;
}
/* Os robôs mexem só nas colunas deles, para não passar por cima do que alguém está digitando. */
function gravarCampos(nome, r, campos) {
  const a = aba(nome), { pos } = posicoes(nome);
  campos.forEach(k => a.getRange(r._linha, pos[k] + 1).setNumberFormat('@').setValue(paraCelula(r[k])));
}

/* Se alguém corrigir um dado direto na planilha, o app recebe a correção. */
function onEdit(e) {
  try {
    const f = e.range.getSheet(), nome = Object.keys(NOME_ABA).find(k => NOME_ABA[k] === f.getName());
    if (!nome || e.range.getLastRow() < 2) return;
    const { pos } = posicoes(nome);
    for (let l = Math.max(2, e.range.getRow()); l <= Math.min(e.range.getLastRow(), e.range.getRow() + 200); l++) {
      const id = f.getRange(l, pos.id + 1);
      if (!id.getValue()) {
        if (!f.getRange(l, pos[nome === 'clientes' ? 'nome' : 'clienteId'] + 1).getValue()) continue;
        id.setValue('p' + Utilities.getUuid().replace(/-/g, '').slice(0, 18)); f.getRange(l, pos.criadoEm + 1).setValue(new Date().toISOString());
        if (nome === 'clientes' && !f.getRange(l, pos.status + 1).getValue()) f.getRange(l, pos.status + 1).setValue('novo');
      }
      f.getRange(l, pos.atualizadoEm + 1).setValue(new Date().toISOString());
      f.getRange(l, pos.rev + 1).setValue(String(proximaRev()));
    }
  } catch (erro) { console.error(erro); }
}

/* ---------- AJUSTES E REGISTRO ---------- */

const AJUSTES = [
  ['Nome do representante', 'Cristiano', 'Aparece nos e-mails.'],
  ['Ponto de partida', '', 'Só para a versão AppSheet: cole a localização de onde ele sai. Vazio = o robô não monta a rota na planilha.'],
  ['E-mail dos resumos', '', 'Quem recebe o resumo da manhã e o da sexta. Vazio = dono da planilha.'],
  ['E-mail do Operacional', '', 'Quem recebe a venda fechada. Vazio = não envia. Só preencha com o de acordo da DCN Solar.'],
  ['Resumo da manhã', 'SIM', 'SIM ou NÃO. Sai entre 6h e 7h, só se houver visita ou retorno.'],
  ['Resumo de sexta', 'SIM', 'SIM ou NÃO. Sai entre 17h e 18h.'],
  ['Retornos na agenda', 'SIM', 'SIM ou NÃO. Cria o retorno na Google Agenda do dono da planilha.'],
  ['Procuração', 'NÃO', 'SIM ou NÃO. Só ligue depois de colocar o texto oficial na aba Procuração.'],
];
function ajuste(nome) {
  const l = aba('Ajustes').getDataRange().getValues().find(x => x[0] === nome), v = l ? String(l[1]).trim() : '';
  return /^(sim|s)$/i.test(v) ? 'SIM' : /^(n[aã]o|n)$/i.test(v) ? 'NÃO' : v;
}
function registrar(tipo, texto) {
  try { const a = planilha().getSheetByName('Registro'); if (!a) return; a.appendRow([Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm:ss'), tipo, String(texto).slice(0, 400)]); if (a.getLastRow() > 600) a.deleteRows(2, 300); } catch (e) { console.error(e); }
}
