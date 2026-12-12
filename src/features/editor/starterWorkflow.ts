import type { Graph, Workflow } from '../../types';

export function createStarterGraph(): Graph {
  return {
    version: 1,
    nodes: [
      {
        id: 'in_1',
        type: 'input',
        position: { x: 64, y: 240 },
        data: {
          label: 'Source notes',
          text: 'Paste brief team updates, messages, or meeting notes here.',
        },
      },
      {
        id: 'ai_1',
        type: 'ai',
        position: { x: 364, y: 240 },
        data: {
          label: 'Extract key points',
          prompt: 'Summarize the most important points and open questions from the input text.',
          maxTokens: 300,
        },
      },
      {
        id: 'brief',
        type: 'brief',
        position: { x: 664, y: 240 },
        data: {
          label: 'Brief',
          prompt: 'Write a concise list of takeaways grounded in the upstream summary.',
          maxTokens: 400,
        },
      },
    ],
    edges: [
      { id: 'e_in_1__ai_1', source: 'in_1', target: 'ai_1' },
      { id: 'e_ai_1__brief', source: 'ai_1', target: 'brief' },
    ],
  };
}

export function createStarterWorkflow(): Workflow {
  const now = new Date().toISOString();
  const graph = createStarterGraph();
  return {
    id: 'new',
    slug: null,
    name: 'Untitled workflow',
    description: '',
    isTemplate: false,
    nodeCount: graph.nodes.length,
    createdAt: now,
    updatedAt: now,
    graph,
  };
}
