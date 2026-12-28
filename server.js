// 야자 탈출: 정적 파일 + 멀티 대기실 서버
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

const FILES = { '/': ['index.html', 'text/html'], '/room.js': ['room.js', 'text/javascript'] };
for (const f of Object.values(FILES)) {
  f.push(fs.readFileSync(path.join(__dirname, 'public', f[0])));
  f.push(zlib.gzipSync(f[2]));
}
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/healthz') return res.end('ok');
  const f = Object.hasOwn(FILES, url) && FILES[url];
  if (!f) { res.writeHead(404); return res.end('not found'); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  res.writeHead(200, { 'content-type': f[1] + '; charset=utf-8', 'cache-control': 'no-cache', vary: 'accept-encoding', ...(gz && { 'content-encoding': 'gzip' }) });
  res.end(gz ? f[3] : f[2]);
});

const rooms = new Map(); // 방 이름 -> Map(id -> {ws, presence})
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });
const send = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));
wss.on('connection', (ws, req) => {
  ws.on('error', () => {});
  const name = new URL(req.url, 'http://x').searchParams.get('room') || '';
  if (!/^[a-z0-9-]{1,32}$/.test(name)) return ws.close(1008, 'bad room');
  const room = rooms.get(name) || new Map();
  if (room.size >= 32) return ws.close(1013, 'full');
  rooms.set(name, room);
  const id = crypto.randomUUID(), me = { ws, presence: {} };
  send(ws, { type: 'hello', id, peers: [...room].map(([i, p]) => ({ id: i, presence: p.presence })) });
  room.set(id, me);
  const others = msg => { for (const [i, p] of room) if (i !== id) send(p.ws, msg); };
  others({ type: 'peer', id, presence: {} });
  let count = 0, since = Date.now();
  ws.on('message', data => {
    if (Date.now() - since > 1000) { since = Date.now(); count = 0; }
    if (++count > 40) return;
    let p; try { p = JSON.parse(data); } catch { return; }
    if (!p || typeof p !== 'object' || Array.isArray(p)) return;
    me.presence = p;
    others({ type: 'peer', id, presence: p });
  });
  ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  ws.on('close', () => { room.delete(id); others({ type: 'bye', id }); if (!room.size) rooms.delete(name); });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 30000);

const port = process.env.PORT || 10000;
server.listen(port, '0.0.0.0', () => console.log('listening on ' + port));
