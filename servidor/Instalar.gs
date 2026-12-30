/* INSTALAÇÃO. Rode a função "instalar" uma vez. Pode rodar de novo sem perder nada. */

function instalar() {
  const p = planilha(); p.setSpreadsheetTimeZone('America/Sao_Paulo');
  const criar = (nome, titulos) => {
    let a = p.getSheetByName(nome); if (a) return a;
    a = p.insertSheet(nome); a.getRange(1, 1, a.getMaxRows(), titulos.length).setNumberFormat('@');
    a.getRange(1, 1, 1, titulos.length).setValues([titulos]).setFontWeight('bold').setBackground('#0f2240').setFontColor('#ffffff'); a.setFrozenRows(1);
    return a;
  };
  const c = criar('Clientes', COLUNAS.clientes.map(x => x[1])); c.setFrozenColumns(1); c.setColumnWidth(1, 230);
  criar('Visitas', COLUNAS.visitas.map(x => x[1]));
  if (!p.getSheetByName('Ajustes')) { const a = criar('Ajustes', ['Ajuste', 'Valor', 'Para que serve']); a.getRange(2, 1, AJUSTES.length, 3).setValues(AJUSTES); a.setColumnWidth(1, 190); a.setColumnWidth(2, 230); a.setColumnWidth(3, 520); }
  if (!p.getSheetByName('Procuração')) { const a = criar('Procuração', ['Texto oficial. Use {{NOME}}, {{CPF}}, {{ENDERECO}}, {{CIDADE}} e {{ANO}}']); a.setColumnWidth(1, 800); }
  criar('Rota', ['Data', 'Visitas', 'Km', 'Minutos', 'Link do Maps', 'Ordem']);
  criar('Registro', ['Quando', 'Tipo', 'O que aconteceu']);
  if (!props().getProperty('CHAVE')) novaChave_();
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('roboPendencias').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('roboDaManha').timeBased().everyDays(1).atHour(6).create();
  ScriptApp.newTrigger('roboDaSemana').timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(17).create();
  registrar('instalacao', 'Planilha e robôs prontos');
  console.log('Pronto. Agora: Implantar > Nova implantação > App da Web.');
}

function onOpen() { SpreadsheetApp.getUi().createMenu('Rotas').addItem('Código de ativação do celular', 'mostrarCodigo').addItem('Trocar a chave (celular perdido)', 'trocarChave').addToUi(); }

/* O código junta o endereço do servidor e a chave, para ele colar uma vez só no app. */
function codigoDeAtivacao(url) { return Utilities.base64EncodeWebSafe(JSON.stringify({ u: url, k: props().getProperty('CHAVE') })).replace(/=+$/, ''); }
function mostrarCodigo() {
  const ui = SpreadsheetApp.getUi(); let url = props().getProperty('URL_APP') || '';
  if (!url) {
    url = ui.prompt('Cole o endereço do App da Web (termina em /exec)').getResponseText().trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return ui.alert('Esse endereço não está certo. Ele aparece em Implantar > Gerenciar implantações.');
    props().setProperty('URL_APP', url);
  }
  ui.showModalDialog(HtmlService.createHtmlOutput(`<p style="font:14px Arial">Cole este código no app, em Mais. Trate como senha.</p><textarea readonly onclick="this.select()" style="width:100%;height:150px">${codigoDeAtivacao(url)}</textarea>`).setHeight(230), 'Código de ativação');
}
function trocarChave() { novaChave_(); SpreadsheetApp.getUi().alert('Chave trocada. O celular antigo não acessa mais. Gere um código novo e cole no app.'); }
function novaChave_() { props().setProperty('CHAVE', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')); }
