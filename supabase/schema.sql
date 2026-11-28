-- =====================================================================
-- Lively: Supabase schema (fresh install)
-- Includes account deactivation (24 hour window) and permanent deletion
-- with an archive table.
--
-- BEFORE RUNNING: enable the pg_cron extension in the Supabase dashboard
-- (Database > Extensions). The final section schedules account deletion
-- jobs with it. If you skip it, remove section 9 and run it later.
--
-- Safe to re-run: tables/indexes use IF NOT EXISTS, policies, triggers and
-- functions are dropped/replaced.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------

-- App profile, one row per auth user (created by trigger below).
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text unique,                       -- nullable: phone/OAuth signups may have no email
  phone text,
  created_at timestamptz not null default now(),
  -- Account deactivation. Only the RPC functions below may change these columns.
  account_status text not null default 'active'
    check (account_status in ('active', 'deactivated')),
  deactivated_at timestamptz,
  scheduled_deletion_at timestamptz,
  deactivation_reason text,
  constraint profiles_status_consistent_chk check (
    (account_status = 'active'
       and deactivated_at is null and scheduled_deletion_at is null)
    or
    (account_status = 'deactivated'
       and deactivated_at is not null and scheduled_deletion_at is not null)
  )
);

-- Home / flat listings.
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  listing_type text not null check (listing_type in ('rent', 'sell')),
  city text not null,
  locality text not null,
  bhk integer not null default 1 check (bhk > 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  area_sqft numeric(12,2) default 0 check (area_sqft is null or area_sqft >= 0),
  furnishing text default 'Unfurnished',
  amenities jsonb not null default '[]'::jsonb,
  description text,
  contact_phone text not null,
  owner_name text not null,
  image text,
  extra_images jsonb not null default '[]'::jsonb,
  latitude double precision check (latitude is null or latitude between -90 and 90),
  longitude double precision check (longitude is null or longitude between -180 and 180),
  status text not null default 'active' check (status in ('active', 'rented', 'sold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- PG (paying guest) listings.
create table if not exists public.pg_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  city text not null,
  locality text not null,
  price numeric(12,2) not null check (price >= 0),
  room_type text not null,
  gender text not null,
  available boolean not null default true,
  description text,
  contact_phone text not null,
  owner_name text not null,
  image text,
  amenities jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- A user's own rental records (places they rent).
create table if not exists public.rentals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  society_name text not null,
  flat_number text not null,
  address text not null,
  city text not null,
  move_in_date date not null,
  move_out_date date,
  monthly_rent numeric(12,2) not null check (monthly_rent >= 0),
  security_deposit numeric(12,2) check (security_deposit is null or security_deposit >= 0),
  owner_name text not null,
  owner_phone text not null,
  owner_email text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.rent_payments (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  for_month text not null,
  paid_on timestamptz not null default now(),
  transaction_id text,
  method text not null default 'UPI',
  created_at timestamptz not null default now()
);

-- Tenant agreement details for a property the user owns (one row per property).
create table if not exists public.property_tenants (
  property_id uuid primary key references public.properties(id) on delete cascade,
  tenant_type text not null check (tenant_type in ('bachelors', 'family')),
  agreement_start_date date not null,
  agreement_end_date date not null,
  number_of_people integer not null default 1 check (number_of_people > 0),
  members jsonb not null default '[]'::jsonb,
  agreement_doc_uri text,
  notes text,
  updated_at timestamptz not null default now(),
  check (agreement_end_date >= agreement_start_date)
);

-- Archive of permanently deleted accounts. No foreign key to profiles or
-- auth.users on purpose: the originals are gone. Not accessible from the app.
create table if not exists public.deleted_accounts (
  id uuid primary key default gen_random_uuid(),
  original_user_id uuid not null,
  full_name text,
  email text,
  phone text,
  account_created_at timestamptz,
  deactivated_at timestamptz,
  deactivation_reason text,
  deleted_at timestamptz not null default now(),
  purge_after timestamptz not null default (now() + interval '90 days'),
  data_snapshot jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------
-- 2. Indexes
-- ---------------------------------------------------------------------

create index if not exists idx_properties_owner_id on public.properties(owner_id);
create index if not exists idx_properties_city on public.properties(city);
create index if not exists idx_properties_listing_type on public.properties(listing_type);
create index if not exists idx_properties_created_at on public.properties(created_at desc);
create index if not exists idx_pg_listings_owner_id on public.pg_listings(owner_id);
create index if not exists idx_pg_listings_city on public.pg_listings(city);
create index if not exists idx_pg_listings_created_at on public.pg_listings(created_at desc);
create index if not exists idx_rentals_user_id on public.rentals(user_id);
create index if not exists idx_rentals_property_id on public.rentals(property_id);
create index if not exists idx_rent_payments_rental_id on public.rent_payments(rental_id);
create index if not exists idx_profiles_scheduled_deletion
  on public.profiles(scheduled_deletion_at) where account_status = 'deactivated';
create index if not exists idx_deleted_accounts_original_user_id
  on public.deleted_accounts(original_user_id);
create index if not exists idx_deleted_accounts_purge_after
  on public.deleted_accounts(purge_after);

-- ---------------------------------------------------------------------
-- 3. Signup and housekeeping functions
-- ---------------------------------------------------------------------

-- Create a profile row automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'User'
    ),
    new.email,
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_properties_updated_at on public.properties;
create trigger trg_properties_updated_at
before update on public.properties
for each row execute function public.set_updated_at();

drop trigger if exists trg_property_tenants_updated_at on public.property_tenants;
create trigger trg_property_tenants_updated_at
before update on public.property_tenants
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. Account deactivation, reactivation and deletion
-- ---------------------------------------------------------------------

-- True when the user exists and is not deactivated. Used by RLS policies.
-- security definer so it can read profiles regardless of the caller's RLS.
create or replace function public.is_account_active(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user and account_status = 'active'
  );
$$;

-- Start the 24 hour deactivation window for the calling user.
-- Returns the time the account will be permanently deleted.
create or replace function public.deactivate_my_account(p_reason text default null)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_deletion_at timestamptz := now() + interval '24 hours';
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set account_status = 'deactivated',
      deactivated_at = now(),
      scheduled_deletion_at = v_deletion_at,
      deactivation_reason = nullif(left(p_reason, 500), '')
  where id = v_uid and account_status = 'active';

  if not found then
    raise exception 'Account is already deactivated or does not exist';
  end if;

  return v_deletion_at;
end;
$$;

-- Cancel a pending deletion. Only works before the deadline.
create or replace function public.reactivate_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set account_status = 'active',
      deactivated_at = null,
      scheduled_deletion_at = null,
      deactivation_reason = null
  where id = v_uid
    and account_status = 'deactivated'
    and scheduled_deletion_at > now();

  if not found then
    raise exception 'Account cannot be reactivated (not deactivated, or the deletion deadline has passed)';
  end if;
end;
$$;

-- Internal: archive and permanently delete accounts whose 24 hour window ended.
-- Archive insert and delete happen in one sub-transaction per user, so a failure
-- never leaves an archive row for a user that was not deleted.
create or replace function public.process_account_deletions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_count integer := 0;
begin
  for r in
    select * from public.profiles
    where account_status = 'deactivated' and scheduled_deletion_at <= now()
    for update skip locked
  loop
    begin
      insert into public.deleted_accounts (
        original_user_id, full_name, email, phone, account_created_at,
        deactivated_at, deactivation_reason, data_snapshot
      )
      values (
        r.id, r.full_name, r.email, r.phone, r.created_at,
        r.deactivated_at, r.deactivation_reason,
        jsonb_build_object(
          'properties', coalesce((
            select jsonb_agg(to_jsonb(p))
            from public.properties p where p.owner_id = r.id
          ), '[]'::jsonb),
          'pg_listings', coalesce((
            select jsonb_agg(to_jsonb(g))
            from public.pg_listings g where g.owner_id = r.id
          ), '[]'::jsonb),
          'property_tenants', coalesce((
            select jsonb_agg(to_jsonb(t))
            from public.property_tenants t
            join public.properties p on p.id = t.property_id
            where p.owner_id = r.id
          ), '[]'::jsonb),
          'rentals', coalesce((
            select jsonb_agg(
              to_jsonb(x) || jsonb_build_object('payments', coalesce((
                select jsonb_agg(to_jsonb(rp))
                from public.rent_payments rp where rp.rental_id = x.id
              ), '[]'::jsonb))
            )
            from public.rentals x where x.user_id = r.id
          ), '[]'::jsonb)
        )
      );

      -- Cascades to profiles, properties, pg_listings, rentals,
      -- rent_payments and property_tenants.
      delete from auth.users where id = r.id;

      v_count := v_count + 1;
    exception when others then
      raise warning 'Account deletion failed for %: %', r.id, sqlerrm;
    end;
  end loop;

  return v_count;
end;
$$;

-- Internal: remove archive rows past their retention date.
create or replace function public.purge_expired_deleted_accounts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.deleted_accounts where purge_after <= now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Function permissions: the client may only call deactivate/reactivate.
revoke execute on function public.deactivate_my_account(text) from public, anon;
revoke execute on function public.reactivate_my_account() from public, anon;
grant execute on function public.deactivate_my_account(text) to authenticated;
grant execute on function public.reactivate_my_account() to authenticated;

revoke execute on function public.process_account_deletions() from public, anon, authenticated;
revoke execute on function public.purge_expired_deleted_accounts() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Table privileges
-- ---------------------------------------------------------------------

-- Clients may only edit their name and phone. Account status columns change
-- only through the RPC functions above.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- The archive is never exposed to the app.
revoke all on public.deleted_accounts from anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.pg_listings enable row level security;
alter table public.rentals enable row level security;
alter table public.rent_payments enable row level security;
alter table public.property_tenants enable row level security;
alter table public.deleted_accounts enable row level security;  -- no policies: no client access

-- Deactivated accounts are read-only: every write policy below also requires
-- public.is_account_active(auth.uid()).

-- profiles: own row only. Rows are created by the trigger, so no client INSERT policy.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
on public.profiles for select using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
on public.profiles for update
using (auth.uid() = id) with check (auth.uid() = id);

-- properties: public can read active listings of active accounts; owners see their own.
drop policy if exists "Read active or own properties" on public.properties;
create policy "Read active or own properties"
on public.properties for select
using (
  (status = 'active' and public.is_account_active(owner_id))
  or auth.uid() = owner_id
);

drop policy if exists "Users can insert own properties" on public.properties;
create policy "Users can insert own properties"
on public.properties for insert
with check (auth.uid() = owner_id and public.is_account_active(auth.uid()));

drop policy if exists "Users can update own properties" on public.properties;
create policy "Users can update own properties"
on public.properties for update
using (auth.uid() = owner_id and public.is_account_active(auth.uid()))
with check (auth.uid() = owner_id and public.is_account_active(auth.uid()));

drop policy if exists "Users can delete own properties" on public.properties;
create policy "Users can delete own properties"
on public.properties for delete
using (auth.uid() = owner_id and public.is_account_active(auth.uid()));

-- pg_listings: same model, keyed on `available`.
drop policy if exists "Read available or own PG listings" on public.pg_listings;
create policy "Read available or own PG listings"
on public.pg_listings for select
using (
  (available and public.is_account_active(owner_id))
  or auth.uid() = owner_id
);

drop policy if exists "Users can insert own PG listings" on public.pg_listings;
create policy "Users can insert own PG listings"
on public.pg_listings for insert
with check (auth.uid() = owner_id and public.is_account_active(auth.uid()));

drop policy if exists "Users can update own PG listings" on public.pg_listings;
create policy "Users can update own PG listings"
on public.pg_listings for update
using (auth.uid() = owner_id and public.is_account_active(auth.uid()))
with check (auth.uid() = owner_id and public.is_account_active(auth.uid()));

drop policy if exists "Users can delete own PG listings" on public.pg_listings;
create policy "Users can delete own PG listings"
on public.pg_listings for delete
using (auth.uid() = owner_id and public.is_account_active(auth.uid()));

-- rentals: private to the user.
drop policy if exists "Users can read own rentals" on public.rentals;
create policy "Users can read own rentals"
on public.rentals for select using (auth.uid() = user_id);

drop policy if exists "Users can insert own rentals" on public.rentals;
create policy "Users can insert own rentals"
on public.rentals for insert
with check (auth.uid() = user_id and public.is_account_active(auth.uid()));

drop policy if exists "Users can update own rentals" on public.rentals;
create policy "Users can update own rentals"
on public.rentals for update
using (auth.uid() = user_id and public.is_account_active(auth.uid()))
with check (auth.uid() = user_id and public.is_account_active(auth.uid()));

drop policy if exists "Users can delete own rentals" on public.rentals;
create policy "Users can delete own rentals"
on public.rentals for delete
using (auth.uid() = user_id and public.is_account_active(auth.uid()));

-- rent_payments: access follows ownership of the parent rental.
drop policy if exists "Users can read own rental payments" on public.rent_payments;
create policy "Users can read own rental payments"
on public.rent_payments for select using (
  exists (select 1 from public.rentals r
          where r.id = rent_payments.rental_id and r.user_id = auth.uid())
);

drop policy if exists "Users can insert own rental payments" on public.rent_payments;
create policy "Users can insert own rental payments"
on public.rent_payments for insert with check (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.rentals r
              where r.id = rent_payments.rental_id and r.user_id = auth.uid())
);

drop policy if exists "Users can update own rental payments" on public.rent_payments;
create policy "Users can update own rental payments"
on public.rent_payments for update
using (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.rentals r
              where r.id = rent_payments.rental_id and r.user_id = auth.uid())
)
with check (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.rentals r
              where r.id = rent_payments.rental_id and r.user_id = auth.uid())
);

