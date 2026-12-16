import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useSettings } from '@/contexts/SettingsContext';
import { supabase } from '@/lib/supabase';
import type { CompanyStatus } from '@/types/businessCenters';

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
  business_center_id: string;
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
        supabase.from('business_centers').select('id,name,bc_id,platform').eq('organization_id', organizationId).order('name'),
      ]);
      if (portfolios.error) throw portfolios.error;
      if (centers.error) throw centers.error;
      return { portfolios: portfolios.data as Portfolio[], centers: centers.data };
    },
  });

  const current = editor?.portfolio;
  const availableCenters = (data?.centers ?? []).filter(center =>
    center.id === current?.business_center_id ||
    !data?.portfolios.some(portfolio => portfolio.business_center_id === center.id));
  const listed = data?.portfolios.filter(item => !centerFilter || item.business_center_id === centerFilter);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    if (!read('name') || !read('business_center_id')) {
      toast.error('Informe o nome e o Business Center.');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: read('name'),
        business_center_id: read('business_center_id'),
        company_status: read('company_status'),
        ...Object.fromEntries(fields.map(([key]) => [key, read(key) || null])),
      };
      const table = supabase.from('business_portfolios');
      const { error, data: row } = await (current
        ? table.update(payload).eq('organization_id', organizationId).eq('id', current.id)
        : table.insert({ ...payload, organization_id: organizationId })).select('id').single();
      if (error || !row) throw error ?? new Error('Portfólio não encontrado');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ['business_centers', organizationId] }),
      ]);
      setEditor(null);
      toast.success('Portfólio salvo.');
    } catch {
      toast.error('Não foi possível salvar. Confira se o Business Center já pertence a outro portfólio.');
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
          <p className="text-sm text-muted-foreground">Dados do titular e da empresa vinculados ao Business Center.</p>
        </div>
        <Button disabled={!availableCenters.length} onClick={() => setEditor({})}>Novo portfólio</Button>
      </header>
      {centerFilter && <Link className="text-sm text-primary hover:underline" to="/portfolios-empresariais">Ver todos os portfólios</Link>}
      {isPending && <p>Carregando portfólios…</p>}
      {error && <Button variant="outline" onClick={() => refetch()}>Tentar carregar novamente</Button>}
      {listed?.length === 0 && <p className="text-sm text-muted-foreground">Nenhum portfólio encontrado.</p>}
      {data && !availableCenters.length && (
        <p className="text-sm text-muted-foreground">Para adicionar um portfólio, use um Business Center sem vínculo. <Link to="/business-centers" className="underline">Gerenciar Business Centers</Link></p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {listed?.map(portfolio => {
          const center = data?.centers.find(item => item.id === portfolio.business_center_id);
          return (
            <article key={portfolio.id} className="space-y-4 rounded-2xl border bg-card/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{portfolio.name}</h2>
                <span className="rounded-full border px-2 py-0.5 text-xs">{portfolio.company_status}</span>
              </div>
              <Link className="block text-sm text-primary hover:underline" to={'/business-centers?highlight=' + portfolio.business_center_id}>
                {center?.name || center?.bc_id} · {center?.platform?.toUpperCase()} · {center?.bc_id}
              </Link>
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
      <Dialog open={!!editor} onOpenChange={open => { if (!open && !busy) setEditor(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{current ? 'Editar portfólio' : 'Novo portfólio'}</DialogTitle>
            <DialogDescription>Vincule um Business Center e preencha os dados cadastrais.</DialogDescription>
          </DialogHeader>
          {editor && <form className="space-y-4" onSubmit={save}>
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1 text-sm">Nome do portfólio<Input name="name" required maxLength={150} defaultValue={current?.name} /></label>
              <label className="grid gap-1 text-sm">Business Center<select required name="business_center_id" defaultValue={current?.business_center_id ?? centerFilter ?? ''} className="h-10 rounded-md border bg-background px-2">
                <option value="" disabled>Selecione</option>
                {availableCenters.map(center => <option key={center.id} value={center.id}>{center.name || center.bc_id} · {center.platform}</option>)}
              </select></label>
              {fields.map(([key, label]) => (
                <label className="grid gap-1 text-sm" key={key}>{label}
                  <Input name={key} defaultValue={current?.[key] ?? ''} placeholder={key === 'holder_birth_date' ? 'DD/MM/AAAA' : undefined} />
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
            <DialogDescription>O Business Center vinculado e suas contas serão preservados.</DialogDescription>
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
