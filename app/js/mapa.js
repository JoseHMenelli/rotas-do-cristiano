/* MAPA: com sinal mostra as ruas (OpenStreetMap); sem sinal mostra os municípios guardados no app. */

const Mapa = (() => {
  let mapa, camadaPinos, camadaRota, ruas, eu, ajustado = false;

  function iniciar(el) {
    mapa = L.map(el, { zoomControl: false, preferCanvas: true, attributionControl: true }).setView([-20.2, -40.6], 9);
    mapa.attributionControl.setPrefix(false);
    const linhas = MUNICIPIOS_ES.flatMap(m => m.a.map(a => L.polygon(a, { color: '#8fb0cc', weight: 1, fillColor: '#fff', fillOpacity: .55, interactive: false })));
    L.layerGroup(linhas).addTo(mapa);
    MUNICIPIOS_ES.forEach(m => L.marker(m.s, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'nomeCidade', html: esc(m.n), iconSize: null }) }).addTo(mapa));
    const zoom = () => el.classList.toggle('longe', mapa.getZoom() < 10);
    mapa.on('zoomend', zoom); zoom();
    camadaRota = L.layerGroup().addTo(mapa);
    camadaPinos = L.layerGroup().addTo(mapa);
    ligarRuas(el);
    addEventListener('online', () => ligarRuas(el)); addEventListener('offline', () => ligarRuas(el));
  }

  function ligarRuas(el) {
    const pode = navigator.onLine && !window.DEMO;
    if (pode && !ruas) ruas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores do OpenStreetMap' });
    if (!ruas) return;
    if (pode) ruas.addTo(mapa); else ruas.remove();
    el.classList.toggle('comRuas', pode);
  }

  const pino = (cor, texto) => L.divIcon({
    className: 'pino', iconSize: [34, 42], iconAnchor: [17, 40],
    html: `<svg viewBox="0 0 34 42" width="34" height="42"><path d="M17 1C8 1 1.5 7.6 1.5 16.2 1.5 27 17 41 17 41s15.5-14 15.5-24.800C32.5 7.6 26 1 17 1z" fill="${cor}" stroke="#fff" stroke-width="2"/>${texto ? `<text x="17" y="22" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">${texto}</text>` : '<circle cx="17" cy="16" r="5.5" fill="#fff"/>'}</svg>`,
  });

  function desenhar(clientes, ordemHoje, partida, aoTocar) {
    if (!mapa) return;
    mapa.invalidateSize();
    camadaPinos.clearLayers(); camadaRota.clearLayers();
    const num = new Map(ordemHoje.map((c, i) => [c.id, i + 1]));
    // clientes no mesmo ponto: abre em leque para nenhum esconder o outro
    const vistos = new Map();
    clientes.filter(temPonto).forEach(c => {
      const k = c.lat.toFixed(4) + c.lng.toFixed(4), n = vistos.get(k) || 0; vistos.set(k, n + 1);
      const ang = n * 2.4, raio = n ? .0016 + n * .0004 : 0;
      L.marker([c.lat + Math.sin(ang) * raio, c.lng + Math.cos(ang) * raio], {
        icon: pino(num.has(c.id) ? '#0f2240' : statusDe(c.status).cor, num.get(c.id)), title: c.nome, alt: c.nome, zIndexOffset: num.has(c.id) ? 1000 : 0,
      }).on('click', () => aoTocar(c.id)).addTo(camadaPinos);
    });
    const linha = [partida, ...ordemHoje].filter(temPonto).map(p => [p.lat, p.lng]);
    if (linha.length > 1) L.polyline(linha, { color: '#0f2240', weight: 4, opacity: .8, dashArray: '2 9', lineCap: 'round' }).addTo(camadaRota);
    if (partida) L.circleMarker([partida.lat, partida.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#0aa8e0', fillOpacity: 1 }).bindTooltip('Partida').addTo(camadaRota);
    const todos = clientes.filter(temPonto).map(c => [c.lat, c.lng]);
    if (!ajustado && todos.length) { mapa.fitBounds(todos, { padding: [46, 46], maxZoom: 13 }); ajustado = true; }
  }

  return {
    iniciar, desenhar, pronto: () => !!mapa,
    focar: (p, z = 14) => mapa?.setView([p.lat, p.lng], z),
    verRota: pts => pts.length && mapa?.fitBounds(pts.map(p => [p.lat, p.lng]), { padding: [50, 50], maxZoom: 14 }),
    mostrarEu(p) { eu?.remove(); eu = L.circleMarker([p.lat, p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#c8371e', fillOpacity: 1 }).bindTooltip('Você').addTo(mapa); mapa.setView([p.lat, p.lng], 13); },
  };
})();
