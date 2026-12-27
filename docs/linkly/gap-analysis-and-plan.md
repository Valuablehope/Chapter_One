# Linkly On-Prem accreditation: gap analysis and plan

Status: **this describes the POS before any Linkly work, on 26 December 2026. "Today" below means that date.
Most of these gaps are now closed: see "Where we stand" in [build-plan.md](build-plan.md). No accreditation test has been run.**

Sources:
- `Linkly-OnPrem-Accreditation.xlsx` (the client's checklist)
- [Linkly TCP/IP specification](https://linkly.com.au/apidoc/TCPIP/), document version 1.0.3
- The main app's code (`backend`, `frontend`, `electron`). The `pwa` copy is out of scope.

## 1. Result

**The POS is not compliant today.** It has no Linkly or EFTPOS integration. Choosing "Card" only records that a card was used; nothing is sent to a terminal.

| Group | Rows | Position today |
|---|---|---|
| Marked MANDATORY | 13 | None can pass |
| Not marked mandatory, on-prem | 8 | None supported; ask Linkly which are needed |
| Cloud / REST only | 8 | Appear not applicable to an "OnPrem TCPIP" integration; Linkly to confirm |
| **Total** | **29** | |

## 2. Gaps in the current POS

| # | What the code does now | Why it matters |
|---|---|---|
| G1 | No connection to the Linkly EFT-Client | Nothing can be tested |
| G2 | Checkout saves the sale as `paid` immediately (`Sales.tsx`, `RestaurantPOS.tsx`, `SaleModel.create`) | A declined or interrupted card payment would look paid |
| G3 | `sale_payments` stores only method and amount | Nowhere to keep TxnRef, RFN, REF, response codes or receipts |
| G4 | If the backend can't be reached, a sale of any payment type is queued as an offline sale | A card sale could be recorded with no card payment |
| G5 | Refunds use the method `other` with a negative amount; negative card payments are rejected | Card refunds can't be made or linked to the original through RFN |
| G6 | Cancelling a sale reverses stock but not the payment | A card customer would not get their money back |
| G7 | Payments on an existing sale can be edited by hand | An approved card payment could be altered |
| G8 | No record is made before payment starts, and there is no recovery at startup | Power-fail tests can't pass |
| G9 | "Cancel" during checkout only stops the screen; it doesn't stop the request | With EFTPOS, the screen and terminal could disagree |
| G10 | Receipts have no EFTPOS text, signature or card reference section | Receipt and signature tests can't pass |
| G11 | The checkout screens send one payment per sale | Linkly's Core minimum requirements include partial/split payments |
| G12 | No surcharge or tip on a sale | The recorded total would differ from the amount charged |
| G13 | Version numbers differ: 4.1.0 (root package), 4.0.8 (other packages), 4.0.0 (API response) | POS name and version must match those given for accreditation |
| G14 | I found no automated tests in the main app | Payment changes need repeatable tests |

## 3. Row-by-row analysis

**M** = marked mandatory. **O** = on-prem, not marked mandatory. **C** = cloud row.
"Work" refers to the packages in section 4.

| Row | Test | Type | Today | Work | Evidence to capture |
|---|---|---|---|---|---|
| 1.0.1 | Send OPR, AMT, PCM | M | Missing | W2 | Request log showing all three tags |
| 1.0.2 | Accept RFN, REF, HRC, HRT | M | Missing | W1, W2 | Response log and stored payment record |
| 1.1.0 | Cloud pairing | C | Not applicable | - | Linkly's confirmation |
| 1.1.1 | Cloud integration type | C | Not applicable | - | Linkly's confirmation |
| 1.1.2 | Synchronous limitations | C | Not applicable | - | Linkly's confirmation |
| 1.2.1 | Exponential back-off | C | Not applicable | - | Linkly's confirmation |
| 1.2.2 | HTTP 408 / 5xx handling | C | Not applicable | - | Linkly's confirmation |
| 1.3.1 | Token management | C | Not applicable | - | Linkly's confirmation |
| 1.4 | Hosted cloud pairing guide | C | Not applicable | - | Linkly's confirmation |
| 2.1.1 | Purchase 10.00, approved (00) | M | Missing | W2, W3 | Log, paid sale, receipt |
| 2.1.2 | Purchase 10.08, signature (08) | M | Missing | W3, W5 | Log, signature prompt, signed receipt |
| 2.1.3 | Purchase 10.00, timeout (TO) | M | Missing | W3 | Log with times, unpaid sale |
| 2.1.4 | Purchase 10.50, declined | M | Missing | W3 | Log, declined message, unpaid sale |
| 2.2.1 | Refund 10.00 with RFN | M | Missing | W4 | Log showing the original RFN, refund record |
| 2.3.1 | Cash out 10.00 | O | Missing | W7 | Log, receipt, drawer record |
| 2.3.2 | Purchase 20.00 + cash out 10.00 | O | Missing | W7 | Log, receipt, drawer record |
| 3.1.1 | Recover last transaction | M | Missing | W6 | Log and result on screen |
| 3.1.2 | Recover a failed transaction | M | Missing | W6 | Log and failed status in POS |
| 3.3.1 | Transaction status (cloud) | C | Not applicable | - | Linkly's confirmation |
| 4.1.1 | Power off during a sale | M | Missing | W1, W6 | Video, incomplete payment after restart |
| 4.1.2 | Recover on startup | M | Missing | W6 | Startup log and failed status |
| 4.1.3 | Print the recovered result | M | Missing | W5, W6 | Receipt with the 4.1.1 TxnRef |
| 5.1.1 | Tip 1.00 | O | Missing | W7 | Log, sale total, receipt |
| 5.1.3 | Tip 0.00 | O | Missing | W7 | Log, sale total, receipt |
| 6.1.1 | Receipt sent to POS (`0`) | M | Missing | W5 | Receipt event log, printed receipt |
| 6.1.2 | Windows printer receipt (`2`) | O | Missing | W5 | Printed receipt |
| 6.1.3 | PIN pad receipt (`9`) | O | Missing | W5 | Photo of terminal receipt |
| 7.1.1 | Surcharge applied | O | Missing | W7 | Log with AMT and SUR, sale total |
| 7.1.2 | Surcharge not applied | O | Missing | W7 | Log, unchanged sale total |

## 4. Proposed changes

### Design

```
Checkout screen -> local backend (this till) -> Linkly EFT-Client, TCP port 2011 -> PIN pad
```

- Each till's backend talks to the EFT-Client on that till, so the connection survives a screen refresh.
- A payment attempt is saved **before** anything is sent to the terminal.
- The sale becomes paid only after an approved result.
- An unclear result is never treated as approved or declined, and is never retried automatically. The POS asks Linkly for the last transaction first.
- Full card numbers and track data are never stored; logs are masked.

### Work packages

**W1. Payment records** (new migration)
- Add an `eftpos_transactions` table: unique TxnRef (16 characters maximum), till, cashier, type, amounts, status, response code and text, RFN, REF, HRC, HRT, surcharge, tip, receipt text, cart snapshot and timestamps.
- Statuses: `created`, `sent`, `approved`, `declined`, `cancelled`, `timed_out`, `unknown`.
- Link approved records to `sale_payments` and the sale.

**W2. Linkly connection** (new `backend/src/services/linkly/`)
- TCP client, message building and parsing, and PAD tags.
- One transaction at a time per till, with a 180-second timeout since the last Linkly message, as the specification advises.
- Settings per till: enabled, host, port, receipt mode. Off by default.
- "Test connection" button and masked logs in Admin.

**W3. Checkout** (`Sales.tsx`, `RestaurantPOS.tsx`)
- Check stock and prices first, then start the card payment.
- Show terminal messages and allowed buttons: Cancel, Yes, No, Authorise.
- Handle approved, declined, signature, cancelled and timeout results.
- Finish an approved sale once only. If saving fails after approval, keep it in a visible "needs attention" list.
- Never put integrated card payments in the offline queue.
- Support split payments (G11).

**W4. Refunds and cancellations**
- Refund from the original sale, sending its RFN unchanged, with manager approval.
- Cap refunds at the amount still refundable.
- Require a card refund before cancelling a card-paid sale.
- Block manual edits to integrated card payments.

**W5. Receipts**
- Acknowledge Linkly receipt events, store the text and print it on the existing receipt printer.
- Signature copy with accept/decline, and reprint from sale history.
- Generate a POS receipt when the terminal didn't produce one (needed for 4.1.3).

**W6. Recovery**
- At startup, and after losing the connection, find unfinished attempts, call Get Last Transaction and compare TxnRef.
- Approved: finish the sale. Failed: mark it failed. No match: keep it `unknown` for a manager.
- Print the recovered result, and block new card payments on that till until it's resolved.

**W7. Cash out, tipping and surcharging** (if Linkly or the client needs them)
- Record surcharge and tip separately and use the final AMT returned by Linkly.
- Include cash out in drawer and day-closure totals.
- Check current Australian surcharging rules before enabling surcharges.

**W8. Release readiness**
- Use one POS name and version everywhere.
- Check AUD currency, GST and receipt wording for the client, with LBP hidden.
- Update reports and day closure for the new payment data.

### Order

1. Get answers to section 6 and access to Linkly's test software.
2. W1 and W2, tested against a simulated EFT-Client.
3. W3, W5 and W6 together, since they decide whether money and sales agree.
4. W4, then W7 if needed, then W8.
5. Full test run on Linkly's Virtual PIN pad, then on a real terminal if required.
6. Complete the workbook and evidence pack, then submit.

## 5. Evidence and workbook

"Actual Result" must describe tests that really ran, so **the workbook has not been filled in**. A simulator we write ourselves is useful for development but isn't accreditation evidence.

For each test, keep a folder named by row (for example `2.1.1-purchase-approved`) with:
- Date, tester, POS version and EFT-Client version
- TxnRef and masked request/response log
- Screenshot of the POS result
- Receipt scan or PDF
- Database status of the sale and payment
- Video for the power-fail tests

Suggested header values, for you to confirm:

| Field | Value |
|---|---|
| POS Software Name | Chapter One POS |
| Integration type | OnPrem TCPIP |
| POS Company Name, Contact Name, Contact Email | To be provided by you |

### Ready to submit when
- [ ] Every mandatory row passes on Linkly's test software
- [ ] Linkly has confirmed which other rows apply
- [ ] Every passed row has its evidence folder
- [ ] No test left a sale and its card payment in disagreement
- [ ] POS name and version match in the app, logs and workbook

## 6. Questions for Linkly and the client

**Linkly**
1. Are rows 1.1.0-1.4 and 3.3.1 not applicable to On-Prem TCP/IP?
2. Which rows not marked mandatory must we pass?
3. Row 6.1.2 uses ReceiptAutoPrint `2` for Windows printing, but the public specification lists `1`. Which is correct?
4. Row 4.1.2 expects `Success = 0`. The specification has both `Success` and `LastTxnSuccess`. Which one is assessed?
5. Is split payment required? The specification lists it, but the workbook doesn't.
6. How do we get the development EFT-Client and Virtual PIN pad, and is a physical terminal needed?
7. What evidence format do you accept, and who runs the final test?

**Client**
1. Which bank and terminal model will be used, and how many tills?
2. Do they need cash out, tipping or surcharging?
3. Is this retail, restaurant or both?

## 7. Limits of this analysis

- The code was read, not run.
- The message layout has since been checked against the original specification. It also expects the PAD tags NME, VER, VND and UID, which the workbook doesn't mention.
