import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { MetaLogo, TikTokLogo, GoogleLogo } from '@/components/ui/PlatformLogos';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useSettings } from '@/contexts/SettingsContext';
import { supabase } from '@/lib/supabase';
import { formatDateBr } from '@/utils/inputMasks';
import type { CompanyStatus } from '@/types/businessCenters';

const platforms = [
  { id: 'meta', label: 'Portfólios da Meta', linkLabel: 'Business Centers da Meta', Logo: MetaLogo },
  { id: 'tiktok', label: 'Portfólios do TikTok', linkLabel: 'Business Centers do TikTok', Logo: TikTokLogo },
  { id: 'google', label: 'Google Ads · MCC', linkLabel: 'Contas de administrador (MCC)', Logo: GoogleLogo },
] as const;

const fields = [
  ['holder_name', 'Titular'],
  ['holder_cpf', 'CPF do titular'],
  ['holder_rg', 'RG do titular'],
  ['holder_birth_date', 'Data de nascimento'],
  ['company_legal_name', 'Razão social'],
  ['company_cnpj', 'CNPJ'],
  ['company_state_registration', 'Inscrição estadual'],
] as const;
const statuses: CompanyStatus[] = ['Ativa', 'Suspensa', 'Inapta', 'Baixada', 'Nula'];
type LegalField = typeof fields[number][0];
type Portfolio = Record<LegalField, string | null> & {
  id: string;
  name: string;
  company_status: CompanyStatus;
};

