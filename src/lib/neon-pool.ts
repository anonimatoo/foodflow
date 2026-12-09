import { Client, Pool, type PoolConfig } from "pg";
import { parseDatabaseUrl } from "./database-url";

const channelBound = new WeakSet<object>();

// pg 8 offers channel binding but can fall back. Its SASL final event is emitted
// before the stock handler clears the session. Pool.verify accepts only clients
// for which the stock connection also completed successfully.
class BoundClient extends Client {
  constructor(config?: ConstructorParameters<typeof Client>[0]) {
    super(config);
    const protocol = this as unknown as {
      connection: { once(event: "authenticationSASLFinal", handler: () => void): void };
      saslSession?: { mechanism: string };
    };
    protocol.connection.once("authenticationSASLFinal", () => {
      if (protocol.saslSession?.mechanism === "SCRAM-SHA-256-PLUS") channelBound.add(this);
    });
  }
}

export const requireScramBinding: PoolConfig = {
  Client: BoundClient,
  enableChannelBinding: true,
  verify: (client, done) => done(channelBound.has(client) ? undefined : new Error("Neon não negociou SCRAM-SHA-256-PLUS.")),
};

export function neonPool(connectionString: string, options: PoolConfig = {}, hyperdrive = false) {
  const neon = !hyperdrive && parseDatabaseUrl(connectionString).hostname.endsWith(".neon.tech");
  return new Pool({ ...options, connectionString, ...(neon ? requireScramBinding : {}) });
}
