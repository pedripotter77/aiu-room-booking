ALTER TABLE users
    ADD COLUMN IF NOT EXISTS username VARCHAR(80);

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_hash TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique
    ON users (username)
    WHERE username IS NOT NULL;

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
