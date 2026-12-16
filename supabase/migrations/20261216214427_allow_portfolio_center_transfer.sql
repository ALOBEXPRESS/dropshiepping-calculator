create function public.save_business_portfolio(
  p_organization uuid, p_portfolio uuid, p_fields jsonb, p_centers uuid[], p_expected_portfolios jsonb
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  fields public.business_portfolios := jsonb_populate_record(null::public.business_portfolios, p_fields);
  saved_id uuid;
  linked integer;
  center_id uuid;
  previous_portfolio uuid;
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
  for center_id in select unnest(coalesce(p_centers, '{}'::uuid[])) order by 1 loop
    if not p_expected_portfolios ? center_id::text then
      raise exception 'Missing expected owner' using errcode='40001';
    end if;
    select portfolio_id into previous_portfolio from public.business_centers
      where organization_id=p_organization and id=center_id for update;
    if not found or previous_portfolio is distinct from nullif(p_expected_portfolios ->> center_id::text, '')::uuid then
      raise exception 'Business Center changed since loading' using errcode='40001';
    end if;
  end loop;
  update public.business_centers set portfolio_id=null
    where organization_id=p_organization and portfolio_id=saved_id
      and not (id=any(coalesce(p_centers, '{}'::uuid[])));
  update public.business_centers set portfolio_id=saved_id
    where organization_id=p_organization and id=any(coalesce(p_centers, '{}'::uuid[]));
  get diagnostics linked = row_count;
  if linked <> coalesce(cardinality(p_centers),0) then
    raise exception 'Business Center unavailable' using errcode='23505';
  end if;
  return saved_id;
end;
$$;
revoke all on function public.save_business_portfolio(uuid,uuid,jsonb,uuid[],jsonb) from public, anon;
grant execute on function public.save_business_portfolio(uuid,uuid,jsonb,uuid[],jsonb) to authenticated;
