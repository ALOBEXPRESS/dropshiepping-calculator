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
  const { fitView, setViewport } = useReactFlow();
  const miniWidth = useStore(state => Math.max(96, Math.min(220, Math.round(state.width * 0.32))));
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
        edges={edges}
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
