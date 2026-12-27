import * as http from 'http';
import { LinklySimulator, Scenario } from './simulator';

/**
 * Runs the simulated card terminal by itself, to try the POS screens without
 * a PIN pad:  npm run linkly:simulator -w backend
 * Change what the next payment does at http://127.0.0.1:2012/<scenario>,
 * for example /approve, /signature, /decline or /drop_after_approve.
 */
const simulator = new LinklySimulator();
const SCENARIOS: Scenario[] = [
  'approve', 'partial', 'signature', 'decline', 'operator_timeout', 'silent', 'drop_after_approve',
  'drop_after_decline', 'drop_before_record', 'wrong_reference', 'garbage',
];

void simulator.start(2011).then((port) => {
  http.createServer((req, res) => {
    const name = (req.url || '').slice(1) as Scenario;
    if (SCENARIOS.includes(name)) simulator.scenario = name;
    res.end(JSON.stringify({ scenario: simulator.scenario, payments: simulator.payments.length }) + '\n');
  }).listen(2012, '127.0.0.1');
  console.log(`Simulated card terminal on 127.0.0.1:${port}, control on http://127.0.0.1:2012`);
});
