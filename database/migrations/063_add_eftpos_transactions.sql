-- Linkly (EFTPOS) integration: per-till settings, payment attempts, receipts
-- and a masked message log. See docs/linkly/build-plan.md.
--
-- A row is written to eftpos_transactions BEFORE anything is sent to the PIN
-- pad, so a crash or power cut can never leave a card payment with no trace.
-- Card numbers, expiry dates and track data are never stored.

-- 1. Per-till settings. Disabled by default: existing installs are unaffected.
ALTER TABLE terminals ADD COLUMN IF NOT EXISTS eftpos_enabled BOOLEAN DEFAULT false NOT NULL;
ALTER TABLE terminals ADD COLUMN IF NOT EXISTS eftpos_host TEXT DEFAULT '127.0.0.1' NOT NULL;
ALTER TABLE terminals ADD COLUMN IF NOT EXISTS eftpos_port INTEGER DEFAULT 2011 NOT NULL;
ALTER TABLE terminals ADD COLUMN IF NOT EXISTS eftpos_receipt_mode CHAR(1) DEFAULT '0' NOT NULL;
ALTER TABLE terminals ADD COLUMN IF NOT EXISTS eftpos_tipping BOOLEAN DEFAULT false NOT NULL;

-- 2. Payment attempts
CREATE TABLE IF NOT EXISTS eftpos_transactions (
    eftpos_txn_id        UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    -- Supplied by the screen, so a double click returns the same payment
    client_request_id    UUID NOT NULL UNIQUE,
    store_id             UUID NOT NULL REFERENCES stores(store_id),
    terminal_id          UUID NOT NULL REFERENCES terminals(terminal_id),
    cashier_id           UUID NOT NULL REFERENCES app_users(user_id),
    -- Linkly requires this to be unique for every call (16 characters max)
    txn_ref              VARCHAR(16) NOT NULL UNIQUE,
    txn_type             CHAR(1) NOT NULL CHECK (txn_type IN ('P', 'R')),
    status               TEXT NOT NULL DEFAULT 'created'
                         CHECK (status IN ('created', 'sent', 'approved', 'declined', 'timed_out', 'not_sent', 'unknown')),

    -- Money in whole cents
    amount_cents         INTEGER NOT NULL CHECK (amount_cents > 0),
    sale_total_cents     INTEGER NOT NULL CHECK (sale_total_cents > 0),
    currency_code        CHAR(3) NOT NULL DEFAULT 'AUD',
    approved_cents       INTEGER,
    tip_cents            INTEGER,
    surcharge_cents      INTEGER,
    final_total_cents    INTEGER,

    -- Same UUID for every payment of one sale (PAD tag UID)
    sale_uid             UUID NOT NULL,
    -- Filled in when the POS sale is saved. RESTRICT: a sale with a card
    -- payment behind it must not be deleted.
    sale_id              UUID REFERENCES sales(sale_id) ON DELETE RESTRICT,
    original_txn_id      UUID REFERENCES eftpos_transactions(eftpos_txn_id),
    cart_snapshot        JSONB,

    response_code        TEXT,
    response_text        TEXT,
    rfn                  TEXT,   -- must be returned unchanged when refunding
    host_ref             TEXT,   -- REF, printed on the receipt
    host_response_code   TEXT,   -- HRC
    host_response_text   TEXT,   -- HRT
    auth_code            TEXT,
    stan                 TEXT,
    card_type            TEXT,
    pad                  JSONB,

    recovered            BOOLEAN NOT NULL DEFAULT false,
    resolved_by          UUID REFERENCES app_users(user_id),
    resolution_note      TEXT,

    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sent_at              TIMESTAMPTZ,
    completed_at         TIMESTAMPTZ,

    CHECK (txn_type <> 'R' OR original_txn_id IS NOT NULL)
);

-- One unfinished card payment per till, whatever the application does.
CREATE UNIQUE INDEX IF NOT EXISTS uq_eftpos_one_open_per_terminal
    ON eftpos_transactions (terminal_id)
    WHERE status IN ('created', 'sent', 'unknown');

CREATE INDEX IF NOT EXISTS idx_eftpos_transactions_sale ON eftpos_transactions (sale_id);
CREATE INDEX IF NOT EXISTS idx_eftpos_transactions_original ON eftpos_transactions (original_txn_id);
-- Approved payments that still need a saved sale
CREATE INDEX IF NOT EXISTS idx_eftpos_transactions_unsaved
    ON eftpos_transactions (terminal_id, created_at)
    WHERE status = 'approved' AND sale_id IS NULL;

-- 3. Receipts sent by the terminal for the POS to print
CREATE TABLE IF NOT EXISTS eftpos_receipts (
    receipt_id     BIGSERIAL PRIMARY KEY,
    eftpos_txn_id  UUID NOT NULL REFERENCES eftpos_transactions(eftpos_txn_id),
    receipt_type   CHAR(1) NOT NULL,   -- C customer, M merchant, U duplicate, R not stated
    receipt_text   TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    printed_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_eftpos_receipts_txn ON eftpos_receipts (eftpos_txn_id);

-- 4. Message log (masked), used for support and accreditation evidence
CREATE TABLE IF NOT EXISTS eftpos_messages (
    message_id     BIGSERIAL PRIMARY KEY,
    eftpos_txn_id  UUID REFERENCES eftpos_transactions(eftpos_txn_id),
    direction      TEXT NOT NULL CHECK (direction IN ('sent', 'received')),
    message        TEXT NOT NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_eftpos_messages_txn ON eftpos_messages (eftpos_txn_id);
