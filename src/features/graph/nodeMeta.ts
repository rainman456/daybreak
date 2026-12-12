import type { NodeType } from '../../types';

export interface NodeTypeMeta {
  label: string;
  description: string;
  accentTextClass: string;
  hasTarget: boolean;
  hasSource: boolean;
}

export const NODE_TYPE_META: Record<NodeType, NodeTypeMeta> = {
  input: {
    label: 'Input',
    description: 'Text supplied before the workflow starts.',
    accentTextClass: 'text-harbor-muted',
    hasTarget: false,
    hasSource: true,
  },
  ai: {
    label: 'AI step',
    description: 'Transforms upstream text using the configured prompt.',
    accentTextClass: 'text-harbor-accent',
    hasTarget: true,
    hasSource: true,
  },
  join: {
    label: 'Join',
    description: 'Combines direct upstream outputs without calling a model.',
    accentTextClass: 'text-harbor-ink-soft',
    hasTarget: true,
    hasSource: true,
  },
  brief: {
    label: 'Brief',
    description: 'Final step producing segments linked to direct upstream nodes.',
    accentTextClass: 'text-harbor-accent-hover',
    hasTarget: true,
    hasSource: false,
  },
};
