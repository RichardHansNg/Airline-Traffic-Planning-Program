export function defaultWeightFn(edge) {
  return Number(edge?.distance) || 1;
}

export function buildAdjacency(vertices, edges, weightFn = defaultWeightFn) {
  const adjacency = {};
  for (const vertex of vertices) {
    adjacency[vertex.id] = [];
  }

  for (const edge of edges) {
    const weight = Number(weightFn(edge));
    const safeWeight = Number.isFinite(weight) ? weight : defaultWeightFn(edge);
    if (adjacency[edge.from]) {
      adjacency[edge.from].push({ to: edge.to, weight: safeWeight, edge });
    }
    if (adjacency[edge.to]) {
      adjacency[edge.to].push({ to: edge.from, weight: safeWeight, edge });
    }
  }

  return adjacency;
}

export function createVertexMap(vertices) {
  return vertices.reduce((map, vertex) => {
    map[vertex.id] = vertex;
    return map;
  }, {});
}

export function reconstructPath(prev, targetId) {
  const path = [];
  let current = targetId;
  while (current !== undefined && current !== null) {
    path.unshift(current);
    current = prev[current];
  }
  return path;
}

export function euclideanDistance(a, b) {
  if (!a || !b || typeof a.x !== 'number' || typeof a.y !== 'number') {
    return 0;
  }
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function computeMinWeightPerDistance(edges, weightFn = defaultWeightFn) {
  let minRatio = Infinity;
  for (const edge of edges) {
    const distance = Number(edge.distance) || 0;
    if (distance <= 0) continue;
    const weight = Number(weightFn(edge));
    if (!Number.isFinite(weight) || weight < 0) continue;
    minRatio = Math.min(minRatio, weight / distance);
  }
  if (!Number.isFinite(minRatio)) return 0;
  return minRatio;
}
