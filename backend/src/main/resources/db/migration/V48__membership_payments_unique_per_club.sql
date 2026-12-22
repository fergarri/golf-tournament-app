-- Una cuota pertenece al club donde se pagó: no se transfiere si el socio cambia de club.
DROP INDEX IF EXISTS uk_membership_payments_active;

CREATE UNIQUE INDEX uk_membership_payments_active
    ON membership_payments (player_id, course_id, fee_year, fee_month)
    WHERE deleted_at IS NULL;
