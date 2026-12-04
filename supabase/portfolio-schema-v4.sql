-- ============================================================================
-- ER ABHI — Portfolio CMS, PART 4: guaranteed anonymous submits
-- ----------------------------------------------------------------------------
-- Run once in: Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Idempotent. Touches ONLY pf_* objects — no Love Story table is modified.
--
-- Why: anonymous inserts were still hitting RLS blocks on pf_messages after
-- part 3. This part (a) repairs every insert-policy variant and (b) adds
-- SECURITY DEFINER RPC functions so visitor feedback + contact messages can
-- ALWAYS be submitted, whatever the policy state. Validation lives inside
-- the functions; the public can never read or modify anything through them.
--
-- After running: wait ~10 seconds (PostgREST schema reload), then the site's
-- feedback forms and contact form work end-to-end.
-- ============================================================================

-- ------------------------------------------------------------- grants ------
grant usage on schema public to anon, authenticated;
grant select, insert on table public.pf_reviews      to anon, authenticated;
grant select, insert on table public.pf_messages     to anon, authenticated;
grant select on table public.pf_testimonials         to anon, authenticated;
grant select on table public.pf_projects             to anon, authenticated;
grant select on table public.pf_settings             to anon, authenticated;

-- ------------------------------------------------- policy repairs ----------
drop policy if exists "anyone leaves feedback" on public.pf_reviews;
drop policy if exists "anyone can leave feedback" on public.pf_reviews;
create policy "anyone leaves feedback" on public.pf_reviews
  for insert to public
  with check (
    char_length(name) <= 120
    and char_length(message) <= 2000
    and rating between 1 and 5
  );

drop policy if exists "anyone sends messages" on public.pf_messages;
drop policy if exists "anyone can send messages" on public.pf_messages;
create policy "anyone sends messages" on public.pf_messages
  for insert to public
  with check (
    char_length(message) <= 5000
    and char_length(name) <= 200
  );

-- ------------------------------------------------------ submit RPCs --------
create or replace function public.pf_submit_review(
  p_name text, p_rating integer, p_message text, p_page text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_name is null or char_length(btrim(p_name)) < 1 or char_length(p_name) > 120 then
    raise exception 'name must be 1-120 characters';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 1 or char_length(p_message) > 2000 then
    raise exception 'message must be 1-2000 characters';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'rating must be between 1 and 5';
  end if;
  insert into public.pf_reviews (name, rating, message, page)
  values (btrim(p_name), p_rating, btrim(p_message), left(coalesce(p_page, ''), 200));
end;
$$;

create or replace function public.pf_submit_message(
  p_name text, p_email text, p_subject text, p_message text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_name is null or char_length(btrim(p_name)) < 1 or char_length(p_name) > 200 then
    raise exception 'name must be 1-200 characters';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 1 or char_length(p_message) > 5000 then
    raise exception 'message must be 1-5000 characters';
  end if;
  insert into public.pf_messages (name, email, subject, message)
  values (btrim(p_name), left(coalesce(p_email, ''), 200),
          left(coalesce(p_subject, ''), 200), btrim(p_message));
end;
$$;

grant execute on function public.pf_submit_review(text, integer, text, text) to public;
grant execute on function public.pf_submit_message(text, text, text, text) to public;