drop policy if exists "Users can delete own rental payments" on public.rent_payments;
create policy "Users can delete own rental payments"
on public.rent_payments for delete using (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.rentals r
              where r.id = rent_payments.rental_id and r.user_id = auth.uid())
);

-- property_tenants: only the owner of the property.
drop policy if exists "Users can read own property tenants" on public.property_tenants;
create policy "Users can read own property tenants"
on public.property_tenants for select using (
  exists (select 1 from public.properties p
          where p.id = property_tenants.property_id and p.owner_id = auth.uid())
);

drop policy if exists "Users can insert own property tenants" on public.property_tenants;
create policy "Users can insert own property tenants"
on public.property_tenants for insert with check (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.properties p
              where p.id = property_tenants.property_id and p.owner_id = auth.uid())
);

drop policy if exists "Users can update own property tenants" on public.property_tenants;
create policy "Users can update own property tenants"
on public.property_tenants for update
using (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.properties p
              where p.id = property_tenants.property_id and p.owner_id = auth.uid())
)
with check (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.properties p
              where p.id = property_tenants.property_id and p.owner_id = auth.uid())
);

drop policy if exists "Users can delete own property tenants" on public.property_tenants;
create policy "Users can delete own property tenants"
on public.property_tenants for delete using (
  public.is_account_active(auth.uid())
  and exists (select 1 from public.properties p
              where p.id = property_tenants.property_id and p.owner_id = auth.uid())
);

