alter table public.platform_accounts add column is_warmed_up boolean;
update public.platform_accounts set is_warmed_up = (coalesce(warmup_name, '') <> '' or coalesce(warmup_bio, '') <> '' or coalesce(warmup_photo_url, '') <> '' or coalesce(warmup_goal, '') <> '');
alter table public.platform_accounts alter column is_warmed_up set default false;
