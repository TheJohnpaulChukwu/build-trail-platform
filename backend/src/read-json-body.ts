import type { IncomingMessage } from "node:http";

/** Bounds streamed bodies and slow uploads within the request's existing timeout budget. */
export function readJsonBody(
  request: IncomingMessage,
  signal: AbortSignal,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    const cleanup = () => {
      request.off("data", onData);
      request.off("end", onEnd);
      request.off("error", onError);
      request.off("aborted", onError);
      signal.removeEventListener("abort", onError);
    };
    const onError = () => {
      cleanup();
      reject(new Error("Invalid request body"));
    };
    const onData = (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > 4096) {
        onError();
        request.resume();
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => {
      cleanup();
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(
          Buffer.concat(chunks),
        );
        resolve(JSON.parse(text));
      } catch {
        reject(new Error("Invalid request body"));
      }
    };
    request.on("data", onData);
    request.once("end", onEnd);
    request.once("error", onError);
    request.once("aborted", onError);
    signal.addEventListener("abort", onError, { once: true });
    if (signal.aborted) onError();
  });
}