-- ---------------------------------------------------------------------
-- 7. (reserved)
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 8. Public property image storage
-- ---------------------------------------------------------------------

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'property-images',
  'property-images',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view property images" on storage.objects;
create policy "Public can view property images"
on storage.objects for select
using (bucket_id = 'property-images');

drop policy if exists "Owners upload property images" on storage.objects;
create policy "Owners upload property images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'property-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_account_active(auth.uid())
);

drop policy if exists "Owners update property images" on storage.objects;
create policy "Owners update property images"
on storage.objects for update to authenticated
using (
  bucket_id = 'property-images'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'property-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_account_active(auth.uid())
);

drop policy if exists "Owners delete property images" on storage.objects;
create policy "Owners delete property images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'property-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- ---------------------------------------------------------------------
-- 9. Scheduled jobs (requires the pg_cron extension, see top of file)
-- ---------------------------------------------------------------------

create extension if not exists pg_cron with schema pg_catalog;

do $$
begin
  perform cron.unschedule(jobid)
  from cron.job
  where jobname in ('lively_process_account_deletions', 'lively_purge_deleted_accounts');

  -- Every 15 minutes: delete accounts whose 24 hour window has ended.
  perform cron.schedule(
    'lively_process_account_deletions',
    '*/15 * * * *',
    'select public.process_account_deletions();'
  );

  -- Daily at 03:00 UTC: purge archive rows past their retention date.
  perform cron.schedule(
    'lively_purge_deleted_accounts',
    '0 3 * * *',
    'select public.purge_expired_deleted_accounts();'
  );
