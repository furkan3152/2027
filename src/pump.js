// pump.fun canlı sohbetinin salt okunur bağlantısı. Resmî bir API değil; pump.fun
// protokolü değiştirirse yalnızca bu dosya güncellenir. Hesap ya da çerez kullanmaz.

const CHAT = 'https://livechat.pump.fun/socket.io/?EIO=4&transport=websocket';

export function readFrame(frame) {
  const m = /^(\d+)([\s\S]*)$/.exec(frame);
  if (!m) return null;
  if (m[1] === '2') return { type: 'ping' };
  if (m[1] === '0') return { type: 'open' };
  if (m[1] === '40') return { type: 'ready' };
  let data;
  try {
    data = JSON.parse(m[2]);
  } catch {
    return null;
  }
  if (m[1] === '430') return data[0]?.error ? { type: 'refused' } : { type: 'joined' };
  if (m[1] === '431') return { type: 'messages', list: Array.isArray(data[0]) ? data[0] : data[0]?.messages || [] };
  if (m[1] === '42' && data[0] === 'newMessage') return { type: 'messages', list: [data[1]] };
  return null;
}

export const toMessage = (p) =>
  p && p.id && p.message
    ? { id: 'pump:' + p.id, source: 'pump', name: p.username || String(p.userAddress || '?').slice(0, 6), who: p.userAddress || '', text: p.message, at: Date.parse(p.timestamp) || Date.now() }
    : null;

export async function openPump(contract, { onMessages, onState }) {
  const response = await fetch(CHAT, { headers: { Upgrade: 'websocket' } });
  const ws = response.webSocket;
  if (!ws) throw new Error('pump.fun ' + response.status);
  ws.accept();
  ws.addEventListener('message', ({ data }) => {
    const f = readFrame(String(data));
    if (!f) return;
    if (f.type === 'ping') ws.send('3');
    if (f.type === 'open') ws.send('40{}');
    if (f.type === 'ready') ws.send('420' + JSON.stringify(['joinRoom', { roomId: contract, username: 'anonymous' }]));
    if (f.type === 'refused') ws.close(1000, 'refused');
    if (f.type === 'joined') {
      onState('on');
      ws.send('421' + JSON.stringify(['getMessageHistory', { roomId: contract, before: null, limit: 100 }]));
    }
    if (f.type === 'messages') onMessages(f.list.map(toMessage).filter(Boolean));
  });
  ws.addEventListener('close', () => onState('off'));
  ws.addEventListener('error', () => onState('off'));
  return ws;
}

export async function pumpViewers(contract) {
  const r = await fetch('https://livestream-api.pump.fun/livestream?mintId=' + contract, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  const d = await r.json();
  return d?.isLive ? { live: true, viewers: Number(d.numParticipants) || 0 } : { live: false, viewers: 0 };
}

// Coinin en likit çiftindeki market cap (DexScreener, herkese açık uç).
export async function marketCap(contract) {
  const r = await fetch('https://api.dexscreener.com/latest/dex/tokens/' + contract, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) return null;
  return bestCap(await r.json(), contract);
}
export function bestCap(body, contract) {
  const pairs = (body?.pairs || []).filter((p) => p.baseToken?.address === contract && p.marketCap > 0);
  pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  return pairs[0] ? Math.round(pairs[0].marketCap) : null;
}
