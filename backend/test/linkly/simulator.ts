import * as net from 'net';
import { frame, FrameReader, buildPad, PadTags } from '../../src/services/linkly/protocol';

/**
 * A stand-in for the Linkly EFT-Client, for development only. It follows the
 * published message layout but is NOT Linkly's software: passing against it is
 * not accreditation evidence.
 */
export type Scenario =
  | 'approve' | 'partial' | 'signature' | 'decline' | 'operator_timeout'
  | 'silent'              // accepts the request and never answers
  | 'drop_after_approve'  // takes the money, then the link breaks
  | 'drop_after_decline'
  | 'drop_before_record'  // link breaks and the PIN pad never saw the payment
  | 'wrong_reference' | 'garbage';

const pad = (v: string, n: number) => v.slice(0, n).padEnd(n, ' ');
const cents = (n: number) => String(n).padStart(9, '0');

export interface Recorded {
  success: boolean; code: string; text: string; txnType: string; amount: number; tip: number; txnRef: string; pad: PadTags;
}

export const FAKE_CARD = '4111111111111111';
export const FAKE_TRACK2 = '4111111111111111=29121010000000000';

function resultBody(r: Recorded): string {
  const tags = buildPad(r.pad);
  return r.code + pad(r.text, 20) + '00' + r.txnType + pad('CREDIT', 7) + cents(0) + cents(r.amount) + cents(r.tip) +
    '123456' + pad(r.txnRef, 16) + '000042' + pad('MERCHANT', 15) + pad('TERM01', 8) + '1229' + '2612' + '261226' +
    '101500' + pad('VISA', 20) + pad(FAKE_CARD, 20) + pad(FAKE_TRACK2, 40) + pad('RRN', 12) + '04' +
    '00000000' + '0' + cents(0) + cents(0) + String(tags.length).padStart(3, '0') + tags;
}

export function transactionResponse(r: Recorded): string {
  return frame('M0' + (r.success ? '1' : '0') + resultBody(r));
}

export function getLastResponse(r: Recorded | null): string {
  if (!r) {
    return frame('N0' + '0' + '0' + resultBody({
      success: false, code: 'E2', text: 'NO PREVIOUS TXN', txnType: 'P', amount: 0, tip: 0, txnRef: '', pad: {},
    }));
  }
  return frame('N0' + '1' + (r.success ? '1' : '0') + resultBody(r));
}

export function displayMessage(line1: string, line2: string, flags: { cancel?: boolean; yes?: boolean; no?: boolean; auth?: boolean; ok?: boolean }): string {
  const f = (b?: boolean) => (b ? '1' : '0');
  return frame('S0' + '02' + '20' + pad(line1, 20) + pad(line2, 20) +
    f(flags.cancel) + f(flags.yes) + f(flags.no) + f(flags.auth) + '0' + f(flags.ok) + '00' + '0' + '000');
}

export class LinklySimulator {
  scenario: Scenario = 'approve';
  extraPad: PadTags = {};
  tip = 0;
  last: Recorded | null = null;
  byRef = new Map<string, Recorded>();
  requests: string[] = [];
  keys: string[] = [];
  port = 0;
  private server = net.createServer((socket) => this.serve(socket));
  private sockets = new Set<net.Socket>();

  async start(port = 0): Promise<number> {
    await new Promise<void>((resolve) => this.server.listen(port, '127.0.0.1', resolve));
    this.port = (this.server.address() as net.AddressInfo).port;
    return this.port;
  }

  async stop(): Promise<void> {
    this.sockets.forEach((s) => s.destroy());
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  get payments(): string[] {
    return this.requests.filter((r) => r[5] === 'M');
  }

  private serve(socket: net.Socket): void {
    this.sockets.add(socket);
    const reader = new FrameReader();
    let waiting: { command: string; resolve: (m: string) => void } | null = null;
    const next = (command: string) => new Promise<string>((resolve) => { waiting = { command, resolve }; });
    const send = (m: string) => socket.write(m, 'latin1');
    socket.on('error', () => undefined);
    socket.on('close', () => this.sockets.delete(socket));
    socket.on('data', (chunk) => {
      for (const message of reader.push(chunk)) {
        this.requests.push(message);
        const command = message[5];
        if (waiting?.command === command) {
          const { resolve } = waiting;
          waiting = null;
          resolve(message);
        } else if (command === 'M') {
          void this.pay(message, socket, send, next);
        } else if (command === 'N') {
          const ref = message.slice(11, 27).trim();
          send(getLastResponse(ref ? this.byRef.get(ref) ?? null : this.last));
        } else if (command === 'K') {
          send(frame('K ' + '1' + '00' + pad('READY', 20) + '00' + ' '.repeat(11 + 3 + 15 + 8) + '180' + '1' + ' '.repeat(64) + '000'));
        }
      }
    });
  }

  private async pay(request: string, socket: net.Socket, send: (m: string) => void, next: (c: string) => Promise<string>) {
    const scenario = this.scenario;
    const amount = Number(request.slice(21, 30));
    const base = { txnType: request[9], amount, tip: this.tip, txnRef: request.slice(36, 52).trim() };
    const approved: Recorded = {
      ...base, success: true, code: '00', text: 'APPROVED',
      pad: { RFN: 'RFN-' + base.txnRef, REF: '12345', HRC: '00', HRT: 'APPROVED', ...this.extraPad },
    };
    const declined: Recorded = { ...base, success: false, code: '05', text: 'DECLINED', pad: { HRC: 'ERR1', HRT: 'DECLINED' } };
    const record = (r: Recorded) => { this.last = r; this.byRef.set(r.txnRef, r); return r; };
    const receipt = async (type: string, text: string) => {
      send(frame('3' + type));
      await next('3');
      send(frame('3R' + text));
      await next('3');
    };

    send(displayMessage('PRESENT CARD', '', { cancel: true }));
    switch (scenario) {
      case 'silent': return;
      case 'garbage': socket.write('HELLO WORLD'); return;
      case 'drop_before_record': socket.destroy(); return;
      case 'drop_after_approve': record(approved); socket.destroy(); return;
      case 'drop_after_decline': record(declined); socket.destroy(); return;
      case 'wrong_reference': send(transactionResponse({ ...approved, txnRef: 'SOMEONEELSE' })); return;
      case 'decline':
        await receipt('C', 'DECLINED RECEIPT\r\n');
        send(transactionResponse(record(declined))); return;
      case 'operator_timeout':
        send(transactionResponse(record({ ...declined, code: 'TO', text: 'OPERATOR TIMEOUT' }))); return;
      case 'signature': {
        await receipt('M', 'SIGNATURE RECEIPT\r\n');
        send(displayMessage('SIGNATURE OK?', '', { yes: true, no: true }));
        // The till lost power before anyone accepted the signature
        const lost = () => record({ ...declined, code: 'Z5', text: 'POWER FAIL' });
        socket.once('close', lost);
        const key = (await next('Y'))[7];
        socket.off('close', lost);
        this.keys.push(key);
        send(transactionResponse(record(key === '1'
          ? { ...approved, code: '08', text: 'APPROVED WITH SIG' }
          : { ...declined, code: 'T0', text: 'SIGNATURE ERROR' })));
        return;
      }
      case 'partial': // the bank approves half
        send(transactionResponse(record({ ...approved, amount: Math.floor(amount / 2) }))); return;
      default:
        await receipt('C', 'CUSTOMER RECEIPT\r\nTOTAL ' + (amount / 100).toFixed(2) + '\r\n');
        send(transactionResponse(record(approved)));
    }
  }
}
