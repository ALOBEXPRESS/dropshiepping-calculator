import React, { useEffect } from 'react';
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  useReactFlow,
  useStore,
  applyNodeChanges,
  type NodeChange,
  type OnNodeDrag,
} from '@xyflow/react';
import type { Node, Edge, Viewport } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './infra-map.css';

import { ProxyProviderNode } from './nodes/ProxyProviderNode';
import { ProxyNode } from './nodes/ProxyNode';
import { PlatformAccountNode } from './nodes/PlatformAccountNode';
import { BrowserProfileNode } from './nodes/BrowserProfileNode';
import { DeviceNode } from './nodes/DeviceNode';
import { BusinessCenterNode } from './nodes/BusinessCenterNode';
import { AdAccountNode } from './nodes/AdAccountNode';
import { CampaignNode } from './nodes/CampaignNode';
import { TitularNode } from './nodes/TitularNode';
import { InfraEdge } from './InfraEdge';
import { NODE_COLORS } from '@/utils/infraGraphTransform';
import type { InfraNodeType } from '@/types/infraGraph';

const nodeTypes = {
  proxy_provider: ProxyProviderNode,
  proxy: ProxyNode,
  platform_account: PlatformAccountNode,
  browser_profile: BrowserProfileNode,
  device: DeviceNode,
  business_center: BusinessCenterNode,
  ad_account: AdAccountNode,
  campaign: CampaignNode,
  titular: TitularNode,
};

const edgeTypes = {
  smoothstep: InfraEdge,
  default: InfraEdge,
};

interface InfraMapCanvasProps {
  nodes: Node[];
  edges: Edge[];
  onNodeClick: (event: React.MouseEvent, node: Node) => void;
  onEdgeClick?: (event: React.MouseEvent, edge: Edge) => void;
  onPaneClick: () => void;
  onNodeDragStop?: OnNodeDrag<Node>;
  onNodeContextMenu?: (event: React.MouseEvent, node: Node) => void;
  onEdgeContextMenu?: (event: React.MouseEvent, edge: Edge) => void;
  savedViewport?: Viewport | null;
  onViewportChange?: (viewport: Viewport) => void;
}

