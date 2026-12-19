// A tiny in-memory stand-in for the Redis commands the server uses (sorted sets, hashes, plain keys).
export function fakeRedis() {
  const z = new Map(), h = new Map(), kv = new Map(), lists = new Map();
  const zset = (k) => (z.has(k) ? z.get(k) : (z.set(k, new Map()), z.get(k)));
  const sorted = (k) => [...zset(k).entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const run = ([cmd, ...a]) => {
    switch (cmd) {
      case 'ZADD': { const [k, gt, score, m] = a; const s = zset(k); if (gt !== 'GT') throw new Error('GT'); if (!s.has(m) || Number(score) > s.get(m)) s.set(m, Number(score)); return 1; }
      case 'ZREVRANGE': { const all = sorted(a[0]), stop = Number(a[2]) < 0 ? all.length + Number(a[2]) : Number(a[2]); return all.slice(Number(a[1]), stop + 1).flatMap(([m, s]) => [m, String(s)]); }
      case 'ZREVRANK': { const i = sorted(a[0]).findIndex(([m]) => m === a[1]); return i < 0 ? null : i; }
      case 'ZCARD': return zset(a[0]).size;
      case 'ZSCORE': { const v = zset(a[0]).get(a[1]); return v === undefined ? null : String(v); }
      case 'HDEL': { const m = h.get(a[0]); let n = 0; for (const f of a.slice(1)) if (m?.delete(f)) n++; return n; }
      case 'HSET': { const k = a[0]; if (!h.has(k)) h.set(k, new Map()); for (let i = 1; i < a.length; i += 2) h.get(k).set(a[i], String(a[i + 1])); return 1; }
      case 'HSETNX': { const k = a[0]; if (!h.has(k)) h.set(k, new Map()); if (h.get(k).has(a[1])) return 0; h.get(k).set(a[1], String(a[2])); return 1; }
      case 'RENAMENX': { if (!h.has(a[0])) throw new Error('no such key'); if (h.has(a[1])) return 0; h.set(a[1], h.get(a[0])); h.delete(a[0]); return 1; }
      case 'HGET': return h.get(a[0])?.get(a[1]) ?? null;
      case 'HMGET': return a.slice(1).map((f) => h.get(a[0])?.get(f) ?? null);
      case 'HGETALL': return [...(h.get(a[0]) ?? new Map()).entries()].flat();
      case 'SET': { const [k, v, ...opts] = a; if (opts.includes('NX') && kv.has(k)) return null; kv.set(k, String(v)); return 'OK'; }
      case 'GET': return kv.get(a[0]) ?? null;
      case 'DEL': { let n = 0; for (const k of a) if (kv.delete(k)) n++; return n; }
      case 'INCRBY': { const v = Number(kv.get(a[0]) ?? 0) + Number(a[1]); kv.set(a[0], String(v)); return v; }
      case 'HINCRBY': { const k = a[0]; if (!h.has(k)) h.set(k, new Map()); const v = Number(h.get(k).get(a[1]) ?? 0) + Number(a[2]); h.get(k).set(a[1], String(v)); return v; }
      case 'INCR': { const v = Number(kv.get(a[0]) ?? 0) + 1; kv.set(a[0], String(v)); return v; }
      case 'EXPIRE': return 1;
      case 'LPUSH': { const l = lists.get(a[0]) ?? []; for (const v of a.slice(1)) l.unshift(String(v)); lists.set(a[0], l); return l.length; }
      case 'LTRIM': { const l = lists.get(a[0]) ?? []; const stop = Number(a[2]) < 0 ? l.length + Number(a[2]) : Number(a[2]); lists.set(a[0], l.slice(Number(a[1]), stop + 1)); return 'OK'; }
      case 'LRANGE': { const l = lists.get(a[0]) ?? []; const stop = Number(a[2]) < 0 ? l.length + Number(a[2]) : Number(a[2]); return l.slice(Number(a[1]), stop + 1); }
      default: throw new Error(cmd);
    }
  };
  const redis = async (cmds) => cmds.map(run);
  redis.kv = kv;
  redis.store = { entries: () => [...kv.entries(), ...[...h.entries()].map(([k, m]) => [k, [...m.entries()]])] };
  return redis;
}
