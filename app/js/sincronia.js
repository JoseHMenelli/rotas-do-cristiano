/* SINCRONIA: leva para a planilha o que mudou no celular e traz o que mudou lá.
   Regra de ouro: um item só sai da fila depois que o servidor confirmar que gravou. */

const Sincronia = (() => {
  let rodando = null, aoMudar = () => {}, espera;
  const estado = { situacao: 'parado', pendentes: 0, erro: '', ultima: '' };
  const avisar = m => { Object.assign(estado, m); aoMudar(estado); };

  async function chamar(corpo, segundos = 40) {
    const a = await Banco.config('ativacao');
    if (!a) throw new Error('O app ainda não foi ligado à planilha.');
    const corta = new AbortController(), t = setTimeout(() => corta.abort(), segundos * 1000);
    try {
      // text/plain evita a "pergunta prévia" (CORS) que o Apps Script não sabe responder
      const r = await fetch(a.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ chave: a.chave, ...corpo }), signal: corta.signal });
      const j = JSON.parse(await r.text());
      if (!j.ok) throw new Error(j.erro || 'O servidor recusou.');
      return j;
    } catch (e) {
      if (e instanceof SyntaxError) throw new Error('A planilha respondeu algo inesperado. Confira o código de ativação.');
      if (e.name === 'AbortError' || e instanceof TypeError) throw new Error('Sem conexão com a planilha agora.');
      throw e;
    } finally { clearTimeout(t); }
  }

  async function rodar() {
    if (!(await Banco.config('ativacao'))) return avisar({ situacao: 'desligado', pendentes: (await Banco.ler('fila')).length });
    if (!navigator.onLine) return avisar({ situacao: 'semSinal', pendentes: await contar() });
    avisar({ situacao: 'enviando', erro: '' });
    try {
      let mais = true;
      while (mais) {
        const fila = (await Banco.ler('fila')).slice(0, 100);
        const envio = { clientes: [], visitas: [] };
        for (const f of fila) { const reg = await Banco.ler(f.loja, f.registro); if (reg) envio[f.loja].push(reg); }
        const r = await chamar({ acao: 'sincronizar', desde: await Banco.config('rev', 0), ...envio });
        const naFila = new Map((await Banco.ler('fila')).map(f => [f.id, f]));
        const gravar = [];
        // Só tira da fila se o item não foi mexido de novo enquanto a internet trabalhava
        for (const f of fila) if (naFila.get(f.id)?.em === f.em) { gravar.push({ loja: 'fila', id: f.id, apagar: true }); naFila.delete(f.id); }
        for (const loja of ['clientes', 'visitas']) for (const reg of r[loja]) if (!naFila.has(loja + ':' + reg.id)) gravar.push({ loja, valor: reg });
        gravar.push({ loja: 'config', valor: { id: 'rev', valor: r.rev } }, { loja: 'config', valor: { id: 'procuracao', valor: !!r.procuracao } });
        await Banco.gravar(gravar);
        mais = naFila.size > 0 && fila.length > 0;
      }
      for (const foto of (await Banco.ler('fotos')).filter(f => !f.url)) {
        const r = await chamar({ acao: 'foto', id: foto.id, visitaId: foto.visitaId, dados: foto.dados.split(',')[1] }, 90);
        await Banco.guardar('fotos', { ...foto, url: r.url });
      }
      const quando = new Date().toISOString();
      await Banco.salvarConfig('ultimaSincronia', quando);
      const resta = await contar();                                    // algo pode ter sido salvo enquanto enviava
      avisar({ situacao: resta ? 'guardado' : 'emDia', pendentes: resta, ultima: quando });
      if (resta) agendar();
    } catch (e) { avisar({ situacao: 'erro', erro: e.message, pendentes: await contar() }); }
  }

  const contar = async () => (await Banco.ler('fila')).length + (await Banco.ler('fotos')).filter(f => !f.url).length;
  const agendar = () => { clearTimeout(espera); espera = setTimeout(async () => { await rodando; agora(); }, 1200); };
  const agora = () => (rodando ??= rodar().finally(() => { rodando = null; }));

  return {
    agora, chamar, contar, estado,
    daquiAPouco: async () => { agendar(); const pendentes = await contar(); avisar({ situacao: estado.situacao === 'emDia' ? 'guardado' : estado.situacao, pendentes }); },
    escutar: f => { aoMudar = f; },
    /* Grava o registro e coloca na fila na MESMA operação: nunca existe um sem o outro. */
    salvar(loja, registro, extras = []) {
      const em = registro.atualizadoEm = new Date().toISOString();
      return Banco.gravar([{ loja, valor: registro }, { loja: 'fila', valor: { id: loja + ':' + registro.id, loja, registro: registro.id, em: em + Math.random() } }, ...extras]);
    },
  };
})();
