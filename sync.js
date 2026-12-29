const HOST_PREFIX = "downbeat-";

export class RoomSync extends EventTarget {
  constructor() {
    super();
    this.peer = null;
    this.role = null;
    this.room = null;
    this.host = false;
    this.connections = new Set();
    this.hostConnection = null;
    this.clockSamples = [];
    this.pingTimer = null;
  }

  async connect(room, role) {
    if (!window.Peer) throw new Error("PeerJS did not load. Check your internet connection and reload.");
    this.room = room.toUpperCase();
    this.role = role;
    this.host = role === "operator";
    const peerId = this.host ? `${HOST_PREFIX}${this.room.toLowerCase()}` : undefined;
    this.peer = new window.Peer(peerId, { debug: 1 });
    this.peer.on("open", id => {
      this.dispatchEvent(new CustomEvent("status", { detail: { status: this.host ? "waiting" : "connecting", id } }));
      if (!this.host) this.connectToHost();
    });
    this.peer.on("connection", connection => this.acceptConnection(connection));
    this.peer.on("disconnected", () => this.dispatchEvent(new CustomEvent("status", { detail: { status: "disconnected" } })));
    this.peer.on("error", error => this.dispatchEvent(new CustomEvent("error", { detail: { message: this.explainError(error) } })));
  }

  connectToHost() {
    if (!this.peer || this.peer.destroyed) return;
    this.hostConnection = this.peer.connect(`${HOST_PREFIX}${this.room.toLowerCase()}`, { reliable: true, metadata: { role: this.role } });
    this.acceptConnection(this.hostConnection);
  }

  acceptConnection(connection) {
    if (this.connections.has(connection)) return;
    this.connections.add(connection);
    if (!this.host) this.hostConnection = connection;
    connection.on("open", () => {
      this.dispatchEvent(new CustomEvent("status", { detail: { status: "connected", role: connection.metadata?.role } }));
      if (this.host) this.dispatchEvent(new CustomEvent("client", { detail: { connected: true, role: connection.metadata?.role || "team member" } }));
      else {
        this.send({ type: "HELLO", role: this.role });
        this.startClockSync();
      }
    });
    connection.on("data", data => this.onData(connection, data));
    connection.on("close", () => {
      this.connections.delete(connection);
      if (this.host) this.dispatchEvent(new CustomEvent("client", { detail: { connected: false, role: connection.metadata?.role || "team member" } }));
      else {
        this.stopClockSync();
        this.dispatchEvent(new CustomEvent("status", { detail: { status: "disconnected" } }));
      }
    });
    connection.on("error", error => this.dispatchEvent(new CustomEvent("error", { detail: { message: error.message || "Peer connection error." } })));
  }

  onData(connection, data) {
    if (!data || typeof data !== "object" || typeof data.type !== "string") return;
    if (data.type === "CLOCK_PING" && this.host) {
      const receivedAt = Date.now();
      this.sendTo(connection, { type: "CLOCK_PONG", clientSentAt: Number(data.sentAt), hostReceivedAt: receivedAt, hostSentAt: Date.now() });
      return;
    }
    if (data.type === "CLOCK_PONG" && !this.host) {
      const clientReceivedAt = Date.now();
      const offset = ((Number(data.hostReceivedAt) - Number(data.clientSentAt)) + (Number(data.hostSentAt) - clientReceivedAt)) / 2;
      if (Number.isFinite(offset)) {
        this.clockSamples.push(offset);
        this.clockSamples = this.clockSamples.slice(-5);
        const sorted = [...this.clockSamples].sort((a, b) => a - b);
        this.dispatchEvent(new CustomEvent("clock", { detail: { offset: sorted[Math.floor(sorted.length / 2)] } }));
      }
      return;
    }
    if (data.type === "HELLO" && this.host) {
      this.dispatchEvent(new CustomEvent("client", { detail: { connected: true, role: data.role || "team member" } }));
      this.dispatchEvent(new CustomEvent("message", { detail: { ...data, from: connection } }));
      return;
    }
    this.dispatchEvent(new CustomEvent("message", { detail: { ...data, from: connection } }));
  }

  startClockSync() {
    this.stopClockSync();
    this.pingTimer = window.setInterval(() => this.send({ type: "CLOCK_PING", sentAt: Date.now() }), 2000);
    this.send({ type: "CLOCK_PING", sentAt: Date.now() });
  }

  stopClockSync() {
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    this.pingTimer = null;
  }

  send(message) {
    if (this.host) this.broadcast(message);
    else this.sendTo(this.hostConnection, message);
  }

  sendTo(connection, message) {
    if (connection?.open) connection.send(message);
  }

  broadcast(message) {
    for (const connection of this.connections) this.sendTo(connection, message);
  }

  explainError(error) {
    if (error.type === "unavailable-id") return "That room code is already hosting. Try another four-character code.";
    if (error.type === "peer-unavailable") return "Room not found. Check the code and make sure the operator is hosting.";
    if (error.type === "network") return "PeerJS signaling is unavailable. Check your internet connection.";
    return error.message || "Unable to connect to the room.";
  }

  close() {
    this.stopClockSync();
    for (const connection of this.connections) connection.close();
    this.connections.clear();
    this.peer?.destroy();
    this.peer = null;
  }
}
