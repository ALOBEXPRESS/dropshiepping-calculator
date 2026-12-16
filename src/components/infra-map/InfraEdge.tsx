import React from 'react';
import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react';

export const InfraEdge = React.memo(function InfraEdge(props: EdgeProps) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
    style, markerEnd, data, label, selected, animated } = props;
  const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY,
    sourcePosition, targetPosition, curvature: 0.35 });
  return (
    <g>
      {label && <title>{label}</title>}
      <BaseEdge id={id} path={path} markerEnd={markerEnd} interactionWidth={16}
        className="cursor-pointer transition-[stroke-opacity,stroke-width]"
        style={{ ...style, strokeOpacity: selected || animated ? 1 : data?.isWarning ? 0.82 : 0.56 }} />
    </g>
  );
});
