import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as p from '../../src/services/linkly/protocol';
import { displayMessage, FAKE_CARD, FAKE_TRACK2, getLastResponse, Recorded, transactionResponse } from './simulator';

const purchase: p.TransactionRequest = {
  txnType: 'P', amountCents: 1000, txnRef: 'ABC123', receiptMode: '0', currencyCode: 'AUD',
  pad: { OPR: '7|test', AMT: '1000', PCM: '0000' },
};
const paid: Recorded = {
  success: true, code: '00', text: 'APPROVED', txnType: 'P', amount: 1000, tip: 100, txnRef: 'ABC123',
  pad: { RFN: 'klujhadsc9ph87asd', REF: '12345', HRC: 'ERR1', HRT: 'INVALID CARD', SUR: '15', AMT: '1115' },
};

test('purchase request puts every field at the published byte position', () => {
  const m = p.buildTransactionRequest(purchase);
  assert.equal(m.slice(0, 5), '#' + String(m.length).padStart(4, '0'));
  assert.equal(m.slice(5, 12), 'M000P00');
  assert.equal(m.slice(12, 21), '000000000');
  assert.equal(m.slice(21, 30), '000001000');
  assert.equal(m.slice(36, 52), 'ABC123          ');
  assert.equal(m.slice(52, 55), '01 ');
  assert.equal(m.slice(55, 119).trim(), '');
  assert.equal(m.slice(120, 122), '00');
  assert.equal(m.slice(134, 137), 'AUD');
  assert.equal(Number(m.slice(158, 161)), m.length - 161);
  // The first and last tags match the examples in the specification
  assert.equal(m.slice(161), 'OPR0067|testAMT0041000PCM0040000');
});

test('invalid amounts, references and tags are refused before sending', () => {
  for (const amountCents of [0, -5, 10.5, NaN, 1_000_000_000]) {
    assert.throws(() => p.buildTransactionRequest({ ...purchase, amountCents }));
  }
  assert.throws(() => p.buildTransactionRequest({ ...purchase, txnRef: 'X'.repeat(17) }));
  assert.throws(() => p.buildPad({ TOOLONG: 'x' }));
});

test('non-ASCII names keep the field lengths correct', () => {
  assert.deepEqual(p.parsePad(p.buildPad({ OPR: '1|محمد', AMT: '5' })), { OPR: '1|????', AMT: '5' });
});

test('PAD reading survives missing, unknown and damaged tags', () => {
  assert.deepEqual(p.parsePad('XXX001aYYY003ABCZZZ00245'), { XXX: 'a', YYY: 'ABC', ZZZ: '45' });
  assert.deepEqual(p.parsePad(''), {});
  assert.deepEqual(p.parsePad('REF00512345BAD999x'), { REF: '12345' });
});

test('transaction response is read, including RFN, REF, HRC, HRT, tip and surcharge', () => {
  const r = p.parseTransactionResponse(transactionResponse(paid));
  assert.equal(r.success, true);
  assert.equal(r.responseCode, '00');
  assert.equal(r.txnRef, 'ABC123');
  assert.equal(r.amountCents, 1000);
  assert.equal(r.tipCents, 100);
  assert.equal(r.surchargeCents, 15);
  assert.equal(r.finalTotalCents, 1115);
  assert.equal(r.pad.RFN, 'klujhadsc9ph87asd');
  assert.equal(r.pad.HRT, 'INVALID CARD');
  assert.ok(!JSON.stringify(r).includes(FAKE_CARD));
});

test('Get Last Transaction keeps the lookup result and the payment result apart', () => {
  const failed = p.parseGetLastResponse(getLastResponse({ ...paid, success: false }));
  assert.equal(failed.callSucceeded, true);
  assert.equal(failed.success, false);
  assert.equal(failed.txnRef, 'ABC123');
  assert.equal(failed.amountCents, 1000);
  assert.equal(p.parseGetLastResponse(getLastResponse(null)).callSucceeded, false);
});

test('a damaged response is an error, never an approval', () => {
  assert.throws(() => p.parseTransactionResponse(p.frame('M01')));
  const bad = transactionResponse(paid);
  assert.throws(() => p.parseTransactionResponse(bad.slice(0, 7) + 'X' + bad.slice(8)));
});

test('messages split or joined by the network are reassembled', () => {
  const a = p.frame('S0one');
  const b = p.frame('3Rtwo');
  const reader = new p.FrameReader();
  const out: string[] = [];
  for (const byte of Buffer.from(a + b, 'latin1')) out.push(...reader.push(Buffer.from([byte])));
  assert.deepEqual(out, [a, b]);
  assert.deepEqual(new p.FrameReader().push(Buffer.from(a + b, 'latin1')), [a, b]);
  assert.throws(() => new p.FrameReader().push(Buffer.from('HELLO')));
});

test('display text and allowed buttons', () => {
  const sig = p.parseDisplay(displayMessage('SIGNATURE OK?', 'CHECK CARD', { yes: true, no: true }));
  assert.deepEqual(sig.lines, ['SIGNATURE OK?', 'CHECK CARD']);
  assert.deepEqual(sig.keys, ['yes', 'no']);
  const ok = p.parseDisplay(displayMessage('DECLINED', '', { ok: true }));
  assert.deepEqual(ok.keys, ['cancel']);
  assert.equal(ok.cancelIsOk, true);
});

test('stored logs contain no card data or typed input', () => {
  for (const m of [transactionResponse(paid), getLastResponse(paid)]) {
    const masked = p.maskForLog(m, 'received');
    assert.equal(masked.length, m.length);
    assert.ok(m.includes(FAKE_CARD) && m.includes(FAKE_TRACK2) && m.includes('1229'));
    assert.ok(!masked.includes(FAKE_CARD.slice(0, 8)) && !masked.includes('1229') && !masked.includes('2912'));
    assert.ok(masked.includes('ABC123') && masked.includes('RFN017klujhadsc9ph87asd'));
  }
  assert.ok(!p.maskForLog(p.buildSendKey('auth', 'secret'), 'sent').includes('secret'));
  assert.equal(p.maskForLog(p.buildTransactionRequest(purchase), 'sent'), p.buildTransactionRequest(purchase));
});
