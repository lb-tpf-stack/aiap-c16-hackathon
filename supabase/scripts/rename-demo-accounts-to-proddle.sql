-- One-off: rename the seeded demo accounts on an EXISTING database from the old
-- Nudge names (@nudge.test, password NudgeDemo2026!) to the Proddle names
-- (@proddle.test, password ProddleDemo2026!). Fresh databases seeded from
-- supabase/seed.sql already use the new names and do not need this.
-- Run once in Supabase Dashboard -> SQL Editor. Safe to run twice: the second run changes nothing.
-- It only touches fictional *.nudge.test addresses; real users are not affected.
begin;

update auth.users
set email = replace(email, '@nudge.test', '@proddle.test'),
    encrypted_password = extensions.crypt('ProddleDemo2026!', extensions.gen_salt('bf')),
    updated_at = now()
where email like '%@nudge.test';

update auth.identities
set identity_data = jsonb_set(identity_data, '{email}',
      to_jsonb(replace(identity_data->>'email', '@nudge.test', '@proddle.test'))),
    updated_at = now()
where provider = 'email' and identity_data->>'email' like '%@nudge.test';

update public.profiles
set email = replace(email, '@nudge.test', '@proddle.test')
where email like '%@nudge.test';

update public.invitations
set email = replace(email, '@nudge.test', '@proddle.test')
where email like '%@nudge.test';

commit;

-- Check: should list the Proddle demo accounts and no @nudge.test ones.
select email from auth.users where email like '%@proddle.test' or email like '%@nudge.test' order by email;
