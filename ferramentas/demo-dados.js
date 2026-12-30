/* Dados INVENTADOS para a demonstração. Nenhum cliente real. */
window.DEMO = async B => {
  const h = dataLocal(), agora = new Date().toISOString(), d = n => somarDias(h, n);
  const L = [
    ['Antônio Ferreira', 'Cariacica', -20.3391, -40.3842, 'proposta', h, '', 'Metálico', 'Indicação'],
    ['Marlene Souza', 'Cariacica', -20.3052, -40.4011, 'visitado', h, '', 'Colonial', 'César'],
    ['Paulo Zanotti', 'Santa Teresa', -19.9358, -40.6003, 'negociacao', h, '', 'Fibrocimento', 'Próprio'],
    ['Sítio Boa Vista', 'Itarana', -19.8741, -40.8752, 'agendado', h, '', 'Solo', 'DCN Solar'],
    ['Cláudia Martins', 'Vitória', -20.2921, -40.2996, 'novo', h, '', 'Laje', 'Indicação'],
    ['Mercado Avenida', 'Cariacica', -20.3478, -40.4102, 'proposta', '', d(-2), 'Metálico', 'DCN Solar'],
    ['Renato Lopes', 'Vitória', -20.2795, -40.3051, 'contato', '', d(1), 'Laje', 'Marcos William'],
    ['Ivone Krüger', 'Santa Maria de Jetibá', -20.0302, -40.7415, 'negociacao', '', d(3), 'Metálico', 'Indicação'],
    ['Granja Pontal', 'Santa Maria de Jetibá', -20.0561, -40.7702, 'novo', '', '', 'Solo', 'César'],
    ['Sérgio Dalla', 'Santa Teresa', -19.9524, -40.6187, 'novo', '', '', 'Colonial', 'Outro representante'],
    ['Padaria Central', 'Vila Velha', -20.3329, -40.2925, 'proposta', d(1), '', 'Laje', 'Próprio'],
    ['Juliana Prado', 'Vila Velha', -20.3701, -40.3102, 'visitado', d(1), '', 'Fibrocimento', 'Indicação'],
    ['Oficina do Beto', 'Serra', -20.1287, -40.3075, 'agendado', d(1), '', 'Metálico', 'DCN Solar'],
    ['Neusa Barbosa', 'Viana', -20.3902, -40.4933, 'novo', '', '', 'Colonial', 'Indicação'],
    ['Família Rocha', 'Domingos Martins', -20.3631, -40.6594, 'entregue', '', '', 'Metálico', 'Próprio'],
    ['Posto Serrano', 'Serra', -20.1902, -40.2561, 'fechado', '', '', 'Metálico', 'César'],
  ];
  await B.gravar([
    ...L.map(([nome, cidade, lat, lng, status, visitarEm, retorno, telhado, origem], i) => ({ loja: 'clientes', valor: { id: 'demo' + String(i).padStart(4, '0'), nome, cidade, lat, lng, status, visitarEm, retorno, telhado, origem, precisao: 'link', telefone: '27 90000-00' + String(10 + i), consumo: String(300 + i * 45), padrao: ['Monofásico', 'Bifásico', 'Trifásico'][i % 3], proximoPasso: retorno ? 'Levar proposta' : '', criadoEm: agora, atualizadoEm: agora, excluido: false, fechadoEm: ['fechado', 'entregue'].includes(status) ? agora : '' } })),
    ...[1, 5, 14].map((i, k) => ({ loja: 'visitas', valor: { id: 'demov00' + k, clienteId: 'demo' + String(i).padStart(4, '0'), em: new Date(Date.now() - (k + 1) * 864e5).toISOString(), resultado: ['pensar', 'proposta', 'fechou'][k], obs: ['Quer falar com a esposa antes', 'Pediu proposta com 12 placas', 'Assinou a proposta'][k], criadoEm: agora, atualizadoEm: agora } })),
    { loja: 'config', valor: { id: 'partida', valor: { lat: -20.2638, lng: -40.4165, nome: 'casa' } } },
  ]);
};
