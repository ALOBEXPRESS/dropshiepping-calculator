create unique index business_centers_org_id_key on public.business_centers (organization_id, id);

create table public.business_portfolios (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  business_center_id uuid not null unique,
  name text not null check (length(btrim(name)) between 1 and 150),
  holder_name text,
  holder_cpf text,
  holder_rg text,
  holder_birth_date text,
  company_legal_name text,
  company_cnpj text,
  company_state_registration text,
  company_status text not null default 'Ativa'
    check (company_status in ('Ativa', 'Suspensa', 'Inapta', 'Baixada', 'Nula')),
  constraint business_portfolios_center_fk foreign key (organization_id, business_center_id)
    references public.business_centers (organization_id, id) on delete restrict
);

create index business_portfolios_organization_idx on public.business_portfolios (organization_id);
alter table public.business_portfolios enable row level security;
revoke all on public.business_portfolios from public, anon, authenticated;
grant select, insert, update, delete on public.business_portfolios to authenticated;

create policy business_portfolios_org_access on public.business_portfolios
  for all to authenticated
  using (organization_id in (select organization_id from public.organization_members where user_id = (select auth.uid())))
  with check (organization_id in (select organization_id from public.organization_members where user_id = (select auth.uid())));

insert into public.business_portfolios (
  organization_id, business_center_id, name, holder_name, holder_cpf, holder_rg, holder_birth_date,
  company_legal_name, company_cnpj, company_state_registration, company_status
)
select organization_id, id,
  case when lower(btrim(name)) = 'alob express' and platform = 'tiktok' then 'Alob Express · TikTok'
       else left(coalesce(nullif(btrim(name), ''), bc_id), 150) end,
  holder_name, holder_cpf, holder_rg, holder_birth_date, company_legal_name, company_cnpj,
  company_state_registration,
  case when company_status in ('Ativa', 'Suspensa', 'Inapta', 'Baixada', 'Nula') then company_status else 'Ativa' end
from public.business_centers
where organization_id is not null;
