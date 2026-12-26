-- What an organization gets without values of its own: 3,000 credits a month, and no paid request beyond them (ADR-021).
-- One credit is 0.001 US dollars of model cost, so 3,000 credits are about 3 US dollars, or 3 to 4 complete stories.
select public.set_billing_defaults(3000, 'stop');
