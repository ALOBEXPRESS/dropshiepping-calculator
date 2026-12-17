import { useQuery } from '@tanstack/react-query';
import { TitularesService } from '@/services/responsaveisService';

interface HolderSelectProps {
  organizationId: string;
  value: string;
  onChange: (value: string) => void;
}

export function HolderSelect({ organizationId, value, onChange }: HolderSelectProps) {
  const { data: holders = [], isLoading, isError } = useQuery({
    queryKey: ['titulares', organizationId],
    queryFn: () => TitularesService.list(organizationId),
    enabled: Boolean(organizationId),
    staleTime: 1000 * 60 * 5,
  });
  const existing = value && !holders.some(holder => holder.full_name === value);

  return (
    <div className="space-y-1">
      <select value={value || ''} onChange={event => onChange(event.target.value)}
        className="h-10 w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 text-xs text-white">
        <option value="">{isLoading ? 'Carregando titulares...' : 'Selecione um titular'}</option>
        {existing && <option value={value}>{value} (nome cadastrado anteriormente)</option>}
        {holders.map(holder => <option key={holder.id} value={holder.full_name}>{holder.full_name}</option>)}
      </select>
      {isError && <p className="text-xs text-rose-400">Não foi possível carregar os titulares.</p>}
      {!isLoading && !isError && holders.length === 0 && <p className="text-xs text-zinc-400">Nenhum titular cadastrado em Titulares.</p>}
    </div>
  );
}
