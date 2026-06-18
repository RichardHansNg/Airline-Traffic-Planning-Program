import Route from './route.js';

export default class Network {
  constructor() {
    this.vertices = [];
    this.edges = [];
    this.selectedType = null;
    this.selectedId = null;
    this.nextVertexId = 1;
    this.nextEdgeId = 1;
    this.dragging = null;
    this.panning = null;
    this.canvasRect = null;
  }

  addVertex(vertex) {
    this.vertices.push(vertex);
    this.selectedType = 'vertex';
    this.selectedId = vertex.id;
    return vertex;
  }

  removeVertex(id) {
    this.vertices = this.vertices.filter((vertex) => vertex.id !== id);
    this.edges = this.edges.filter((edge) => edge.from !== id && edge.to !== id);
    if (this.selectedType === 'vertex' && this.selectedId === id) {
      this.selectedType = null;
      this.selectedId = null;
    }
  }

  addEdge(from, to, extras = {}) {
    if (this.getEdgeBetween(from, to)) return null;
    const route = new Route({
      id: this.nextEdgeId++,
      from,
      to,
      distance: extras.distance ?? 0,
      baseTime: extras.baseTime ?? 0,
      weather: extras.weather ?? {},
    });
    route.color = extras.color ?? '#94a3b8';
    this.edges.push(route);
    return route;
  }

  removeEdge(id) {
    this.edges = this.edges.filter((edge) => edge.id !== id);
    if (this.selectedType === 'edge' && this.selectedId === id) {
      this.selectedType = null;
      this.selectedId = null;
    }
  }

  getVertex(id) {
    return this.vertices.find((vertex) => vertex.id === id) ?? null;
  }

  getEdge(id) {
    return this.edges.find((edge) => edge.id === id) ?? null;
  }

  selectedVertex() {
    return this.selectedType === 'vertex' ? this.getVertex(this.selectedId) : null;
  }

  selectedEdge() {
    return this.selectedType === 'edge' ? this.getEdge(this.selectedId) : null;
  }

  getEdgeBetween(a, b) {
    return this.edges.find(
      (edge) =>
        (edge.from === a && edge.to === b) ||
        (edge.from === b && edge.to === a)
    ) ?? null;
  }

  syncEdges() {
    if (this.vertices.length < 2) return;

    for (let i = 0; i < this.vertices.length - 1; i += 1) {
      for (let j = i + 1; j < this.vertices.length; j += 1) {
        const from = this.vertices[i].id;
        const to = this.vertices[j].id;
        if (!this.getEdgeBetween(from, to)) {
          this.addEdge(from, to);
        }
      }
    }
  }
}
