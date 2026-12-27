import * as net from 'net';
import { logger } from '../../utils/logger';
import {
  buildReceiptAck,
  buildSendKey,
  FrameReader,
  parseDisplay,
  parseReceipt,
  PosKey,
  TerminalDisplay,
} from './protocol';

/** Nothing reached Linkly, so no card can have been charged. */
export class LinklyNotSentError extends Error {}

/** The request may have reached Linkly. The result has to be looked up. */
export class LinklyOutcomeUnknownError extends Error {}

export interface LinklyClientOptions {
  host: string;
  port: number;
  connectTimeoutMs?: number;
  /** Linkly asks for 180 seconds, counted from its last message */
  idleTimeoutMs?: number;
}

export interface LinklyHandlers {
  /** Runs once connected and before the request is written. Throwing stops the send. */
  beforeSend?: () => Promise<void>;
  onDisplay?: (display: TerminalDisplay) => void;
  onReceipt?: (subCode: string, text: string) => Promise<void>;
  onMessage?: (direction: 'sent' | 'received', message: string) => void;
}

/** One request to the EFT-Client: connect, send, handle events, return the reply. */
export class LinklyExchange {
  private socket: net.Socket | null = null;
  private started = false;

  constructor(
    private readonly options: LinklyClientOptions,
    private readonly handlers: LinklyHandlers = {}
  ) {}

  async run(request: string): Promise<string> {
    if (this.started) throw new Error('A LinklyExchange can only be used once');
    this.started = true;
    const socket = await this.connect();
    this.socket = socket;
    // Attached now so an error while beforeSend runs can't crash the process
    let earlyFailure = false;
    const onEarlyFailure = () => { earlyFailure = true; };
    socket.on('error', onEarlyFailure);
    socket.on('close', onEarlyFailure);
    try {
      try {
        await this.handlers.beforeSend?.();
      } catch (error) {
        throw new LinklyNotSentError(`Payment was not sent: ${(error as Error).message}`);
      }
      if (earlyFailure) throw new LinklyNotSentError('The EFT-Client closed the link before the request was sent');
      return await this.exchange(socket, request);
    } finally {
      this.socket = null;
      socket.destroy();
    }
  }

  sendKey(key: PosKey, data?: string): boolean {
    if (!this.socket || this.socket.destroyed) return false;
    this.write(this.socket, buildSendKey(key, data));
    return true;
  }

  private write(socket: net.Socket, message: string): void {
    this.report('sent', message);
    socket.write(message, 'latin1');
  }

  /** Logging must never interfere with a payment. */
  private report(direction: 'sent' | 'received', message: string): void {
    try {
      this.handlers.onMessage?.(direction, message);
    } catch (error) {
      logger.error('Linkly message log failed', { error: (error as Error).message });
    }
  }

  private connect(): Promise<net.Socket> {
    return new Promise((resolve, reject) => {
      const { host, port, connectTimeoutMs = 5000 } = this.options;
      const socket = net.createConnection({ host, port });
      const fail = (reason: string) => {
        clearTimeout(timer);
        socket.destroy();
        reject(new LinklyNotSentError(`Cannot reach the Linkly EFT-Client at ${host}:${port} (${reason})`));
      };
      const onError = (error: NodeJS.ErrnoException) =>
        fail(error.code === 'ECONNREFUSED' ? 'nothing is listening there' : error.code || error.message);
      const timer = setTimeout(() => fail('no answer'), connectTimeoutMs);
      socket.once('error', onError);
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.off('error', onError);
        resolve(socket);
      });
    });
  }

  private exchange(socket: net.Socket, request: string): Promise<string> {
    const command = request[5];
    const { idleTimeoutMs = 180_000 } = this.options;

    return new Promise((resolve, reject) => {
      const reader = new FrameReader();
      let queue: Promise<void> = Promise.resolve();
      let finished = false;
      let timer: NodeJS.Timeout;

      const finish = (action: () => void) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        action();
      };
      const lost = (reason: string) => finish(() => reject(new LinklyOutcomeUnknownError(reason)));
      const restartTimer = () => {
        clearTimeout(timer);
        if (!finished) timer = setTimeout(() => lost('No reply from Linkly in time'), idleTimeoutMs);
      };

      const handle = async (message: string) => {
        if (finished) return;
        const received = message[5];
        if (received === command) {
          finish(() => resolve(message));
        } else if (received === 'S') {
          this.handlers.onDisplay?.(parseDisplay(message));
        } else if (received === '3') {
          const { subCode, text } = parseReceipt(message);
          try {
            await this.handlers.onReceipt?.(subCode, text);
          } catch (error) {
            logger.error('Could not store a Linkly receipt', { error: (error as Error).message });
          }
          // Linkly waits for this before it continues, so it is always sent
          if (!socket.destroyed) this.write(socket, buildReceiptAck());
        } else {
          logger.warn(`Ignoring Linkly message type "${received}"`);
        }
      };

      socket.on('data', (chunk) => {
        restartTimer();
        let messages: string[];
        try {
          messages = reader.push(chunk);
        } catch (error) {
          lost((error as Error).message);
          return;
        }
        for (const message of messages) {
          this.report('received', message);
          // In order: a receipt is stored before the final result is handled
          queue = queue.then(() => handle(message)).catch((error) => {
            lost(`Could not process a Linkly message: ${(error as Error).message}`);
          });
        }
      });
      socket.on('error', (error) => { queue = queue.then(() => lost(error.message)); });
      socket.on('close', () => { queue = queue.then(() => lost('The link to Linkly closed before the result arrived')); });

      restartTimer();
      this.write(socket, request);
    });
  }
}
