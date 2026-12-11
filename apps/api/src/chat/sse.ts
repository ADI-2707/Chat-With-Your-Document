import type { Response } from 'express';

export interface SseWriter {
  send: (event: string, data: unknown) => void;
  close: () => void;
}

export function initSse(res: Response): SseWriter {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let closed = false;
  const heartbeat = setInterval(() => {
    if (!closed && !res.writableEnded) {
      res.write(':\n\n');
    }
  }, 15_000);

  return {
    send(event: string, data: unknown) {
      if (closed || res.writableEnded) {
        return;
      }
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    },
    close() {
      if (closed) {
        return;
      }
      closed = true;
      clearInterval(heartbeat);
      if (!res.writableEnded) {
        res.end();
      }
    },
  };
}
