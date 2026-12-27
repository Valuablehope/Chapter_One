-- New shops used to get 'Asia/Beirut' without anyone choosing it. A shop with
-- no time zone now stays empty, and receipts use the till's own time zone.
-- Existing values are kept: for shops in Lebanon, Beirut is correct.
ALTER TABLE stores ALTER COLUMN timezone DROP DEFAULT;
ALTER TABLE stores ALTER COLUMN timezone DROP NOT NULL;
