// Bir X gönderisine gelen yanıtlar, resmî X API v2 ile. Okunan her gönderi ücretli.

export async function readReplies(postId, sinceId, max, token) {
  const q = new URLSearchParams({
    query: `conversation_id:${postId}`,
    max_results: String(Math.max(10, Math.min(100, max))),
    'tweet.fields': 'created_at,author_id',
    expansions: 'author_id',
    'user.fields': 'username',
  });
  if (sinceId) q.set('since_id', sinceId);
  const r = await fetch('https://api.x.com/2/tweets/search/recent?' + q, {
    headers: { authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('X ' + r.status);
  return fromSearch(await r.json());
}

export function fromSearch(body) {
  const users = new Map((body.includes?.users || []).map((u) => [u.id, u.username]));
  return {
    read: (body.data || []).length,
    newest: body.meta?.newest_id || null,
    messages: (body.data || []).map((p) => ({
      id: 'x:' + p.id,
      source: 'x',
      name: '@' + (users.get(p.author_id) || p.author_id),
      who: p.author_id,
      text: p.text.replace(/^(@\w+\s+)+/, ''),
      at: Date.parse(p.created_at) || Date.now(),
    })),
  };
}
