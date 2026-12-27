/**
 * Linkly EFT-Client TCP/IP messages.
 *
 * Byte positions come from https://linkly.com.au/apidoc/TCPIP/ (v1.0.3) and
 * are counted from the '#' start flag, exactly as the specification does.
 */

export type TxnType = 'P' | 'R';
export type ReceiptMode = '0' | '1' | '7' | '9';
export type PosKey = 'cancel' | 'yes' | 'no' | 'auth';

export const MAX_TXN_REF_LENGTH = 16;
export const MAX_AMOUNT_CENTS = 999_999_999;
const MAX_PAD_LENGTH = 999;
const HEADER_LENGTH = 5;

export class LinklyProtocolError extends Error {}

/** Fields are fixed width, so anything outside printable ASCII is replaced. */
export function toAscii(value: string): string {
  return value.replace(/[^\x20-\x7e]/g, '?');
}

function fixed(value: string, length: number): string {
  const ascii = toAscii(value);
  if (ascii.length > length) {
    throw new LinklyProtocolError(`Value is longer than its ${length}-character field`);
  }
  return ascii.padEnd(length, ' ');
}

function cents(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > MAX_AMOUNT_CENTS) {
    throw new LinklyProtocolError(`Invalid amount in cents: ${value}`);
  }
  return String(value).padStart(9, '0');
}

export function frame(body: string): string {
  const length = body.length + HEADER_LENGTH;
  if (length > 9999) throw new LinklyProtocolError('Message is too long');
  return `#${String(length).padStart(4, '0')}${body}`;
}

/** Splits the TCP byte stream into whole messages. */
export class FrameReader {
  private buffer = '';

  push(chunk: Buffer): string[] {
    this.buffer += chunk.toString('latin1');
    const messages: string[] = [];
    while (this.buffer.length >= HEADER_LENGTH) {
      const header = this.buffer.slice(0, HEADER_LENGTH);
      if (!/^#\d{4}$/.test(header)) {
        throw new LinklyProtocolError('Unexpected data received from the EFT-Client');
      }
      const length = Number(header.slice(1));
      if (length <= HEADER_LENGTH) throw new LinklyProtocolError('Invalid message length');
      if (this.buffer.length < length) break;
      messages.push(this.buffer.slice(0, length));
      this.buffer = this.buffer.slice(length);
    }
    return messages;
  }
}

// --- PAD (Purchase Analysis Data): repeated [tag:3][length:3][data] ---------

export type PadTags = Record<string, string>;

export function buildPad(tags: PadTags): string {
  let out = '';
  for (const [tag, raw] of Object.entries(tags)) {
    if (!/^[A-Z0-9]{3}$/.test(tag)) throw new LinklyProtocolError(`Invalid PAD tag "${tag}"`);
    const value = toAscii(raw);
    if (value.length > 999) throw new LinklyProtocolError(`PAD tag ${tag} is too long`);
    out += `${tag}${String(value.length).padStart(3, '0')}${value}`;
  }
  if (out.length > MAX_PAD_LENGTH) throw new LinklyProtocolError('PAD data is too long');
  return out;
}

/**
 * Lenient on purpose: which tags come back depends on the bank and terminal,
 * and a damaged tag must not hide the approved/declined result.
 */
export function parsePad(pad: string): PadTags {
  const tags: PadTags = {};
  let i = 0;
  while (i + 6 <= pad.length) {
    const tag = pad.slice(i, i + 3);
    const lengthText = pad.slice(i + 3, i + 6);
    if (!/^\d{3}$/.test(lengthText)) break;
    const end = i + 6 + Number(lengthText);
    if (end > pad.length) break;
    tags[tag] = pad.slice(i + 6, end);
    i = end;
  }
  return tags;
}

function readPad(message: string, lengthAt: number): PadTags {
  const length = Number(message.slice(lengthAt, lengthAt + 3));
  if (!Number.isInteger(length) || length === 0) return {};
  return parsePad(message.slice(lengthAt + 3, lengthAt + 3 + length));
}

function padCents(value: string | undefined): number | null {
  return value !== undefined && /^\d{1,9}$/.test(value) ? Number(value) : null;
}

// --- Requests ---------------------------------------------------------------

export interface TransactionRequest {
  txnType: TxnType;
  amountCents: number;
  txnRef: string;
  receiptMode: ReceiptMode;
  enableTip?: boolean;
  currencyCode: string;
  pad: PadTags;
}

export function buildTransactionRequest(req: TransactionRequest): string {
  if (!/^[\x21-\x7e]{1,16}$/.test(req.txnRef)) throw new LinklyProtocolError('Invalid TxnRef');
  if (req.amountCents <= 0) throw new LinklyProtocolError('Amount must be more than zero');
  const pad = buildPad(req.pad);
  return frame(
    'M' + '0' + '00' +               //   5 command, sub code, merchant
    req.txnType +                    //   9
    '0' +                            //  10 training mode off
    (req.enableTip ? '1' : '0') +    //  11
    cents(0) +                       //  12 cash amount
    cents(req.amountCents) +         //  21 purchase or refund amount
    ' '.repeat(6) +                  //  30 auth code
    fixed(req.txnRef, 16) +          //  36
    req.receiptMode +                //  52
    '1' +                            //  53 cut receipt
    ' ' +                            //  54 card is read by the PIN pad
    ' '.repeat(20 + 4 + 40) +        //  55 card number, expiry, track 2: never sent
    ' ' +                            // 119 account type
    '00' +                           // 120 application
    ' '.repeat(12) +                 // 122 RRN
    fixed(req.currencyCode, 3) +     // 134
    ' '.repeat(1 + 6 + 6 + 8) +      // 137 original type, date, time, reserved
    String(pad.length).padStart(3, '0') + // 158
    pad                              // 161
  );
}

