/**
 * BaseNode — shared wrapper for all infra-map node components.
 * Handles highlight/dim state, alert indicator, and consistent
 * border-left accent color per node type.
 *
 * Supports:
 * - nodeSize: 'small' | 'medium' | 'large' (injected via data.nodeSize)
 * - customColor: string | null (per-node color override via data.customColor)
 */
import React from 'react';
import { Handle, Position } from '@xyflow/react';
import type { InfraNodeData } from '@/utils/infraGraphTransform';
import { NODE_COLORS } from '@/utils/infraGraphTransform';
import type { InfraNodeType } from '@/types/infraGraph';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type NodeSize = 'small' | 'medium' | 'large';

interface BaseNodeProps {
  data: InfraNodeData;
  nodeType: InfraNodeType;
  children: React.ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<NodeSize, string> = {
  small:  'w-[170px] text-[11px]',
  medium: 'w-[260px] text-sm',
  large:  'w-[280px] text-sm',
};

const SIZE_PADDING: Record<NodeSize, string> = {
  small:  'px-2.5 py-2',
  medium: 'px-4 py-4',
  large:  'px-4 py-3.5',
};

export const BaseNode = React.memo(function BaseNode({
  data,
  nodeType,
  children,
  className,
}: BaseNodeProps) {
  const defaultColor = NODE_COLORS[nodeType];
  // customColor overrides the left-border and handle accent
  const color = (data.customColor as string | null | undefined) || defaultColor;
  const isDimmed = data.isDimmed;
  const isHighlighted = data.isHighlighted;
  const hasAlert = data.hasAlert;
  const nodeSize: NodeSize = (data.nodeSize as NodeSize | undefined) ?? 'medium';

  return (
    <div
      title={data.label + ' · Shift + clique para destacar a cadeia completa'}
      className={cn(
        'infra-card relative rounded-xl border transition-colors duration-150 select-none cursor-pointer',
        'bg-[#141b26] border-[#334155] shadow-md hover:bg-[#1b2635]',
        'hover:border-white/30 hover:shadow-[0_10px_28px_rgba(0,0,0,0.6)]',
        SIZE_CLASSES[nodeSize],
        isHighlighted && 'ring-2 ring-teal-400 border-teal-300/60',
        hasAlert && !isHighlighted && (data.isCritical ? 'border-rose-500/70' : 'border-amber-400/60'),
        isDimmed && (data.isCritical ? 'opacity-75' : 'opacity-40'),
        className
      )}
      style={{ borderLeftColor: color, borderLeftWidth: 3.5 }}
    >
      {/* Target handle (left) */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-2.5 !h-2.5 !border-2 !bg-[#13151a] hover:!scale-125 transition-transform"
        style={{ borderColor: color }}
      />

      {/* Content */}
      <div className={SIZE_PADDING[nodeSize]}>{children}</div>

      {data.connections?.length ? (
        <div className="infra-relations">
          {data.connections.map(({label, tone, details}) => (
            <span key={label} data-tone={tone} title={label + ' · ' + details}>{label}</span>
          ))}
        </div>
      ) : null}

      {/* Alert badge */}
      {hasAlert && (
        <div
          className={cn("absolute -top-2 -right-2 w-5 h-5 rounded-full border-2 border-[#13151a] flex items-center justify-center shadow-lg", data.isCritical ? "bg-rose-600" : "bg-amber-400")}
          title={data.alertTypes?.join(', ')}
          aria-label="Alerta de saúde"
        >
          <AlertTriangle className={cn("w-3 h-3", data.isCritical ? "text-white" : "text-amber-950")} />
        </div>
      )}

      {/* Source handle (right) */}
      <Handle
        type="source"
        position={Position.Right}
        className="!w-2.5 !h-2.5 !border-2 !bg-[#13151a] hover:!scale-125 transition-transform"
        style={{ borderColor: color }}
      />
    </div>
  );
});


/** Small label text for sublabels / IDs */
export function MonoLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-[11px] text-slate-300 truncate block">
      {children}
    </span>
  );
}

/** Status dot + text badge */
export function StatusBadge({
  status,
  colorMap,
}: {
  status: string;
  colorMap?: Record<string, string>;
}) {
  const defaultColors: Record<string, string> = {
    active: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    expired: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    banned: 'text-red-500 bg-red-500/10 border-red-500/20',
    inactive: 'text-slate-300 bg-zinc-800 border-zinc-700',
    paused: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
    disabled: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    archived: 'text-slate-300 bg-zinc-800 border-zinc-700',
  };
  const colorClass = (colorMap ?? defaultColors)[status] ?? 'text-slate-300 bg-zinc-800 border-zinc-700';
  return (
    <span className={cn('flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded border', colorClass)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

/** Country flag + code */
export function CountryTag({ country }: { country: string }) {
  return (
    <span className="text-[11px] text-slate-300 font-mono font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-zinc-800/80 border border-zinc-700/60">
      {country}
    </span>
  );
}