end;
$$;

-- ---------------------------------------------------------------------
-- 10. Contact credits, referrals, contact access, purchases and nearby search
-- ---------------------------------------------------------------------
-- Contact balances, referral rewards, contact reveals and AdMob completion
-- are server-owned. The client cannot write grants or unlock records.

alter table public.profiles
  add column if not exists referral_code text;

update public.profiles
set referral_code = upper(substr(replace(id::text, '-', ''), 1, 12))
where referral_code is null;

alter table public.profiles
  alter column referral_code set default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  alter column referral_code set not null;

create unique index if not exists idx_profiles_referral_code
  on public.profiles(referral_code);

create table if not exists public.contact_credit_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('signup', 'referral', 'purchase')),
  source_ref text not null,
  total_credits integer not null check (total_credits > 0),
  remaining_credits integer not null check (
    remaining_credits >= 0 and remaining_credits <= total_credits
  ),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, source, source_ref),
  check ((source = 'purchase' and expires_at is null) or source <> 'purchase')
);

create index if not exists idx_contact_credit_grants_available
  on public.contact_credit_grants(user_id, expires_at, created_at)
  where remaining_credits > 0;

create table if not exists public.contact_unlocks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_type text not null check (listing_type in ('property', 'pg')),
  listing_id uuid not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, listing_type, listing_id)
);

create index if not exists idx_contact_unlocks_listing
  on public.contact_unlocks(listing_type, listing_id);

create table if not exists public.contact_ad_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_type text not null check (listing_type in ('property', 'pg')),
  listing_id uuid not null,
  verified_ads integer not null default 0 check (verified_ads between 0 and 2),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  consumed_at timestamptz
);

create unique index if not exists idx_contact_ad_sessions_one_pending
  on public.contact_ad_sessions(user_id, listing_type, listing_id)
  where consumed_at is null;

create table if not exists public.contact_ad_events (
  transaction_id text primary key,
  session_id uuid not null references public.contact_ad_sessions(id) on delete cascade,
  received_at timestamptz not null default now()
);

create table if not exists public.referral_claims (
  id uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null unique references public.profiles(id) on delete cascade,
  referral_code text not null,
  claimed_at timestamptz not null default now(),
  check (inviter_id <> referred_user_id)
);

create index if not exists idx_referral_claims_inviter
  on public.referral_claims(inviter_id, claimed_at desc);

