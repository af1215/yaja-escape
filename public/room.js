// claude.ai 밖에서도 멀티 대기실이 되도록 같은 모양의 room 을 WebSocket 으로 만든다
(() => {
  if (window.claude || !/^https?:$/.test(location.protocol)) return;
  function open(name) {
    const peers = new Map(), subs = new Set();
    let ws, id = 'me', mine = {}, sent = '', left = false, wait = 1000;
    const list = () => [{ peer: id, presence: mine, sameTab: true, kind: 'viewer', updatedAt: Date.now() },
      ...[...peers].map(([peer, v]) => ({ peer, presence: v.presence, sameTab: false, kind: 'viewer', updatedAt: v.at }))];
    const emit = () => subs.forEach(fn => fn({ peers: list() }));
    const flush = () => { const s = JSON.stringify(mine); if (ws.readyState === 1 && s !== sent) ws.send(sent = s); };
    function connect() {
      ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/ws?room=' + name);
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.type === 'hello') { id = m.id; wait = 1000; peers.clear(); m.peers.forEach(p => peers.set(p.id, { presence: p.presence, at: 0 })); sent = ''; flush(); }
        else if (m.type === 'peer') peers.set(m.id, { presence: m.presence, at: Date.now() });
        else if (m.type === 'bye') peers.delete(m.id);
        emit();
      };
      ws.onclose = () => { peers.clear(); emit(); if (!left) setTimeout(connect, wait = Math.min(wait * 2, 15000)); };
    }
    connect();
    return {
      peers: list,
      onPeers(fn) { subs.add(fn); fn({ peers: list() }); return () => subs.delete(fn); },
      async presence(patch) { Object.assign(mine, patch); flush(); },
      async join(n) { return open(n); },
      leave() { left = true; subs.clear(); ws.close(); },
    };
  }
  let main;
  window.claude = { use: async n => (n === 'room' ? (main ||= open('main')) : null) };
})();
