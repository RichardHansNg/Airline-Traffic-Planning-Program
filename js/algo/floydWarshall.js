import { defaultWeightFn } from './graphHelpers.js';

export default function floydWarshall(params = {}) {
  const {
    vertices = [],
    edges = [],
    sourceId = null,
    targetId = null,
    weightFn = defaultWeightFn,
  } = params;

  const result = {
    method: 'Floyd–Warshall',
    sourceId,
    targetId,
    dist: {},
    next: {},
    status: 'success',
  };

  const ids = vertices.map((vertex) => vertex.id);
  for (const i of ids) {
    result.dist[i] = {};
    result.next[i] = {};
    for (const j of ids) {
      result.dist[i][j] = i === j ? 0 : Infinity;
      result.next[i][j] = null;
    }
  }

  for (const edge of edges) {
    const weight = Number(weightFn(edge));
    const safeWeight = Number.isFinite(weight) ? weight : defaultWeightFn(edge);
    if (safeWeight < result.dist[edge.from][edge.to]) {
      result.dist[edge.from][edge.to] = safeWeight;
      result.next[edge.from][edge.to] = edge.to;
    }
    if (safeWeight < result.dist[edge.to][edge.from]) {
      result.dist[edge.to][edge.from] = safeWeight;
      result.next[edge.to][edge.from] = edge.from;
    }
  }

  for (const k of ids) {
    for (const i of ids) {
      for (const j of ids) {
        const throughK = result.dist[i][k] + result.dist[k][j];
        if (throughK < result.dist[i][j]) {
          result.dist[i][j] = throughK;
          result.next[i][j] = result.next[i][k];
        }
      }
    }
  }

  return result;
}