create table if not exists public.contact_store_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('apple', 'google', 'razorpay')),
  product_id text not null,
  provider_transaction_id text not null unique,
  credits integer not null check (credits in (1, 5)),
  amount_minor integer not null check (amount_minor in (2900, 9900)),
  currency text not null default 'INR' check (currency = 'INR'),
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.contact_razorpay_orders (
  order_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id text not null check (product_id in ('contact_credit_1', 'contact_credit_5')),
  credits integer not null check (credits in (1, 5)),
  amount_minor integer not null check (amount_minor in (2900, 9900)),
  payment_id text unique,
  status text not null default 'created' check (status in ('created', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.contact_credit_grants enable row level security;
alter table public.contact_unlocks enable row level security;
alter table public.contact_ad_sessions enable row level security;
alter table public.contact_ad_events enable row level security;
alter table public.referral_claims enable row level security;
alter table public.contact_store_purchases enable row level security;
alter table public.contact_razorpay_orders enable row level security;

revoke all on public.contact_credit_grants from public, anon, authenticated;
revoke all on public.contact_unlocks from public, anon, authenticated;
revoke all on public.contact_ad_sessions from public, anon, authenticated;
revoke all on public.contact_ad_events from public, anon, authenticated;
revoke all on public.referral_claims from public, anon, authenticated;
revoke all on public.contact_store_purchases from public, anon, authenticated;
revoke all on public.contact_razorpay_orders from public, anon, authenticated;

create or replace function public.grant_signup_contact_credits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'full_name', ''),
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'User'
    ),
    new.email,
    new.raw_user_meta_data->>'phone'
  )
  on conflict (id) do nothing;

  insert into public.contact_credit_grants (
    user_id, source, source_ref, total_credits, remaining_credits, expires_at
  )
  values (
    new.id, 'signup', new.id::text, 3, 3, now() + interval '30 days'
  )
  on conflict (user_id, source, source_ref) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_contact_credits on auth.users;
drop trigger if exists zz_contact_credits_on_auth_user_created on auth.users;
create trigger zz_contact_credits_on_auth_user_created
after insert on auth.users
for each row execute function public.grant_signup_contact_credits();

-- Existing accounts receive the same one-time grant on migration.
insert into public.contact_credit_grants (
  user_id, source, source_ref, total_credits, remaining_credits, expires_at
)
select p.id, 'signup', p.id::text, 3, 3, now() + interval '30 days'
from public.profiles p
on conflict (user_id, source, source_ref) do nothing;

create or replace function public.claim_verified_referral()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_inviter uuid;
begin
  if new.email_confirmed_at is null then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.email_confirmed_at is not null then
      return new;
    end if;
  end if;

  v_code := upper(trim(coalesce(new.raw_user_meta_data->>'referral_code', '')));
  if v_code = '' then
    return new;
  end if;

  select p.id into v_inviter
  from public.profiles p
  where p.referral_code = v_code and p.id <> new.id;
  if v_inviter is null then
    return new;
  end if;

  insert into public.referral_claims (inviter_id, referred_user_id, referral_code)
  values (v_inviter, new.id, v_code)
  on conflict (referred_user_id) do nothing;
  if not found then
    return new;
  end if;

  insert into public.contact_credit_grants (
    user_id, source, source_ref, total_credits, remaining_credits, expires_at
  )
  values (
    v_inviter, 'referral', new.id::text, 2, 2, now() + interval '30 days'
  )
  on conflict (user_id, source, source_ref) do nothing;
  return new;
end;
$$;

create or replace function public.claim_my_referral(p_referral_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_referral_code, '')));
  v_inviter uuid;
  v_created_at timestamptz;
  v_confirmed_at timestamptz;
begin
  if v_user_id is null or not public.is_account_active(v_user_id) then
    raise exception 'Sign in with an active account to claim a referral.';
  end if;

  select u.created_at, u.email_confirmed_at
  into v_created_at, v_confirmed_at
  from auth.users u
  where u.id = v_user_id;
  if v_confirmed_at is null or v_created_at < now() - interval '30 days' then
    return false;
  end if;

  select p.id into v_inviter
  from public.profiles p
  where p.referral_code = v_code and p.id <> v_user_id;
  if v_inviter is null then
    return false;
  end if;

  insert into public.referral_claims (inviter_id, referred_user_id, referral_code)
  values (v_inviter, v_user_id, v_code)
  on conflict (referred_user_id) do nothing;
  if not found then
    return false;
  end if;

  insert into public.contact_credit_grants (
    user_id, source, source_ref, total_credits, remaining_credits, expires_at
  )
  values (
    v_inviter, 'referral', v_user_id::text, 2, 2, now() + interval '30 days'
  )
  on conflict (user_id, source, source_ref) do nothing;
  return true;
end;
$$;

drop trigger if exists on_auth_user_verified_referral on auth.users;
drop trigger if exists zz_referral_on_auth_user_verified on auth.users;
create trigger zz_referral_on_auth_user_verified
after insert or update of email_confirmed_at on auth.users
for each row execute function public.claim_verified_referral();

