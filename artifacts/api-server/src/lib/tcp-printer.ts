import net from "net";

const CONNECT_TIMEOUT_MS = 5_000;
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1_500;

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function trySend(ip: string, port: number, data: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    let done = false;

    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      socket.destroy();
      if (err) reject(err);
      else resolve();
    };

    socket.setTimeout(CONNECT_TIMEOUT_MS);

    socket.on("connect", () => {
      socket.write(data, err => {
        if (err) { finish(err); return; }
        socket.end(() => finish());
      });
    });

    socket.on("timeout", () => finish(new Error(`Timeout connecting to ${ip}:${port}`)));
    socket.on("error", finish);

    socket.connect(port, ip);
  });
}

export async function sendToPrinter(
  ip: string,
  port: number,
  data: Buffer,
  label = "printer"
): Promise<void> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES + 1; attempt++) {
    try {
      await trySend(ip, port, data);
      console.log(`[tcp-printer] ✓ Sent to ${label} (${ip}:${port}) — attempt ${attempt}`);
      return;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.warn(`[tcp-printer] ✗ Attempt ${attempt} failed for ${label} (${ip}:${port}): ${lastError.message}`);
      if (attempt <= MAX_RETRIES) await sleep(RETRY_DELAY_MS);
    }
  }

  console.error(`[tcp-printer] ✗✗ All ${MAX_RETRIES + 1} attempts failed for ${label} (${ip}:${port})`);
  throw lastError!;
}

export async function sendToPrinterSilent(
  ip: string,
  port: number,
  data: Buffer,
  label = "printer"
): Promise<boolean> {
  try {
    await sendToPrinter(ip, port, data, label);
    return true;
  } catch {
    return false;
  }
}
