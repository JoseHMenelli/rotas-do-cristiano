/* BANCO DO CELULAR (IndexedDB). É ele que faz o app funcionar na roça.
   Tudo é gravado aqui primeiro; a planilha recebe depois, quando houver sinal. */

const Banco = (() => {
  const LOJAS = ['clientes', 'visitas', 'fotos', 'fila', 'config'];
  let db = null;
  const memoria = Object.fromEntries(LOJAS.map(l => [l, new Map()])); // reserva se o navegador bloquear o banco

  function abrir(nome = 'rotas-cristiano') {
    return new Promise(ok => {
      let pedido;
      try { pedido = indexedDB.open(nome, 1); } catch { return ok(false); }
      pedido.onupgradeneeded = () => LOJAS.forEach(l => pedido.result.createObjectStore(l, { keyPath: 'id' }));
      pedido.onsuccess = () => { db = pedido.result; ok(true); };
      pedido.onerror = () => ok(false);
    });
  }

  /* Grava várias coisas de uma vez: ou grava tudo, ou não grava nada. */
  function gravar(itens) {
    if (!db) { itens.forEach(i => i.apagar ? memoria[i.loja].delete(i.id) : memoria[i.loja].set(i.valor.id, structuredClone(i.valor))); return Promise.resolve(); }
    return new Promise((ok, erro) => {
      const t = db.transaction([...new Set(itens.map(i => i.loja))], 'readwrite');
      itens.forEach(i => i.apagar ? t.objectStore(i.loja).delete(i.id) : t.objectStore(i.loja).put(i.valor));
      t.oncomplete = () => ok(); t.onerror = t.onabort = () => erro(t.error || new Error('Não consegui gravar no celular.'));
    });
  }

  function ler(loja, id) {
    if (!db) return Promise.resolve(id === undefined ? [...memoria[loja].values()] : memoria[loja].get(id));
    return new Promise((ok, erro) => {
      const o = db.transaction(loja).objectStore(loja), p = id === undefined ? o.getAll() : o.get(id);
      p.onsuccess = () => ok(p.result); p.onerror = () => erro(p.error);
    });
  }

  return {
    abrir, gravar, ler,
    guardar: (loja, valor) => gravar([{ loja, valor }]),
    apagar: (loja, id) => gravar([{ loja, id, apagar: true }]),
    config: async (id, padrao) => (await ler('config', id))?.valor ?? padrao,
    salvarConfig: (id, valor) => gravar([{ loja: 'config', valor: { id, valor } }]),
    emMemoria: () => !db,
  };
})();
