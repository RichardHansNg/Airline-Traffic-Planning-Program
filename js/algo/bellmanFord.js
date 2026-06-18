import { defaultWeightFn, reconstructPath } from './graphHelpers.js';

export default function bellmanFord(params = {}) {
  const {
    vertices = [],
    edges = [],
    sourceId = null,
    targetId = null,
    weightFn = defaultWeightFn,
  } = params;

  const result = {
    method: 'Bellman–Ford',
    sourceId,
    targetId,
    path: [],
    status: 'error',
  };

  if (sourceId === null || targetId === null) {
    result.error = 'Source or target is not defined.';
    return result;
  }

  const distances = Object.fromEntries(vertices.map((vertex) => [vertex.id, Infinity]));
  const previous = Object.fromEntries(vertices.map((vertex) => [vertex.id, null]));
  const directedEdges = [];

  for (const edge of edges) {
    const weight = Number(weightFn(edge));
    const safeWeight = Number.isFinite(weight) ? weight : defaultWeightFn(edge);
    directedEdges.push({ from: edge.from, to: edge.to, weight: safeWeight });
    directedEdges.push({ from: edge.to, to: edge.from, weight: safeWeight });
  }

  distances[sourceId] = 0;

  for (let i = 1; i < vertices.length; i += 1) {
    let updated = false;
    for (const edge of directedEdges) {
      if (!Number.isFinite(distances[edge.from])) continue;
      const candidate = distances[edge.from] + edge.weight;
      if (candidate < distances[edge.to]) {
        distances[edge.to] = candidate;
        previous[edge.to] = edge.from;
        updated = true;
      }
    }
    if (!updated) break;
  }

  for (const edge of directedEdges) {
    if (!Number.isFinite(distances[edge.from])) continue;
    if (distances[edge.from] + edge.weight < distances[edge.to]) {
      result.status = 'negative-cycle';
      result.error = 'Negative-weight cycle detected in the graph.';
      return result;
    }
  }

  if (!Number.isFinite(distances[targetId])) {
    result.status = 'unreachable';
    result.error = 'Target is unreachable from the source.';
    return result;
  }

  result.path = reconstructPath(previous, targetId);
  result.status = 'success';
  result.distance = distances[targetId];
  return result;
}
