-- No account has a password (ADR-019). People log in with an email code, but the auth server also takes passwords. The
-- database holds the rule, because it sees every way in which the auth server stores one.

create function public.keep_passwords_out() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- The columns belong to the auth server, which may change them. Read through jsonb, a column that has another type or
  -- is gone does not stop a log-in.
  password text := to_jsonb(new) ->> 'encrypted_password';
begin
  -- Most changes end here. Null and '' pass: the auth server clears a password when it joins two log-ins of a person.
  if coalesce(password, '') = '' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if password = to_jsonb(old) ->> 'encrypted_password' then
      return new;
    end if;
    -- Refused with an error, so nobody believes that they have a password now. Without this column it is dropped below.
    if to_jsonb(old) ->> 'email_confirmed_at' is not null then
      raise exception 'This site has no passwords.';
    end if;
  end if;

  -- Dropped without an error, because the auth server makes up a password for each new address that logs in with a code,
  -- and when an invited person confirms the address. An error would stop these log-ins.
  new.encrypted_password := null;
  return new;
end;
$$;

-- Only the triggers use it.
revoke all on function public.keep_passwords_out() from public, anon, authenticated, service_role;

-- They name no column, because Postgres refuses to change the type of a column that a trigger names. The table belongs
-- to the auth server, and its own migrations must go on working.
create trigger no_password_at_sign_up before insert on auth.users
  for each row execute function public.keep_passwords_out();
create trigger no_password_later before update on auth.users
  for each row execute function public.keep_passwords_out();

-- After the triggers, so no password comes in between. Nobody is logged out.
update auth.users set encrypted_password = null where encrypted_password is not null;
