-- Creating an account failed with "relation profiles does not exist". Supabase Auth adds the row to auth.users
-- with its own search_path, and the trigger function uses that path, so it did not find the tables in public.
-- The function now names the schema of each table and has a fixed search_path, as SECURITY DEFINER needs.
-- It also takes the name that Google and GitHub send as `full_name`.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_tenant_id UUID := gen_random_uuid();
  new_name TEXT := COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name');
BEGIN
  INSERT INTO public.profiles (id, email, name, avatar_url)
  VALUES (NEW.id, NEW.email, new_name, NEW.raw_user_meta_data->>'avatar_url');

  -- The personal workspace, with the new person as its owner
  INSERT INTO public.tenants (id, name, slug)
  VALUES (new_tenant_id, COALESCE(new_name, 'My Workspace'), NEW.id::TEXT);

  INSERT INTO public.tenant_memberships (tenant_id, user_id, role)
  VALUES (new_tenant_id, NEW.id, 'owner');

  RETURN NEW;
END;
$$;
