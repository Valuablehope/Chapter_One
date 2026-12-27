-- Linkly stage 3: the POS sale is saved by the backend as soon as the card is
-- approved, from the cart stored with the payment. See docs/linkly/build-plan.md.

-- Why an approved payment has no saved sale yet, shown to staff
ALTER TABLE eftpos_transactions ADD COLUMN IF NOT EXISTS sale_error TEXT;

-- Every card payment attempt of one cart
CREATE INDEX IF NOT EXISTS idx_eftpos_transactions_sale_uid ON eftpos_transactions (sale_uid);