create or replace function public.get_contact_entitlements()
returns table (
  free_credits_remaining integer,
  purchased_credits_remaining integer,
  unlocked_property_ids uuid[],
  unlocked_pg_ids uuid[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not public.is_account_active(v_user_id) then
    raise exception 'Sign in with an active account to access contact credits.';
  end if;

  return query
  select
    coalesce((
      select sum(g.remaining_credits)::integer
      from public.contact_credit_grants g
      where g.user_id = v_user_id and g.source in ('signup', 'referral')
        and g.remaining_credits > 0 and (g.expires_at is null or g.expires_at > now())
    ), 0),
    coalesce((
      select sum(g.remaining_credits)::integer
      from public.contact_credit_grants g
      where g.user_id = v_user_id and g.source = 'purchase'
        and g.remaining_credits > 0 and (g.expires_at is null or g.expires_at > now())
    ), 0),
    coalesce((
      select array_agg(u.listing_id)
      from public.contact_unlocks u
      where u.user_id = v_user_id and u.listing_type = 'property'
    ), '{}'::uuid[]),
    coalesce((
      select array_agg(u.listing_id)
      from public.contact_unlocks u
      where u.user_id = v_user_id and u.listing_type = 'pg'
    ), '{}'::uuid[]);
end;
$$;

create or replace function public.get_my_referral_code()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.referral_code
  from public.profiles p
  where p.id = auth.uid() and public.is_account_active(p.id);
$$;

create or replace function public.get_listing_contact(
  p_listing_type text,
  p_listing_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_owner_id uuid;
  v_phone text;
begin
  if v_user_id is null or not public.is_account_active(v_user_id) then
    raise exception 'Sign in with an active account to view owner contact details.';
  end if;

  if p_listing_type = 'property' then
    select p.owner_id, p.contact_phone into v_owner_id, v_phone
    from public.properties p
    where p.id = p_listing_id and (p.status = 'active' or p.owner_id = v_user_id);
  elsif p_listing_type = 'pg' then
    select g.owner_id, g.contact_phone into v_owner_id, v_phone
    from public.pg_listings g
    where g.id = p_listing_id and (g.available or g.owner_id = v_user_id);
  else
    raise exception 'Unknown listing type.';
  end if;

  if v_owner_id is null then
    raise exception 'Listing is unavailable.';
  end if;
  if v_owner_id <> v_user_id and not exists (
    select 1 from public.contact_unlocks u
    where u.user_id = v_user_id
      and u.listing_type = p_listing_type
      and u.listing_id = p_listing_id
  ) then
    raise exception 'Unlock this contact before viewing it.';
  end if;
  return v_phone;
end;
$$;

create or replace function public.redeem_purchased_contact_credit(
  p_listing_type text,
  p_listing_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_grant public.contact_credit_grants%rowtype;
begin
  if v_user_id is null or not public.is_account_active(v_user_id) then
    raise exception 'Sign in with an active account to unlock contacts.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_user_id::text || ':' || p_listing_type || ':' || p_listing_id::text, 0
  ));
  if exists (
    select 1 from public.contact_unlocks
    where user_id = v_user_id and listing_type = p_listing_type and listing_id = p_listing_id
  ) then
    return true;
  end if;
  if (p_listing_type = 'property' and not exists (
      select 1 from public.properties where id = p_listing_id and status = 'active'
    )) or (p_listing_type = 'pg' and not exists (
      select 1 from public.pg_listings where id = p_listing_id and available
    )) or p_listing_type not in ('property', 'pg') then
    raise exception 'Listing is unavailable.';
  end if;

  select * into v_grant
  from public.contact_credit_grants
  where user_id = v_user_id and source = 'purchase'
    and remaining_credits > 0 and (expires_at is null or expires_at > now())
  order by created_at, id
  for update
  limit 1;
  if not found then
    return false;
  end if;

  update public.contact_credit_grants
  set remaining_credits = remaining_credits - 1
  where id = v_grant.id;
  insert into public.contact_unlocks(user_id, listing_type, listing_id)
  values (v_user_id, p_listing_type, p_listing_id)
  on conflict do nothing;
  return true;
end;
$$;

create or replace function public.begin_contact_ad_session(
  p_listing_type text,
  p_listing_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session_id uuid;
begin
  if v_user_id is null or not public.is_account_active(v_user_id) then
    raise exception 'Sign in with an active account to unlock contacts.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_user_id::text || ':' || p_listing_type || ':' || p_listing_id::text, 0
  ));
  if exists (
    select 1 from public.contact_unlocks
    where user_id = v_user_id and listing_type = p_listing_type and listing_id = p_listing_id
  ) then
    raise exception 'This contact is already unlocked.';
  end if;
  if (p_listing_type = 'property' and not exists (
      select 1 from public.properties where id = p_listing_id and status = 'active'
    )) or (p_listing_type = 'pg' and not exists (
      select 1 from public.pg_listings where id = p_listing_id and available
    )) or p_listing_type not in ('property', 'pg') then
    raise exception 'Listing is unavailable.';
  end if;
  if not exists (
    select 1 from public.contact_credit_grants
    where user_id = v_user_id and source in ('signup', 'referral')
      and remaining_credits > 0 and (expires_at is null or expires_at > now())
  ) then
    raise exception 'No unexpired free contact credits are available.';
  end if;

  update public.contact_ad_sessions
  set consumed_at = now()
  where user_id = v_user_id and listing_type = p_listing_type
    and listing_id = p_listing_id and consumed_at is null and expires_at <= now();

  select id into v_session_id
  from public.contact_ad_sessions
  where user_id = v_user_id and listing_type = p_listing_type
    and listing_id = p_listing_id and consumed_at is null
  order by created_at desc
  limit 1;
  if v_session_id is null then
    insert into public.contact_ad_sessions(user_id, listing_type, listing_id)
    values (v_user_id, p_listing_type, p_listing_id)
    returning id into v_session_id;
  end if;
  return v_session_id;
end;
$$;

create or replace function public.get_contact_ad_progress(
  p_listing_type text,
  p_listing_id uuid
)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select s.verified_ads
    from public.contact_ad_sessions s
    where s.user_id = auth.uid()
      and s.listing_type = p_listing_type
      and s.listing_id = p_listing_id
      and s.consumed_at is null
      and s.expires_at > now()
    order by s.created_at desc
    limit 1
  ), 0);
