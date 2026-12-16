alter table public.business_portfolios add constraint business_portfolios_org_id_key unique (organization_id, id);
alter table public.business_centers add column portfolio_id uuid;
update public.business_centers c set portfolio_id = p.id from public.business_portfolios p
where (c.organization_id, c.id) = (p.organization_id, p.business_center_id);
alter table public.business_centers add constraint business_centers_portfolio_fk
foreign key (organization_id, portfolio_id) references public.business_portfolios (organization_id,id)
on delete set null (portfolio_id);
create index business_centers_portfolio_idx on public.business_centers (portfolio_id);
alter table public.business_portfolios drop column business_center_id;

create function public.save_business_portfolio(
  p_organization uuid, p_portfolio uuid, p_fields jsonb, p_centers uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  fields public.business_portfolios := jsonb_populate_record(null::public.business_portfolios, p_fields);
  saved_id uuid;
  linked integer;
begin
  if p_portfolio is null then
    insert into public.business_portfolios (organization_id,name,holder_name,holder_cpf,holder_rg,
      holder_birth_date,company_legal_name,company_cnpj,company_state_registration,company_status)
    values (p_organization,fields.name,fields.holder_name,fields.holder_cpf,fields.holder_rg,
      fields.holder_birth_date,fields.company_legal_name,fields.company_cnpj,fields.company_state_registration,fields.company_status)
    returning id into saved_id;
  else
    update public.business_portfolios set name=fields.name, holder_name=fields.holder_name,
      holder_cpf=fields.holder_cpf, holder_rg=fields.holder_rg, holder_birth_date=fields.holder_birth_date,
      company_legal_name=fields.company_legal_name, company_cnpj=fields.company_cnpj,
      company_state_registration=fields.company_state_registration, company_status=fields.company_status
    where id=p_portfolio and organization_id=p_organization returning id into saved_id;
  end if;
  if saved_id is null then raise exception 'Portfolio unavailable'; end if;
  update public.business_centers set portfolio_id=null
  where organization_id=p_organization and portfolio_id=saved_id
    and not (id=any(coalesce(p_centers, '{}'::uuid[])));
  update public.business_centers set portfolio_id=saved_id
  where organization_id=p_organization and id=any(p_centers)
    and (portfolio_id is null or portfolio_id=saved_id);
  get diagnostics linked = row_count;
  if linked <> coalesce(cardinality(p_centers),0) then
    raise exception 'Business Center unavailable or already linked' using errcode='23505';
  end if;
  return saved_id;
end;
$$;
revoke all on function public.save_business_portfolio(uuid, uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.save_business_portfolio(uuid, uuid, jsonb, uuid[]) to authenticated;