export const InfraMapCanvas: React.FC<InfraMapCanvasProps> = ({
  nodes: inputNodes,
  edges,
  onNodeClick,
  onEdgeClick,
  onPaneClick,
  onNodeDragStop,
  onNodeContextMenu,
  onEdgeContextMenu,
  savedViewport,
  onViewportChange,
}) => {
  const { fitView, setViewport, setCenter, getNode } = useReactFlow();
  const zoom = useStore(state => Math.round(state.transform[2] * 100));
  const [allLinks, setAllLinks] = React.useState(false);
  const [hovered, setHovered] = React.useState<string | null>(null);
  // A spanning forest keeps every connected group together in the overview.
  const backbone = React.useMemo(() => {
    const parents = new Map<string, string>();
    const root = (id: string) => {
      let current = id;
      while (parents.has(current)) current = parents.get(current)!;
      if (id !== current) parents.set(id, current);
      return current;
    };
    const result = new Set<string>();
    const sorted = [...edges].sort((a,b) => Number(!!b.data?.isWarning) - Number(!!a.data?.isWarning)
      || a.id.localeCompare(b.id));
    for (const edge of sorted) {
      const from = root(edge.source), to = root(edge.target);
      if (from !== to) {
        parents.set(to, from);
        result.add(edge.id);
      }
    }
    return result;
  }, [edges]);
  const shownEdges = React.useMemo(() => {
    if (allLinks) return edges;
    if (hovered) return edges.filter(e => e.source === hovered || e.target === hovered);
    if (edges.some(e => e.animated)) return edges.filter(e => e.animated);
    return edges.filter(e => backbone.has(e.id));
  }, [allLinks, hovered, edges, backbone]);
  const miniWidth = useStore(state => Math.max(96, Math.min(206, Math.round(state.width * 0.19))));
  const [nodes, setNodes] = React.useState<Node[]>(inputNodes);
  const lastAppliedVpRef = React.useRef<string | null>(null);
  const fitViewDoneRef = React.useRef(false);

  // Synchronize internal nodes state with external nodes prop
  useEffect(() => {
    setNodes(inputNodes);
  }, [inputNodes]);

  const onNodesChange = React.useCallback((changes: NodeChange[]) => {
    setNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  // Restore saved viewport whenever savedViewport becomes available (e.g. on load or org change)
  useEffect(() => {
    if (
      savedViewport &&
      typeof savedViewport.x === 'number' &&
      typeof savedViewport.y === 'number' &&
      typeof savedViewport.zoom === 'number' &&
      savedViewport.zoom > 0
    ) {
      const vpKey = `${Math.round(savedViewport.x)}_${Math.round(savedViewport.y)}_${savedViewport.zoom.toFixed(3)}`;
      if (lastAppliedVpRef.current !== vpKey) {
        lastAppliedVpRef.current = vpKey;
        // Apply immediately and also once more shortly after to guarantee layout stability
        setViewport(savedViewport, { duration: 0 });
        const timer = setTimeout(() => {
          setViewport(savedViewport, { duration: 0 });
        }, 80);
        return () => clearTimeout(timer);
      }
    } else if (nodes.length > 0 && !savedViewport && !fitViewDoneRef.current) {
      fitViewDoneRef.current = true;
      const timer = setTimeout(() => {
        fitView({
          padding: 0.11,
          includeHiddenNodes: false,
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [nodes.length, savedViewport, setViewport, fitView]);

  return (
    <div className="infra-canvas w-full h-full relative overflow-hidden bg-[#0b1018]">
      <ReactFlow
        nodes={nodes}
        edges={shownEdges}
        onNodeMouseEnter={(_, n) => setHovered(n.id)}
        onNodeMouseLeave={() => setHovered(null)}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={onNodeDragStop}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onNodeContextMenu={
          onNodeContextMenu
            ? (event, node) => {
                event.preventDefault();
                onNodeContextMenu(event, node);
              }
            : undefined
        }
        onEdgeContextMenu={
          onEdgeContextMenu
            ? (event, edge) => {
                event.preventDefault();
                onEdgeContextMenu(event, edge);
              }
            : undefined
        }
        onPaneClick={onPaneClick}
        onMoveEnd={(_event, viewport) => {
          onViewportChange?.(viewport);
        }}
        nodesDraggable={true}
        defaultViewport={savedViewport || undefined}
        minZoom={0.05}
        maxZoom={2.5}
        defaultEdgeOptions={{
          animated: false,
          style: { strokeWidth: 1.5 },
        }}
        proOptions={{ hideAttribution: true }}
      >
        {/* Subtle grid dots background */}
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.2}
          color="rgba(255, 255, 255, 0.08)"
          className="bg-[#0b1018]"
        />

        <div className="absolute top-3 right-3 z-10 flex items-center rounded-xl border border-slate-700 bg-slate-950/95 p-1 text-xs text-slate-200 shadow-md nodrag nopan">
          <button type="button" aria-pressed={allLinks} className="px-2 py-2 rounded-lg hover:bg-slate-800"
            title="Alternar entre a rede resumida e todas as conexões. Passe sobre um cartão para ver suas ligações."
            onClick={() => setAllLinks(v => !v)}>
            {allLinks ? 'Todas as linhas' : 'Linhas essenciais'} · {shownEdges.length}/{edges.length}
          </button>
          <span className="px-2 tabular-nums" aria-live="off">{zoom}%</span>
          <button type="button" className="rounded-lg bg-teal-400/10 px-3 py-2 font-semibold text-teal-200 hover:bg-teal-400/20"
            title="Centralizar em um recurso para ler os detalhes"
            onClick={() => {
              const target = nodes.find(n => n.selected) ?? nodes.find(n => n.data.isHighlighted)
                ?? nodes.find(n => n.type === 'platform_account' && n.data.isCritical)
                ?? nodes.find(n => n.type === 'platform_account') ?? nodes[0];
              if (!target) return;
              const n = getNode(target.id) ?? target;
              setCenter(n.position.x + (n.measured?.width ?? 260) / 2,
                n.position.y + (n.measured?.height ?? 120) / 2,
                { zoom: 1, duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420 });
            }}>Leitura</button>
        </div>

        {/* Floating Zoom & Pan Controls */}
        <Controls
          showZoom
          showFitView
          showInteractive
          position="bottom-left"
          className="!mb-4 !ml-4 bg-card/90 backdrop-blur-md border border-border/80 text-foreground rounded-lg shadow-xl overflow-hidden [&>button]:!bg-transparent [&>button]:!border-border/60 [&>button]:!fill-foreground [&>button:hover]:!bg-accent"
        />

        {/* High-tech MiniMap */}
        <MiniMap
          nodeColor={(node) => {
            const type = node.type as InfraNodeType;
            return String(node.data.customColor || NODE_COLORS[type] || '#64748b');
          }}
          bgColor="#0b1018"
          maskColor="rgba(3, 7, 15, 0.64)"
          maskStrokeColor="#5eead4"
          maskStrokeWidth={2}
          nodeStrokeColor={node => node.data.isCritical ? "#ff526b" : node.data.hasAlert ? "#fbbf24" : "transparent"}
          nodeStrokeWidth={8}
          style={{ width: miniWidth, height: Math.round(miniWidth * 0.68) }}
          position="bottom-right"
          className="!m-4  bg-[#0b1018]/90 backdrop-blur-md border border-white/10 rounded-xl shadow-2xl overflow-hidden"
          zoomable
          pannable
        />
      </ReactFlow>
    </div>
  );
};