$$;

-- Called only by the AdMob SSV Edge Function after Google signature validation.
create or replace function public.record_verified_admob_reward(
  p_session_id uuid,
  p_transaction_id text,
  p_user_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  if p_transaction_id is null or length(p_transaction_id) = 0 then
    raise exception 'Missing AdMob transaction ID.';
  end if;

  insert into public.contact_ad_events(transaction_id, session_id)
  select p_transaction_id, s.id
  from public.contact_ad_sessions s
  where s.id = p_session_id and s.user_id = p_user_id
    and s.consumed_at is null and s.expires_at > now()
  on conflict (transaction_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;

  update public.contact_ad_sessions
  set verified_ads = least(2, verified_ads + 1)
  where id = p_session_id and consumed_at is null and expires_at > now();
  return true;
end;
$$;

create or replace function public.complete_contact_unlock_after_ads(
  p_listing_type text,
  p_listing_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_session public.contact_ad_sessions%rowtype;
  v_grant public.contact_credit_grants%rowtype;
begin
  if v_user_id is null or not public.is_account_active(v_user_id) then
    raise exception 'Sign in with an active account to unlock contacts.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    v_user_id::text || ':' || p_listing_type || ':' || p_listing_id::text, 0
  ));
  if exists (
    select 1 from public.contact_unlocks
    where user_id = v_user_id and listing_type = p_listing_type and listing_id = p_listing_id
  ) then
    return true;
  end if;
  if (p_listing_type = 'property' and not exists (
      select 1 from public.properties where id = p_listing_id and status = 'active'
    )) or (p_listing_type = 'pg' and not exists (
      select 1 from public.pg_listings where id = p_listing_id and available
    )) or p_listing_type not in ('property', 'pg') then
    raise exception 'Listing is unavailable.';
  end if;

  select * into v_session
  from public.contact_ad_sessions
  where user_id = v_user_id and listing_type = p_listing_type
    and listing_id = p_listing_id and consumed_at is null and expires_at > now()
  order by created_at desc
  for update
  limit 1;
  if not found or v_session.verified_ads < 2 then
    return false;
  end if;

  select * into v_grant
  from public.contact_credit_grants
  where user_id = v_user_id and source in ('signup', 'referral')
    and remaining_credits > 0 and (expires_at is null or expires_at > now())
  order by expires_at nulls last, created_at, id
  for update
  limit 1;
  if not found then
    return false;
  end if;

  update public.contact_credit_grants
  set remaining_credits = remaining_credits - 1
  where id = v_grant.id;
  insert into public.contact_unlocks(user_id, listing_type, listing_id)
  values (v_user_id, p_listing_type, p_listing_id)
  on conflict do nothing;
  update public.contact_ad_sessions set consumed_at = now() where id = v_session.id;
  return true;
end;
$$;

create or replace function public.get_nearby_properties(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_km double precision default 20,
  p_limit integer default 100
)
returns table (
  id uuid,
  owner_id uuid,
  title text,
  listing_type text,
  city text,
  locality text,
  bhk integer,
  price numeric,
  area_sqft numeric,
  furnishing text,
  amenities jsonb,
  description text,
  owner_name text,
  image text,
  extra_images jsonb,
  latitude double precision,
  longitude double precision,
  status text,
  created_at timestamptz,
  distance_km double precision
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lat_delta double precision;
  v_lon_delta double precision;
begin
  if p_latitude is null or p_latitude not between -90 and 90
    or p_longitude is null or p_longitude not between -180 and 180
    or p_radius_km is null or p_radius_km < 1 or p_radius_km > 25
    or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Invalid nearby-search parameters.';
  end if;

  v_lat_delta := p_radius_km / 110.574;
  v_lon_delta := least(
    180,
    p_radius_km / (111.32 * greatest(abs(cos(radians(p_latitude))), 0.01))
  );

  return query
  select
    p.id,
    p.owner_id,
    p.title,
    p.listing_type,
    p.city,
    p.locality,
    p.bhk,
    p.price,
    p.area_sqft,
    p.furnishing,
    p.amenities,
    p.description,
    p.owner_name,
    p.image,
    p.extra_images,
    p.latitude,
    p.longitude,
    p.status,
    p.created_at,
    6371 * acos(least(1::double precision, greatest(-1::double precision,
      sin(radians(p_latitude)) * sin(radians(p.latitude))
      + cos(radians(p_latitude)) * cos(radians(p.latitude))
      * cos(radians(p.longitude - p_longitude))
    ))) as distance_km
  from public.properties p
  where p.status = 'active'
    and p.latitude is not null
    and p.longitude is not null
    and public.is_account_active(p.owner_id)
    and p.latitude between greatest(-90, p_latitude - v_lat_delta)
      and least(90, p_latitude + v_lat_delta)
    and p.longitude between greatest(-180, p_longitude - v_lon_delta)
      and least(180, p_longitude + v_lon_delta)
    and 6371 * acos(least(1::double precision, greatest(-1::double precision,
      sin(radians(p_latitude)) * sin(radians(p.latitude))
      + cos(radians(p_latitude)) * cos(radians(p.latitude))
      * cos(radians(p.longitude - p_longitude))
    ))) <= p_radius_km
  order by 6371 * acos(least(1::double precision, greatest(-1::double precision,
    sin(radians(p_latitude)) * sin(radians(p.latitude))
    + cos(radians(p_latitude)) * cos(radians(p.latitude))
    * cos(radians(p.longitude - p_longitude))
  ))), p.created_at desc
  limit p_limit;
end;
$$;

-- Only a trusted billing verifier may record a store/Razorpay purchase.
create or replace function public.record_contact_store_purchase(
  p_user_id uuid,
  p_platform text,
  p_product_id text,
  p_provider_transaction_id text,
  p_credits integer,
  p_amount_minor integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or not public.is_account_active(p_user_id)
    or p_platform is null or p_platform not in ('apple', 'google', 'razorpay')
    or p_product_id is null or p_product_id not in ('contact_credit_1', 'contact_credit_5')
    or p_provider_transaction_id is null
    or p_credits is null or p_amount_minor is null
    or (p_product_id = 'contact_credit_1' and (p_credits, p_amount_minor) <> (1, 2900))
    or (p_product_id = 'contact_credit_5' and (p_credits, p_amount_minor) <> (5, 9900)) then
    raise exception 'Invalid verified contact purchase.';
  end if;

  insert into public.contact_store_purchases (
    user_id, platform, product_id, provider_transaction_id, credits, amount_minor
  )
  values (
    p_user_id, p_platform, p_product_id, p_provider_transaction_id, p_credits, p_amount_minor
  )
  on conflict (provider_transaction_id) do nothing;
  if not found then
    return false;
  end if;

  insert into public.contact_credit_grants (
    user_id, source, source_ref, total_credits, remaining_credits, expires_at
  )
  values (
    p_user_id, 'purchase', p_provider_transaction_id, p_credits, p_credits, null
  )
  on conflict (user_id, source, source_ref) do nothing;
  return true;
end;
$$;

-- Clients may read safe listing fields but never contact_phone.
revoke select on public.properties from public, anon, authenticated;
grant select (
  id, owner_id, title, listing_type, city, locality, bhk, price, area_sqft,
  furnishing, amenities, description, owner_name, image, extra_images,
  latitude, longitude, status, created_at, updated_at
) on public.properties to anon, authenticated;

revoke select on public.pg_listings from public, anon, authenticated;
grant select (
  id, owner_id, name, city, locality, price, room_type, gender, available,
  description, owner_name, image, amenities, created_at
) on public.pg_listings to anon, authenticated;

revoke execute on function public.grant_signup_contact_credits() from public, anon, authenticated;
revoke execute on function public.claim_verified_referral() from public, anon, authenticated;
revoke execute on function public.record_verified_admob_reward(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.record_verified_admob_reward(uuid, text, uuid) to service_role;
revoke execute on function public.record_contact_store_purchase(uuid, text, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.record_contact_store_purchase(uuid, text, text, text, integer, integer)
  to service_role;

revoke execute on function public.get_contact_entitlements() from public, anon;
revoke execute on function public.get_my_referral_code() from public, anon;
revoke execute on function public.claim_my_referral(text) from public, anon;
revoke execute on function public.get_listing_contact(text, uuid) from public, anon;
revoke execute on function public.redeem_purchased_contact_credit(text, uuid) from public, anon;
revoke execute on function public.begin_contact_ad_session(text, uuid) from public, anon;
revoke execute on function public.get_contact_ad_progress(text, uuid) from public, anon;
revoke execute on function public.complete_contact_unlock_after_ads(text, uuid) from public, anon;
revoke execute on function public.get_nearby_properties(double precision, double precision, double precision, integer)
  from public;
grant execute on function public.get_contact_entitlements() to authenticated;
grant execute on function public.get_my_referral_code() to authenticated;
grant execute on function public.claim_my_referral(text) to authenticated;
grant execute on function public.get_listing_contact(text, uuid) to authenticated;
grant execute on function public.redeem_purchased_contact_credit(text, uuid) to authenticated;
grant execute on function public.begin_contact_ad_session(text, uuid) to authenticated;
grant execute on function public.get_contact_ad_progress(text, uuid) to authenticated;
grant execute on function public.complete_contact_unlock_after_ads(text, uuid) to authenticated;
grant execute on function public.get_nearby_properties(double precision, double precision, double precision, integer)
  to anon, authenticated;
