/* Shared relay logic. A "conn" is any object with .send(string) and .close(). */
export const TOPICS = new Set(["fx", "ia", "note", "vb", "vc", "ex", "wh", "ad"]);
export const LIMITS = { maxPeers: 16, maxMsg: 16384, maxPresence: 8192, maxEvent: 2048, rate: 25, burst: 60 };

function bucket(now, st) {
  const dt = Math.max(0, (now - st.t) / 1000);
  st.t = now;
  st.n = Math.min(LIMITS.burst, st.n + dt * LIMITS.rate);
  if (st.n < 1) return false;
  st.n -= 1;
  return true;
}

export class RoomCore {
  constructor() { this.peers = new Map(); }

  join(conn, id) {
    if (this.peers.size >= LIMITS.maxPeers) {
      conn.send(JSON.stringify({ t: "full" }));
      conn.close();
      return null;
    }
    this.peers.set(id, { conn, presence: {}, rl: { t: Date.now(), n: LIMITS.burst } });
    const list = [];
    for (const [pid, p] of this.peers) if (pid !== id) list.push({ peer: pid, presence: p.presence });
    conn.send(JSON.stringify({ t: "welcome", you: id, peers: list }));
    this.broadcast({ t: "join", peer: id, presence: {} }, id);
    return id;
  }

  leave(id) {
    if (!this.peers.delete(id)) return;
    this.broadcast({ t: "leave", peer: id });
  }

  message(id, raw) {
    const me = this.peers.get(id);
    if (!me) return;
    if (typeof raw !== "string" || raw.length > LIMITS.maxMsg) return;
    if (!bucket(Date.now(), me.rl)) return;
    let m;
    try { m = JSON.parse(raw); } catch (_) { return; }
    if (!m || typeof m !== "object") return;
    if (m.t === "pres") {
      const s = JSON.stringify(m.d === undefined ? null : m.d);
      if (!m.d || typeof m.d !== "object" || Array.isArray(m.d) || s.length > LIMITS.maxPresence) return;
      me.presence = m.d;
      this.broadcast({ t: "pres", peer: id, d: m.d }, id);
    } else if (m.t === "ev") {
      if (typeof m.topic !== "string" || !TOPICS.has(m.topic)) return;
      const s = JSON.stringify(m.d === undefined ? null : m.d);
      if (s.length > LIMITS.maxEvent) return;
      this.broadcast({ t: "ev", peer: id, topic: m.topic, d: m.d }, id);
    } else if (m.t === "ping") {
      me.conn.send('{"t":"pong"}');
    }
  }

  broadcast(obj, exceptId) {
    const s = JSON.stringify(obj);
    for (const [pid, p] of this.peers) {
      if (pid === exceptId) continue;
      try { p.conn.send(s); } catch (_) {}
    }
  }
}