function PortfolioRegistry({ organizationId }: { organizationId: string }) {
  const [search] = useSearchParams();
  const centerFilter = search.get('center');
  const queryClient = useQueryClient();
  const queryKey = ['business-portfolios', organizationId];
  const [editor, setEditor] = useState<{ portfolio?: Portfolio } | null>(null);
  const [removing, setRemoving] = useState<Portfolio | null>(null);
  const [busy, setBusy] = useState(false);
  const { data, isPending, error, refetch } = useQuery({
    queryKey,
    queryFn: async () => {
      const [portfolios, centers] = await Promise.all([
        supabase.from('business_portfolios').select('*').eq('organization_id', organizationId).order('name'),
        supabase.from('business_centers').select('id,name,bc_id,platform,portfolio_id').eq('organization_id', organizationId).order('name'),
      ]);
      if (portfolios.error) throw portfolios.error;
      if (centers.error) throw centers.error;
      return { portfolios: portfolios.data as Portfolio[], centers: centers.data };
    },
  });

  const current = editor?.portfolio;
  const availableCenters = data?.centers ?? [];
  const filteredCenter = data?.centers.find(center => center.id === centerFilter);
  const listed = data?.portfolios.filter(item => !centerFilter || item.id === filteredCenter?.portfolio_id);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    if (!read('name')) {
      toast.error('Informe o nome do portfólio.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: read('name'),
        company_status: read('company_status'),
        ...Object.fromEntries(fields.map(([key]) => [key, read(key) || null])),
      };
      const { error } = await supabase.rpc('save_business_portfolio', {
        p_organization: organizationId,
        p_portfolio: current?.id ?? null,
        p_fields: payload,
        p_centers: form.getAll('center_ids').map(String),
        p_expected_portfolios: Object.fromEntries(availableCenters.map(center => [center.id, center.portfolio_id])),
      });
      if (error) throw error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ['business_centers', organizationId] }),
      ]);
      setEditor(null);
      toast.success('Portfólio salvo.');
    } catch {
      toast.error('Não foi possível salvar. Recarregue a página e tente novamente se os vínculos tiverem mudado.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!removing || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.from('business_portfolios').delete()
        .eq('organization_id', organizationId).eq('id', removing.id).select('id').single();
      if (error) throw error;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ['business_centers', organizationId] }),
      ]);
      setRemoving(null);
      toast.success('Portfólio excluído.');
    } catch {
      toast.error('Não foi possível excluir o portfólio.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-muted-foreground">Painel / Contas</p>
          <h1 className="mt-1 text-2xl font-semibold">Portfólios Empresariais</h1>
          <p className="text-sm text-muted-foreground">Dados cadastrais e vínculos com Meta, TikTok e Google Ads.</p>
        </div>
        <Button disabled={!data} onClick={() => setEditor({})}>Novo portfólio</Button>
      </header>
      {centerFilter && <Link className="text-sm text-primary hover:underline" to="/portfolios-empresariais">Ver todos os portfólios</Link>}
      {isPending && <p>Carregando portfólios…</p>}
      {error && <Button variant="outline" onClick={() => refetch()}>Tentar carregar novamente</Button>}
      {listed?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum portfólio encontrado.</p>}

      {data && [...platforms, { id: 'unlinked', label: 'Sem vínculos', linkLabel: '', Logo: null }].map(group => {
        const { Logo } = group;
        const entries = (listed ?? []).flatMap(portfolio => {
          const linked = data.centers.filter(center => center.portfolio_id === portfolio.id);
          const centers = linked.filter(center => center.platform === group.id);
          return centers.length || (group.id === 'unlinked' && !linked.length) ? [{ portfolio, centers }] : [];
        });
        if (!entries.length && (centerFilter || group.id === 'unlinked')) return null;
        return (
          <section key={group.id} aria-labelledby={'portfolio-group-' + group.id} className="space-y-3">
            <h2 id={'portfolio-group-' + group.id} className="flex items-center gap-2 text-lg font-semibold">
              {Logo && <Logo className="h-5 w-5" />}
              {group.label}
              <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{entries.length}</span>
            </h2>
            {!entries.length && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Nenhum portfólio vinculado nesta plataforma.</p>}
            <div className="grid gap-4 lg:grid-cols-2">
              {entries.map(({ portfolio, centers }) => {
                return (
                  <article key={portfolio.id} className="space-y-4 rounded-2xl border bg-card/70 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-semibold">{portfolio.name}</h3>
                      <span className="rounded-full border px-2 py-0.5 text-xs">{portfolio.company_status}</span>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">{group.linkLabel || 'Vínculos'} ({centers.length})</p>
                      {centers.map(center => (
                        <Link key={center.id} className="block text-sm text-primary hover:underline" to={'/business-centers?highlight=' + center.id}>
                          {center.name || center.bc_id} · {center.bc_id}
                        </Link>
                      ))}
                      {!centers.length && <p className="text-sm text-muted-foreground">Nenhum Business Center vinculado.</p>}
                    </div>
                    <dl className="grid gap-3 border-t pt-4 sm:grid-cols-2">
                      {fields.filter(([key]) => !['holder_cpf', 'holder_rg', 'holder_birth_date'].includes(key)).map(([key, label]) => (
                        <div key={key} className="min-w-0">
                          <dt className="text-xs text-muted-foreground">{label}</dt>
                          <dd className="break-words text-sm">{portfolio[key] || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setEditor({ portfolio })}>Editar</Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemoving(portfolio)}>Excluir</Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
      <Dialog open={!!editor} onOpenChange={open => { if (!open && !busy) setEditor(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{current ? 'Editar portfólio' : 'Novo portfólio'}</DialogTitle>
            <DialogDescription>Selecione os Business Centers ou MCCs e preencha os dados cadastrais.</DialogDescription>
          </DialogHeader>
          {editor && <form className="space-y-4" onSubmit={save}>
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">Nome do portfólio<Input name="name" required maxLength={150} defaultValue={current?.name} /></label>
              <fieldset className="space-y-4 rounded-xl border border-zinc-700/70 bg-zinc-950/40 p-4 sm:col-span-2">
                <legend className="px-2 text-sm font-semibold">Vínculos por plataforma</legend>
                {platforms.map(platform => {
                  const options = availableCenters.filter(center => center.platform === platform.id);
                  if (!options.length) return null;
                  return <div key={platform.id} className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{platform.linkLabel}</p>
                    <div className="grid gap-2">
                      {options.map(center => (
                        <label key={center.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 transition-colors hover:border-zinc-600 hover:bg-zinc-800/60">
                          <input type="checkbox" name="center_ids" value={center.id}
                            className="mt-1 h-4 w-4 shrink-0 accent-violet-500"
                            defaultChecked={current ? center.portfolio_id === current.id : center.id === centerFilter} />
                          <span className="min-w-0 space-y-1">
                            <span className="block break-words text-sm font-medium text-zinc-100">{center.name || center.bc_id}</span>
                            <span className="block break-all text-xs text-zinc-400">ID {center.bc_id}</span>
                            {center.portfolio_id && center.portfolio_id !== current?.id && (
                              <span className="block rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-xs leading-relaxed text-amber-300">
                                Atualmente em {data?.portfolios.find(item => item.id === center.portfolio_id)?.name ?? 'outro portfólio'} · será transferido ao salvar
                              </span>
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>;
                })}
                {!availableCenters.length && <p className="text-sm text-muted-foreground">Nenhum centro disponível para vincular.</p>}
              </fieldset>
              {fields.map(([key, label]) => (
                <label className="grid gap-1 text-sm" key={key}>{label}
                  <Input
                    name={key}
                    defaultValue={key === 'holder_birth_date' ? formatDateBr(current?.[key]) : current?.[key] ?? ''}
                    placeholder={key === 'holder_birth_date' ? 'DD/MM/AAAA' : undefined}
                    inputMode={key === 'holder_birth_date' ? 'numeric' : undefined}
                    onChange={key === 'holder_birth_date' ? event => { event.currentTarget.value = formatDateBr(event.currentTarget.value); } : undefined}
                  />
                </label>
              ))}
              <label className="grid gap-1 text-sm">Situação cadastral<select name="company_status" className="h-10 rounded-md border bg-background px-2" defaultValue={current?.company_status ?? 'Ativa'}>
                {statuses.map(status => <option key={status}>{status}</option>)}
              </select></label>
            </fieldset>
            <Button type="submit" disabled={busy}>Salvar portfólio</Button>
          </form>}
        </DialogContent>
      </Dialog>
      <Dialog open={!!removing} onOpenChange={open => { if (!open && !busy) setRemoving(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir {removing?.name}?</DialogTitle>
            <DialogDescription>Os Business Centers vinculados e suas contas serão preservados.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={busy} onClick={remove}>Excluir portfólio</Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

export default function BusinessPortfoliosPage() {
  const { organizationId } = useSettings();
  return organizationId ? <PortfolioRegistry key={organizationId} organizationId={organizationId} /> : (
    <p className="p-6 text-sm text-muted-foreground">Selecione uma organização para gerenciar portfólios.</p>
  );
}
