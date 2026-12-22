ALTER TABLE players
    ADD COLUMN dni VARCHAR(20),
    ADD COLUMN cuit VARCHAR(20);

CREATE UNIQUE INDEX uk_players_dni ON players (dni) WHERE dni IS NOT NULL;
CREATE UNIQUE INDEX uk_players_cuit ON players (cuit) WHERE cuit IS NOT NULL;

ALTER TABLE courses
    ADD COLUMN accounts_sheet_url VARCHAR(1000);

CREATE TABLE membership_payments (
    id BIGSERIAL PRIMARY KEY,
    player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    course_id BIGINT NOT NULL REFERENCES courses(id),
    fee_year INTEGER NOT NULL,
    fee_month INTEGER NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    payment_date DATE NOT NULL,
    detail VARCHAR(500),
    deleted_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_membership_payments_month CHECK (fee_month BETWEEN 1 AND 12),
    CONSTRAINT chk_membership_payments_year CHECK (fee_year BETWEEN 1990 AND 2080)
);

CREATE UNIQUE INDEX uk_membership_payments_active
    ON membership_payments (player_id, fee_year, fee_month)
    WHERE deleted_at IS NULL;

CREATE INDEX idx_membership_payments_course_year
    ON membership_payments (course_id, fee_year)
    WHERE deleted_at IS NULL;
