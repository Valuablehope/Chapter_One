# Linkly On-Prem: build plan and checklist

This is the working checklist. Background is in [gap-analysis-and-plan.md](gap-analysis-and-plan.md).

## Where we stand (27 December 2026): start here

**Card payments are built and work with our own simulated terminal. Nothing has been tested with Linkly's software,
so no requirement is officially passed yet.**

| Mandatory requirements (13) | Done |
|---|---|
| Backend built | 13 |
| Works from the till screen | 12 (4.1.1 still needs a real power cut) |
| Passed on Linkly's test software | 0 |

**The code is on the local branch `linkly-card-payments`.** It isn't pushed or merged into `main`.

### What's left, in order

Everything we could do without Linkly is done (items 1 to 7: branch, app version, receipt, reports, GST, Arabic, restaurant refund).

**Needs Linkly's software or real equipment**

8. Connect to Linkly's test software and run every mandatory row, saving evidence for each.
9. Cut the power during a payment (4.1.1), print on a real printer, and test the installed desktop app.
10. Fill in the workbook from those real results, and submit it.

**Only if the client wants it**

11. Cash out, tips and surcharges (see the decisions below).

### Decisions so far

- **On-prem TCP/IP**, not cloud. Each till's own backend talks to the Linkly software on that till.
- **Split and partial payments are built**, because Linkly's specification asks for them even though the workbook doesn't.
- **Tips, surcharges and cash out aren't needed for the core accreditation, as far as we can tell.** The workbook
  doesn't mark them mandatory, and Linkly says an accredited POS can add them later with another test script
  ([Linkly](https://linkly.zendesk.com/hc/en-au/articles/45825813546265-Linkly-POS-Accreditation)). Linkly still has to confirm this for us.
- **Don't build surcharges for now.** eftpos, Mastercard and Visa stopped allowing them in Australia on 1 October 2026
  ([RBA](https://www.rba.gov.au/payments-and-infrastructure/review-of-retail-payments-regulation/2026-03/conclusions-paper/faqs/index.html)).
- **Leave "Ask for a tip on the terminal" off.** A tip is saved with the card payment, but it isn't added to the sale,
  the receipt or the drawer totals yet. The same is true of a surcharge added by the terminal.

### Setting up an Australian shop

In Admin > Stores, set all of these:

- Currency `AUD`, and the right timezone, for example `Australia/Sydney`. A shop set up with version 4.1.0 or older may still have Beirut saved: check it.
- Tax on (prices include tax), rate 10. Give GST-free products a tax rate of 0.
- The shop's name, address and ABN in the receipt header. A header replaces the default name and address.
- LBP prices off.

The receipt then shows "Total includes GST", marks the items with GST when only some have it, and is titled **Tax invoice**.
Without the letters "ABN" and a number after them, the title is left out, because an Australian tax invoice must show the ABN
([ATO](https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/tax-invoices)).

**For the client's accountant to check:**

- The POS doesn't work out GST on a service fee or a delivery fee. Those receipts say "GST included in item prices" and aren't titled Tax invoice.
- The restaurant screen uses the shop's tax rate for every item. It ignores a product's own rate.

### Where the code is

| Part | Place |
|---|---|
| Linkly messages and connection | `backend/src/services/linkly/protocol.ts`, `client.ts` |
| Payment, split, refund and recovery rules | `backend/src/services/linkly/eftposService.ts` |
| Database access | `backend/src/models/EftposModel.ts`, migrations `063` and `064` |
| API (`/api/eftpos`) | `backend/src/routes/eftpos.ts`, `backend/src/controllers/eftposController.ts` |
| Till screens and admin switch | `frontend/src/components/eftpos/` |
| Checkouts that use them | `frontend/src/pages/Sales.tsx`, `RestaurantPOS.tsx`, `SalesManagement.tsx` |
| Tests and simulated terminal | `backend/test/linkly/` |

## How boxes are ticked

Each requirement has three separate boxes:

- **Backend**: the backend part is built and passes automated tests against our own simulated terminal.
- **Till**: it works from the cashier's screen, including printing where needed.
  Printing was checked by capturing what is sent to the printer, not on paper yet.
- **Linkly**: it passed on Linkly's test software, with evidence saved. **Only this one counts for accreditation.**

## Requirement checklist

### Mandatory

| Row | Requirement | Stage | Backend | Till | Linkly |
|---|---|---|---|---|---|
| 1.0.1 | Send OPR, AMT, PCM | 2 | [x] | [x] | [ ] |
| 1.0.2 | Accept RFN, REF, HRC, HRT | 2 | [x] | [x] | [ ] |
| 2.1.1 | Purchase approved | 3 | [x] | [x] | [ ] |
| 2.1.2 | Purchase with signature | 4 | [x] | [x] | [ ] |
| 2.1.3 | Purchase timeout | 3 | [x] | [x] | [ ] |
| 2.1.4 | Purchase declined | 3 | [x] | [x] | [ ] |
| 2.2.1 | Refund with RFN | 6 | [x] | [x] | [ ] |
| 3.1.1 | Recover last transaction | 5 | [x] | [x] | [ ] |
| 3.1.2 | Recover failed transaction | 5 | [x] | [x] | [ ] |
| 4.1.1 | Power fail during a sale | 5 | [x] | [ ] | [ ] |
| 4.1.2 | Recover on startup | 5 | [x] | [x] | [ ] |
| 4.1.3 | Print the recovered result | 5 | [x] | [x] | [ ] |
| 6.1.1 | Receipt printed by POS (`0`) | 4 | [x] | [x] | [ ] |

### On-prem, not marked mandatory

| Row | Requirement | Stage | Backend | Till | Linkly |
|---|---|---|---|---|---|
| 2.3.1 | Cash out | 7 | [ ] | [ ] | [ ] |
| 2.3.2 | Purchase with cash out | 7 | [ ] | [ ] | [ ] |
| 5.1.1 | Tip 1.00 | 7 | [x] | [ ] | [ ] |
| 5.1.3 | Tip 0.00 | 7 | [ ] | [ ] | [ ] |
| 6.1.2 | Windows printer receipt | 4 | [ ] | [ ] | [ ] |
| 6.1.3 | PIN pad receipt (`9`) | 4 | [ ] | [ ] | [ ] |
| 7.1.1 | Surcharge applied | 7 | [x] | [ ] | [ ] |
| 7.1.2 | Surcharge not applied | 7 | [ ] | [ ] | [ ] |

### Cloud rows (Linkly to confirm "not applicable")

- [ ] 1.1.0, 1.1.1, 1.1.2, 1.2.1, 1.2.2, 1.3.1, 1.4, 3.3.1

### In Linkly's specification but not in the workbook

- [x] Partial and split payments (stage 3): built and seen working with our simulator
- [x] Reprint receipt (stage 4)
- [x] PAD tags NME, VER, VND and UID (stage 2)

## Rules for every stage

1. Save the payment attempt before anything reaches the terminal.
2. Only an approved response makes a payment approved.
3. If a request was sent and the answer was lost, the result is **unknown**: never assumed, never charged again automatically.
4. One unfinished card payment per till, enforced by the database.
5. Never store or log card numbers, expiry dates or track data.
6. Off by default, so existing shops see no change until it's enabled on a till.
7. Money is handled in whole cents.

## Stages

### Stage 1: Payment records
- [x] Migration for payments, receipts and message log
- [x] Per-till settings: enabled, address, port, receipt mode, tipping
- [x] Database rule: one unfinished payment per till
- [x] Refund link to the original payment, capped at what's left to refund

Done when: migrations run on a clean database and the rules are tested.

### Stage 2: Linkly connection
- [x] Message building and parsing from the published byte layout
- [x] PAD tags, including unknown or missing tags
- [x] TCP client: display events, receipt acknowledgement, key presses, 180-second timeout
- [x] Clear split between "never sent" and "sent, answer lost"
- [x] Get Last Transaction and terminal status
- [x] Masked message log for evidence
- [x] Backend endpoints with role checks
- [x] Simulated terminal and automated tests
- [x] Admin screen for till settings and "Test connection"

Done when: all outcomes pass on the simulator.

### Stage 3: Card checkout
- [x] Validate stock and prices before charging
- [x] Payment window with terminal messages and allowed buttons (`Sales.tsx`)
- [x] Same for `RestaurantPOS.tsx`
- [x] Create the sale once from an approved payment, linked to it, with the amount checked by the backend
- [x] "Paid but not saved" list for staff
- [x] Integrated card payments never enter the offline queue
- [x] Split and partial payments

Done when: approved, declined and timed-out sales leave sale and payment in agreement.

### Stage 4: Receipts and signature
- [x] Print terminal receipts on the POS printer
- [x] Signature copy with Yes/No confirmation
- [x] Card section on the sales receipt, with REF
- [x] Reprint from sale history

### Stage 5: Recovery
- [x] Check unfinished payments at startup and after a lost connection
- [x] Finish approved sales; mark failed ones
- [x] Recovery notice and printed result, generated by the POS if there is no terminal receipt
- [x] Manager decision for payments Linkly can't match, with a note

### Stage 6: Refunds and cancellations
- [x] Refund from the original sale, with manager approval
- [x] Card-paid sales must be refunded before cancelling
- [x] No manual edits to integrated card payments

### Stage 7: Optional features (only if required)
- [ ] Cash out
- [ ] Tipping: the backend records a tip, but it isn't on the sale, receipt or drawer totals
- [ ] Surcharging: same as tipping. On hold since the 1 October 2026 rule change
- [x] Reports and day closure, with split payments and card refunds

### Stage 8: Accreditation
- [x] One POS version everywhere: the installed app's version (`backend/src/utils/appVersion.ts`)
- [x] AUD, GST and receipt wording (the client's accountant still has to agree)
- [ ] Full run on Linkly's test software, with evidence per row
- [ ] Workbook completed from real results and submitted

## Waiting on others

- [ ] Linkly: test software and Virtual PIN pad
- [ ] Linkly: which non-mandatory rows apply; cloud rows not applicable
- [ ] Linkly: ReceiptAutoPrint `2` (workbook) or `1` (specification)
- [ ] Linkly: whether 4.1.2 means `Success` or `LastTxnSuccess`
- [ ] Linkly: whether we choose the vendor ID (VND) or they issue it
- [ ] Linkly: CurrencyCode `AUD` or blank (the specification says both)
- [ ] Client: bank, terminal model, number of tills, tips/surcharge/cash out
- [ ] You: company name, contact name and email

## Running the tests

`npm test` runs the tests that need no database. The payment tests also need an **empty, throwaway** database with
all migrations applied, and its name must contain "test". They delete its data. Set its address in
`LINKLY_TEST_DATABASE_URL` first.

In Git Bash, from the `backend` folder:

```bash
B="/c/Program Files/PostgreSQL/18/bin"; D="$(cygpath -m "$(mktemp -d)")"
"$B/initdb" -D "$D/pg" -U tester -A trust -E UTF8 --locale=C
"$B/pg_ctl" -D "$D/pg" -o "-p 5499 -c listen_addresses=127.0.0.1" -l "$D/pg.log" -w start
"$B/createdb" -h 127.0.0.1 -p 5499 -U tester linkly_test
export DATABASE_URL=postgres://tester:x@127.0.0.1:5499/linkly_test
npm run migrate
LINKLY_TEST_DATABASE_URL=$DATABASE_URL npm test    # expect 50 passed, 0 skipped
"$B/pg_ctl" -D "$D/pg" -m fast stop; rm -rf "$D"; unset DATABASE_URL
```

## Trying it without a PIN pad

`npm run linkly:simulator -w backend` starts a simulated card terminal on port 2011. Turn Linkly on under
Admin > Tools Desk > Linkly Card Payments. Choose what the next payment does by opening
`http://127.0.0.1:2012/approve`, or `/partial` (the bank approves half), `/signature`, `/decline`, `/operator_timeout`, `/drop_after_approve`.

## How it works at the till

- Off by default. When it is off, the checkout is the same as before.
- The backend tests the whole sale before charging, and saves it itself once the card is approved.
- Split payment: choose Card, then **Split payment**. Take the card payments first; the last part can be cash
  (or a voucher in retail). The sale is saved once, when everything is paid.
- If the bank approves less than asked, the same window opens and asks for the rest.
- A part-paid sale survives a restart. The bar at the top shows it until someone finishes it.
  A manager or admin can give the card payments back instead.
- A return can go back to several cards, with the rest in cash.
- Refund: mark the items as returned, choose Card, and find the original receipt. Managers and admins only.
- Restaurant refund: **Refund** at the top of the tables screen, then the receipt number and the items. The service fee
  on those items goes back too. The delivery fee doesn't. Managers and admins only.
- A sale paid on the terminal can't be edited, cancelled or deleted. Refund it instead.

## Before release

- Real tests still needed: a printer, the installed desktop app, and cutting the power during a payment (4.1.1 so far only by stopping the backend).
- A restaurant order paid without the card terminal can't be refunded from the restaurant screen.
- The payment screens are in English and Arabic. Error messages from the backend, and the terminal's own messages and receipts, stay in English. An Arabic speaker should read the texts once.
- Shops with more than one till must pair each one (`TERMINAL_ID`); unpaired tills share one terminal record and its settings.
- The store currency must be AUD or NZD, or card payments are refused.
- The version sent to Linkly is the installed app's (4.1.0 today). Accreditation is for one version, so agree with Linkly what happens after an update.

## Build log

| Date | What was done | Checked by |
|---|---|---|
| 26 Dec 2026 | Stage 1, and stage 2 except its Admin screen. Backend parts of refunds and recovery. | 35 automated tests against our simulator and a temporary database. Not run in the app or with Linkly. |
| 26 Dec 2026 | Admin switch, card checkout for retail and restaurant, receipts, recovery notice, refunds. | 41 automated tests, and each result above tried in the browser with our simulator. Not run with Linkly, a real printer or the desktop app. |
| 27 Dec 2026 | Split and partial payments and refunds, for retail and restaurant. | 47 automated tests, and splits, a part approval, a lost answer, a reload halfway and a split return tried in the browser with our simulator. Not run with Linkly, a real printer or the desktop app. |
| 27 Dec 2026 | Documents only: added where we stand, decisions and test steps. | All 47 automated tests run again on a fresh temporary database. |
| 27 Dec 2026 | App version, card details and GST on receipts, day closure currency, Arabic, restaurant card refunds. | 50 automated tests. Tried in the browser with our simulator: a split sale, receipts, restaurant refunds (declined, part, rest, connection lost), day closure, the payment report and the Arabic screens. Not run with Linkly, a real printer or the desktop app. |
