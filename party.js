/* PartyKit (Cloudflare) wrapper: one Party instance per lobby code. */
import { RoomCore } from "./core.js";

export default class Relay {
  constructor(room) { this.room = room; this.core = new RoomCore(); }
  onConnect(conn) {
    const wrapped = { send: (s) => conn.send(s), close: () => conn.close() };
    this.core.join(wrapped, conn.id);
  }
  onMessage(message, sender) { this.core.message(sender.id, typeof message === "string" ? message : ""); }
  onClose(conn) { this.core.leave(conn.id); }
  onError(conn) { this.core.leave(conn.id); }
}
