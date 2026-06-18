import { buildAdjacency, reconstructPath, defaultWeightFn } from './graphHelpers.js';

class MinHeap {
  constructor() {
    this.nodes = [];
  }

  push(value, priority) {
    this.nodes.push({ value, priority });
    this.bubbleUp(this.nodes.length - 1);
  }

  pop() {
    if (this.isEmpty()) return null;
    const top = this.nodes[0];
    const last = this.nodes.pop();
    if (this.nodes.length > 0) {
      this.nodes[0] = last;
      this.sinkDown(0);
    }
    return top.value;
  }

  isEmpty() {
    return this.nodes.length === 0;
  }

  bubbleUp(index) {
    const element = this.nodes[index];
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      const parent = this.nodes[parentIndex];
      if (element.priority >= parent.priority) break;
      this.nodes[parentIndex] = element;
      this.nodes[index] = parent;
      index = parentIndex;
    }
  }

  sinkDown(index) {
    const length = this.nodes.length;
    const element = this.nodes[index];
    while (true) {
      const leftIndex = 2 * index + 1;
      const rightIndex = 2 * index + 2;
      let swap = null;

      if (leftIndex < length) {
        const left = this.nodes[leftIndex];
        if (left.priority < element.priority) {
          swap = leftIndex;
        }
      }

      if (rightIndex < length) {
        const right = this.nodes[rightIndex];
        const current = swap === null ? element : this.nodes[swap];
        if (right.priority < current.priority) {
          swap = rightIndex;
        }
      }

      if (swap === null) break;
      this.nodes[index] = this.nodes[swap];
      this.nodes[swap] = element;
      index = swap;
    }
  }
}

export default function dijkstra(params = {}) {
  const {
    vertices = [],
    edges = [],
    sourceId = null,
    targetId = null,
    weightFn = defaultWeightFn,
  } = params;

  const result = {
    method: 'Dijkstra',
    sourceId,
    targetId,
    path: [],
    status: 'error',
  };

  if (sourceId === null || targetId === null) {
    result.error = 'Source or target is not defined.';
    return result;
  }

  if (sourceId === targetId) {
    result.path = [sourceId];
    result.status = 'success';
    return result;
  }

  const adjacency = buildAdjacency(vertices, edges, weightFn);
  const distances = Object.fromEntries(vertices.map((vertex) => [vertex.id, Infinity]));
  const previous = Object.fromEntries(vertices.map((vertex) => [vertex.id, null]));
  const openSet = new MinHeap();

  distances[sourceId] = 0;
  openSet.push(sourceId, 0);

  while (!openSet.isEmpty()) {
    const currentId = openSet.pop();
    const currentDistance = distances[currentId];
    if (currentId === targetId) break;

    const neighbors = adjacency[currentId] || [];
    for (const neighbor of neighbors) {
      const altDistance = currentDistance + neighbor.weight;
      if (altDistance < distances[neighbor.to]) {
        distances[neighbor.to] = altDistance;
        previous[neighbor.to] = currentId;
        openSet.push(neighbor.to, altDistance);
      }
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
