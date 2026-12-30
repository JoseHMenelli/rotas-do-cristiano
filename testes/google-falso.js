/* Imita os serviços do Google na memória, para testar o servidor sem conta, sem internet e sem gastar cota. */
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');

function criarGoogle({ links = {}, lugares = {} } = {}) {
  const log = { emails: [], eventos: new Map(), arquivos: [], buscas: [], rotas: 0, gatilhos: [] };
  class Faixa {
    constructor(a, l, c, nl = 1, nc = 1) { Object.assign(this, { a, l, c, nl, nc }); }
    getValues() { return Array.from({ length: this.nl }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.a.d[this.l - 1 + i]?.[this.c - 1 + j] ?? '')); }
    setValues(v) {
      if (v.length !== this.nl || v.some(x => x.length !== this.nc)) throw new Error('Tamanho da faixa diferente');
      v.forEach((r, i) => r.forEach((x, j) => { const l = this.l - 1 + i; (this.a.d[l] ??= [])[this.c - 1 + j] = typeof x === 'string' && x.startsWith("'") ? x.slice(1) : x; })); return this;
    }
    getValue() { return this.getValues()[0][0]; } setValue(x) { return this.setValues([[x]]); }
    getSheet() { return this.a; } getRow() { return this.l; } getLastRow() { return this.l + this.nl - 1; }
    setNumberFormat() { return this; } setFontWeight() { return this; } setBackground() { return this; } setFontColor() { return this; }
  }
  class Aba {
    constructor(n) { this.n = n; this.d = []; } getName() { return this.n; }
    getLastRow() { let i = this.d.length; while (i && !(this.d[i - 1] || []).some(x => x !== '' && x !== undefined)) i--; return i; }
    getLastColumn() { return Math.max(0, ...this.d.map(r => (r || []).length)); }
    getMaxRows() { return 1000; } insertRowsAfter() {} setFrozenRows() {} setFrozenColumns() {} setColumnWidth() {}
    deleteRows(i, n) { this.d.splice(i - 1, n); } appendRow(r) { this.d[this.getLastRow()] = [...r]; }
    getRange(a, b, c, d) { if (typeof a === 'string') { const m = a.match(/([A-Z])(\d+)/); return new Faixa(this, +m[2], m[1].charCodeAt(0) - 64); } return new Faixa(this, a, b, c, d); }
    getDataRange() { return new Faixa(this, 1, 1, this.getLastRow(), this.getLastColumn()); }
  }
  const abas = [], prop = new Map(), cache = new Map(); let travado = false;
  const plan = { getName: () => 'Rotas do Cristiano', getSheetByName: n => abas.find(a => a.n === n) || null, insertSheet: n => { const a = new Aba(n); abas.push(a); return a; }, setSpreadsheetTimeZone() {} };
  const blob = (dados, tipo, nome) => ({ getName: () => nome, getBytes: () => Buffer.from(dados), getAs: t => blob('%PDF ' + dados, t, nome), tipo });
  const ctx = vm.createContext({
    console: { log() {}, error() {} }, URL, crypto: crypto.webcrypto,
    SpreadsheetApp: { getActiveSpreadsheet: () => plan, flush() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => prop.get(k) ?? null, setProperty: (k, v) => prop.set(k, String(v)) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => (travado ? false : (travado = true)), releaseLock: () => { travado = false; } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; }, getContent: () => t }) },
    Utilities: {
      formatDate: (d, tz, f) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value])); return f.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second); },
      getUuid: () => crypto.randomUUID(), sleep() {}, base64Decode: b => Buffer.from(b, 'base64'), base64Encode: b => Buffer.from(b).toString('base64'), base64EncodeWebSafe: b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      DigestAlgorithm: { MD5: 'md5' }, computeDigest: (a, t) => crypto.createHash(a).update(t).digest(), newBlob: blob,
    },
    UrlFetchApp: { fetch(u) { log.buscas.push(u); const r = links[u]; if (!r) return { getHeaders: () => ({}), getContentText: () => '' }; return { getHeaders: () => (r.vai ? { Location: r.vai } : {}), getContentText: () => r.corpo || '' }; } },
    Maps: {
      DirectionFinder: { Mode: { DRIVING: 'driving' } },
      newGeocoder: () => { const g = { setRegion: () => g, setLanguage: () => g, setBounds: () => g, geocode: n => (lugares[n] ? { status: 'OK', results: [{ geometry: { location: lugares[n] } }] } : { status: 'ZERO_RESULTS', results: [] }) }; return g; },
      newDirectionFinder: () => {                      // "estrada" falsa: linha reta x 1,3 a 50 km/h, ordem ótima por tentativa
        const P = [], w = { setOrigin: (a, b) => (w.o = [a, b], w), setDestination: (a, b) => (w.d = [a, b], w), addWaypoint: (a, b) => (P.push([a, b]), w), setMode: () => w, setOptimizeWaypoints: () => w,
          getDirections: () => { log.rotas++; const km = (a, b) => Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 104) * 1.3, per = l => l.length < 2 ? [l] : l.flatMap((x, i) => per([...l.slice(0, i), ...l.slice(i + 1)]).map(p => [x, ...p]));
            const legs = o => { const t = [w.o, ...o.map(i => P[i]), w.d]; return t.slice(1).map((b, i) => ({ distance: { value: km(t[i], b) * 1000 }, duration: { value: km(t[i], b) * 72 } })); }, soma = o => legs(o).reduce((s, l) => s + l.distance.value, 0);
            const idx = P.map((_, i) => i), o = idx.length > 6 ? idx : per(idx).sort((a, b) => soma(a) - soma(b))[0]; return { routes: [{ waypoint_order: o, legs: legs(o) }] }; } };
        return w; },
    },
    CalendarApp: { getDefaultCalendar: () => ({ createAllDayEvent: (t, d, o) => { const id = 'ev' + (log.eventos.size + 1) + Math.random(); log.eventos.set(id, { t, d, o }); return { getId: () => id }; }, getEventById: id => (log.eventos.has(id) ? { deleteEvent: () => log.eventos.delete(id) } : null) }) },
    MailApp: { sendEmail: m => log.emails.push(m) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'dono@exemplo.com' }) },
    Drive: { Files: { create: (m, b) => { const id = 'arq' + (log.arquivos.length + 1); log.arquivos.push({ id, ...m, bytes: b?.getBytes?.().length }); return { id, webViewLink: 'https://drive.google.com/file/d/' + id }; } } },
    ScriptApp: { WeekDay: { FRIDAY: 5 }, getProjectTriggers: () => [...log.gatilhos], deleteTrigger: t => log.gatilhos.splice(log.gatilhos.indexOf(t), 1), newTrigger: f => { const g = { f }, b = new Proxy({}, { get: (_, k) => k === 'create' ? () => (log.gatilhos.push(g), g) : () => b }); return b; } },
  });
  const raiz = path.join(__dirname, '..');
  const fontes = [path.join(raiz, 'app/js/regras.js'), ...['Codigo', 'Planilha', 'Robos', 'Instalar'].map(n => path.join(raiz, 'servidor', n + '.gs'))];
  vm.runInContext(fontes.map(f => fs.readFileSync(f, 'utf8')).join('\n') + '\nglobalThis.G = { lerTabela, gravarLinha, instalar, doPost, doGet, onEdit, roboPendencias, roboDaManha, roboDaSemana, codigoDeAtivacao, abrirLink, AJUSTES };', ctx);
  const G = ctx.G;
  G.instalar();
  return {
    G, log, abas, chave: () => prop.get('CHAVE'), travar: v => { travado = v; },
    pedir: (corpo, chave = prop.get('CHAVE')) => JSON.parse(G.doPost({ postData: { contents: JSON.stringify({ chave, ...corpo }) } }).getContent()),
    cru: t => JSON.parse(G.doPost({ postData: { contents: t } }).getContent()),
    ajustar: (nome, v) => { const a = abas.find(x => x.n === 'Ajustes'); a.d.find(l => l[0] === nome)[1] = v; },
    texto: t => { abas.find(x => x.n === 'Procuração').d[1] = [t]; },
  };
}
module.exports = { criarGoogle };