export function buildGetLastRequest(originalTxnRef?: string): string {
  return frame('N0' + '00' + '00' + (originalTxnRef ? fixed(originalTxnRef, 16) : ''));
}

export function buildStatusRequest(): string {
  return frame('K0' + '00' + '00');
}

export function buildReceiptAck(): string {
  return frame('3 ');
}

export function buildSendKey(key: PosKey, data = ''): string {
  const code = { cancel: '0', yes: '1', no: '2', auth: '3' }[key];
  return frame('Y0' + code + fixed(data, 60));
}

// --- Responses --------------------------------------------------------------

export interface TransactionResult {
  success: boolean;
  responseCode: string;
  responseText: string;
  txnType: string;
  amountCents: number;
  tipCents: number;
  txnRef: string;
  authCode: string;
  stan: string;
  cardType: string;
  /** SUR and AMT tags, when the terminal adds a surcharge or tip */
  surchargeCents: number | null;
  finalTotalCents: number | null;
  pad: PadTags;
}

export interface LastTransactionResult extends TransactionResult {
  /** Whether Linkly could look the transaction up. Not the payment result. */
  callSucceeded: boolean;
}

function readFlag(message: string, at: number): boolean {
  const flag = message[at];
  if (flag !== '0' && flag !== '1') throw new LinklyProtocolError('Unreadable success flag');
  return flag === '1';
}

function readCents(message: string, at: number): number {
  const text = message.slice(at, at + 9);
  if (!/^[ \d]{9}$/.test(text)) throw new LinklyProtocolError('Unreadable amount');
  return Number(text.trim() || '0');
}

/** `shift` is 1 for Get Last Transaction, which has one extra flag byte. */
function readTransactionFields(message: string, shift: 0 | 1): Omit<TransactionResult, 'success'> {
  const at = (start: number, length: number) =>
    message.slice(start + shift, start + shift + length).trim();
  // The PAD length can be absent on Get Last Transaction, but not what precedes it.
  if (message.length < 259 + shift) throw new LinklyProtocolError('Transaction response is too short');
  const pad = readPad(message, 259 + shift);
  return {
    responseCode: at(8, 2),
    responseText: at(10, 20),
    txnType: at(32, 1),
    amountCents: readCents(message, 49 + shift),
    tipCents: readCents(message, 58 + shift),
    authCode: at(67, 6),
    txnRef: at(73, 16),
    stan: at(89, 6),
    cardType: at(138, 20),
    // Card number (158), expiry (118) and track 2 (178) are deliberately not read.
    surchargeCents: padCents(pad.SUR),
    finalTotalCents: padCents(pad.AMT),
    pad,
  };
}

export function parseTransactionResponse(message: string): TransactionResult {
  return { success: readFlag(message, 7), ...readTransactionFields(message, 0) };
}

export function parseGetLastResponse(message: string): LastTransactionResult {
  const callSucceeded = readFlag(message, 7);
  return { callSucceeded, success: readFlag(message, 8), ...readTransactionFields(message, 1) };
}

export interface StatusResult {
  success: boolean;
  responseCode: string;
  responseText: string;
  loggedOn: boolean;
}

export function parseStatusResponse(message: string): StatusResult {
  return {
    success: readFlag(message, 7),
    responseCode: message.slice(8, 10).trim(),
    responseText: message.slice(10, 30).trim(),
    loggedOn: message[72] === '1',
  };
}

export interface TerminalDisplay {
  lines: string[];
  keys: PosKey[];
  /** The Cancel button should read "OK" (they are the same key) */
  cancelIsOk: boolean;
  inputType: string;
}

export function parseDisplay(message: string): TerminalDisplay {
  const lineCount = Number(message.slice(7, 9)) || 2;
  const lineLength = Number(message.slice(9, 11)) || 20;
  const lines: string[] = [];
  for (let i = 0; i < lineCount; i++) {
    lines.push(message.slice(11 + i * lineLength, 11 + (i + 1) * lineLength).trim());
  }
  const flags = 11 + lineCount * lineLength; // 51 for the normal 2 x 20 display
  const on = (offset: number) => message[flags + offset] === '1';
  const keys: PosKey[] = [];
  if (on(0) || on(5)) keys.push('cancel');
  if (on(1)) keys.push('yes');
  if (on(2)) keys.push('no');
  if (on(3)) keys.push('auth');
  return { lines, keys, cancelIsOk: on(5) && !on(0), inputType: message[flags + 4] ?? '0' };
}

export function parseReceipt(message: string): { subCode: string; text: string } {
  return { subCode: message[6], text: message.slice(7) };
}

// --- Logging ----------------------------------------------------------------

function blank(message: string, start: number, length: number): string {
  const end = Math.min(start + length, message.length);
  if (end <= start) return message;
  return message.slice(0, start) + message.slice(start, end).replace(/[^ ]/g, '*') + message.slice(end);
}

/** Makes a message safe to store: no card number, expiry, track or typed input. */
export function maskForLog(message: string, direction: 'sent' | 'received'): string {
  const command = message[5];
  if (command === '3' && message.length > 7) {
    return `${message.slice(0, 7)}[receipt, ${message.length - 7} characters]`;
  }
  if (command === 'Y') return blank(message, 8, 60);
  if (command === 'M' || command === 'N') {
    // The two directions lay the card fields out differently.
    if (direction === 'sent') return command === 'M' ? blank(message, 55, 64) : message;
    const shift = command === 'N' ? 1 : 0;
    let masked = blank(message, 118 + shift, 4);
    masked = blank(masked, 158 + shift, 20);
    return blank(masked, 178 + shift, 40);
  }
  return message;
}
