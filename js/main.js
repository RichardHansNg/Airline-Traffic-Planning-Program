import Airport from './entity/airport.js';
import Route from './entity/route.js';
import Aircraft from './entity/aircraft.js';
import WeatherSystem from './entity/weather.js';
import Network from './entity/network.js';
import dijkstra from './algo/dijkstra.js';
import bellmanFord from './algo/bellmanFord.js';
import floydWarshall from './algo/floydWarshall.js';
import aStar from './algo/aStar.js';
import { escapeHtml, clamp } from './utils/dom.js';

const canvas = document.getElementById('canvas');
const viewport = document.getElementById('viewport');
const nodesLayer = document.getElementById('nodesLayer');
const edgesLayer = document.getElementById('edgesLayer');
const addVertexBtn = document.getElementById('addVertexBtn');
const airportModeBtn = document.getElementById('airportModeBtn');
const routeModeBtn = document.getElementById('routeModeBtn');
const flightPlanModeBtn = document.getElementById('flightPlanModeBtn');
const aircraftModeBtn = document.getElementById('aircraftModeBtn');
const simulationModeBtn = document.getElementById('simulationModeBtn');
const inspector = document.getElementById('inspector');
const inspectorEmpty = document.getElementById('inspectorEmpty');

const network = new Network();
const aircraft = new Aircraft({ id: 1 });
aircraft.updateActualFCR();
const routes = [];
const weatherSystem = new WeatherSystem(canvas, 'weatherLayer');

let currentMode = 'Airport';
const flightPlan = {
  departure: null,
  plannedStops: [],
  destination: null,
  assigning: false,
};

const simulationState = {
  goal: 'Shortest Path (distance)',
  method: 'Dijkstra',
  airportRandomSeed: '',
  planningRandomSeed: '',
  result: 'No result yet.',
};

const simulationGoals = [
  'Shortest Path (distance)',
  'Least Time Path',
  'Lowest Fuel Consumption',
  'Lowest Operating Cost',
  'Best Health Preservation',
  'Minimum Spanning Tree',
  'Longest DAG Path',
  'Metric TSP Approximation',
];

const simulationMethods = [
  'Dijkstra',
  'Bellman–Ford',
  'Floyd–Warshall',
  'A*',
];

const simulationMethodMap = {
  'Dijkstra': dijkstra,
  'Bellman–Ford': bellmanFord,
  'Floyd–Warshall': floydWarshall,
  'A*': aStar,
};

const viewportState = {
  x: 0,
  y: 0,
  scale: 1,
  minScale: 0.05,
  maxScale: 10,
  offsetX: 0,
  offsetY: 0,
};

function recenterCoordinateSystem() {
  if (network.vertices.length === 0) return;
  
  const bounds = getGraphBounds();
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  
  if (Math.abs(centerX) > 50000 || Math.abs(centerY) > 50000) {
    const deltaX = Math.round(centerX);
    const deltaY = Math.round(centerY);
    
    for (const v of network.vertices) {
      v.x -= deltaX;
      v.y -= deltaY;
    }
    
    viewportState.offsetX += deltaX;
    viewportState.offsetY += deltaY;
  }
}

function getGraphBounds() {
  if (network.vertices.length === 0) {
    return { minX: 0, minY: 0, maxX: 10000, maxY: 10000 };
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const v of network.vertices) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    maxX = Math.max(maxX, v.x);
    maxY = Math.max(maxY, v.y);
  }
  return { minX, minY, maxX, maxY };
}

function getWorldSize() {
  const bounds = getGraphBounds();
  const padding = 2000;
  return {
    minX: bounds.minX - padding,
    minY: bounds.minY - padding,
    maxX: bounds.maxX + padding,
    maxY: bounds.maxY + padding,
    width: (bounds.maxX - bounds.minX) + padding * 2,
    height: (bounds.maxY - bounds.minY) + padding * 2,
  };
}

function defaultVertexPosition() {
  const bounds = getGraphBounds();
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  const spread = Math.max(5000, (bounds.maxX - bounds.minX) / 2 + 3000);
  return {
    x: centerX + (Math.random() - 0.5) * spread,
    y: centerY + (Math.random() - 0.5) * spread,
  };
}

function autoFitGraph() {
  recenterCoordinateSystem();
  
  if (network.vertices.length === 0) return;
  const bounds = getGraphBounds();
  const rect = canvas.getBoundingClientRect();
  const padding = 200;
  
  const graphWidth = bounds.maxX - bounds.minX + padding * 2;
  const graphHeight = bounds.maxY - bounds.minY + padding * 2;
  const scaleX = rect.width / graphWidth;
  const scaleY = rect.height / graphHeight;
  const fitScale = Math.min(scaleX, scaleY);
  
  viewportState.scale = clamp(fitScale, viewportState.minScale, viewportState.maxScale);
  viewportState.x = rect.width / 2 - ((bounds.minX + bounds.maxX) / 2) * viewportState.scale;
  viewportState.y = rect.height / 2 - ((bounds.minY + bounds.maxY) / 2) * viewportState.scale;
  
  applyViewportTransform();
}

function applyViewportTransform() {
  viewport.style.transform = `translate(${viewportState.x}px, ${viewportState.y}px) scale(${viewportState.scale})`;
}

function screenToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - viewportState.x) / viewportState.scale,
    y: (clientY - rect.top - viewportState.y) / viewportState.scale,
    rect,
  };
}

function createVertex(x, y) {
  const id = network.nextVertexId++;
  const vertex = Airport.create(id, x, y);
  network.addVertex(vertex);
  network.syncEdges();
  render();
}

function setMode(mode) {
  currentMode = mode;
  flightPlan.assigning = false;
  airportModeBtn.classList.toggle('active', mode === 'Airport');
  routeModeBtn.classList.toggle('active', mode === 'Flight Route');
  flightPlanModeBtn.classList.toggle('active', mode === 'Flight Plan');
  aircraftModeBtn.classList.toggle('active', mode === 'Aircraft');
  simulationModeBtn.classList.toggle('active', mode === 'Simulation');

  if (mode === 'Airport' && network.selectedType === 'edge') {
    clearSelection();
  }
  if (mode === 'Flight Route' && network.selectedType === 'vertex') {
    clearSelection();
  }
  if (mode === 'Flight Plan') {
    clearSelection();
  }
  if (mode === 'Aircraft') {
    clearSelection();
  }
  if (mode === 'Simulation') {
    clearSelection();
  }
  render();
}

function selectVertex(id) {
  network.selectedType = 'vertex';
  network.selectedId = id;
  render();
}

function selectEdge(id) {
  network.selectedType = 'edge';
  network.selectedId = id;
  render();
}

function clearSelection() {
  network.selectedType = null;
  network.selectedId = null;
  renderInspector();
  renderNodes();
  renderEdges();
}

function deleteSelected() {
  if (network.selectedId === null) return;
  if (network.selectedType === 'vertex') {
    network.removeVertex(network.selectedId);
  }
  clearSelection();
  render();
}

function setPropertyByPath(object, path, value) {
  const keys = path.split('.');
  let current = object;
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    if (i === keys.length - 1) {
      current[key] = value;
    } else {
      if (current[key] === undefined) current[key] = {};
      current = current[key];
    }
  }
}

function updateEntity(id, key, value) {
  if (currentMode === 'Aircraft') {
    const aircraftNumericFields = new Set([
      'maxHealth', 'currentHealth', 'decayingRate', 'maximumFuelWeight',
      'remainingFuelWeight', 'emptyAircraftWeight', 'airlineCrewWeight', 'passengerWeight',
      'airlineEquipmentWeight', 'passengerCargoWeight', 'basicFCR', 'requiredRunwayLength',
      'averageCruisingSpeed',
    ]);
    aircraft[key] = aircraftNumericFields.has(key) ? Number(value) : value;
    aircraft.updateActualFCR();
    if (typeof updateAircraftInspectorFields === 'function') updateAircraftInspectorFields();
    return;
  }

  if (network.selectedType === 'vertex') {
    const vertex = network.getVertex(id);
    if (!vertex) return;

    const numericFields = new Set([
      'x', 'y', 'fuelingCost', 'fuelingEfficiencyLevel', 'maintenanceCompetencyLevel', 'maintenanceEfficiencyLevel',
      'maintenanceCost', 'airTrafficDensity',
      'airstripLength', 'airlineServiceCustomerWeight', 'airlineServiceCargoKg',
    ]);

    if (key === 'plannedStop') {
      vertex.plannedStop = value === 'True';
      renderInspector();
    } else {
      vertex[key] = numericFields.has(key) ? Number(value) : value;
    }

    if (key === 'x' || key === 'y') {
      renderNodes();
      renderEdges();
    } else if (key !== 'plannedStop') {
      renderNodes();
    }
    return;
  }

  if (network.selectedType === 'edge') {
    const edge = network.getEdge(id);
    if (!edge) return;

    const numericFields = new Set([
      'distance', 'baseTime',
      'weather.averageAtmosphericWeather.precipitation.severityLevel',
      'weather.averageAtmosphericWeather.lightning.severityLevel',
      'weather.averageAtmosphericWeather.hail.severityLevel',
      'weather.averageWindCondition.speed',
    ]);

    if (key === 'color') {
      edge.color = value;
      renderEdges();
    } else if (key === 'weather.averageWindCondition.type') {
      edge.weather.averageWindCondition.type = value;
    } else {
      const normalizedValue = numericFields.has(key) ? Number(value) : value;
      setPropertyByPath(edge, key, normalizedValue);
    }

    const from = network.getVertex(edge.from);
    const to = network.getVertex(edge.to);
    if (typeof edge.computeActualTime === 'function') {
      edge.computeActualTime(from, to);
    }

    if (key !== 'color') {
      renderEdges();
    }
  }
}

function field(label, key, value, type = 'text', options = null, attrs = '') {
  const id = `field-${key}`;
  if (options) {
    return `
      <div class="field">
        <label for="${id}">${label}</label>
        <select id="${id}" data-key="${key}" ${attrs}>
          ${options.map((opt) => `<option value="${escapeHtml(opt)}" ${opt === value ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
        </select>
      </div>`;
  }

  const step = type === 'number' ? 'step="any"' : '';
  const inputType = key === 'notes' ? 'textarea' : type;
  if (inputType === 'textarea') {
    return `
      <div class="field">
        <label for="${id}">${label}</label>
        <textarea id="${id}" data-key="${key}" ${attrs}>${escapeHtml(value)}</textarea>
      </div>`;
  }

  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <input id="${id}" data-key="${key}" type="${type}" value="${escapeHtml(value)}" ${step} ${attrs} />
    </div>`;
}

function updateAircraftInspectorFields() {
  const amiEl = document.getElementById('aircraft_ami');
  if (amiEl) amiEl.value = `${aircraft.aircraftMechanicalIntegrity}%`;
  const statusEl = document.getElementById('aircraft_status');
  if (statusEl) {
    statusEl.value = aircraft.isGrounded ? 'GROUNDED (AMI < 76%)' : 'Airworthy';
    statusEl.style.color = aircraft.isGrounded ? '#dc2626' : '#16a34a';
  }
  const totalWeightEl = document.getElementById('aircraft_totalWeight');
  if (totalWeightEl) totalWeightEl.value = `${aircraft.totalWeight.toFixed(0)} kg`;
  const totalHumanEl = document.getElementById('aircraft_totalHumanWeight');
  if (totalHumanEl) totalHumanEl.value = `${aircraft.totalHumanWeight.toFixed(0)} kg`;
  const totalCargoEl = document.getElementById('aircraft_totalCargoWeight');
  if (totalCargoEl) totalCargoEl.value = `${aircraft.totalCargoWeight.toFixed(0)} kg`;
  const actualFCREl = document.getElementById('aircraft_actualFCR');
  if (actualFCREl) actualFCREl.value = `${aircraft.actualFCR.toFixed(3)} kg/km`;
}

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function seededRandom(seed) {
  const seedFn = xmur3(String(seed || ''));
  let value = seedFn();
  return function () {
    value = Math.imul(value + 0x6D2B79F5, 0xB8D1AF1B) >>> 0;
    let t = value;
    t ^= t >>> 15;
    t = Math.imul(t | 1, 0xB5297A4D);
    t ^= t + Math.imul(t ^ (t >>> 7), 0x68E31DA4);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicSeed(seed) {
  const str = String(seed ?? '').trim();
  return str || String(Date.now());
}

function randomizeAirports(seed) {
  const seedValue = deterministicSeed(seed);
  const rand = seededRandom(seedValue);
  for (const airport of network.vertices) {
    airport.fuelingCost = Number((3 + rand() * 7).toFixed(2));
    airport.fuelingEfficiencyLevel = Math.floor(rand() * 10) + 1;
    airport.maintenanceCompetencyLevel = Math.floor(rand() * 10) + 1;
    airport.maintenanceEfficiencyLevel = Math.floor(rand() * 10) + 1;
    airport.maintenanceCost = Math.floor(800 + rand() * 2200);
    airport.airTrafficDensity = Math.floor(rand() * 10) + 1;
    airport.airportCapacityLevel = Math.floor(rand() * 10) + 1;
    airport.airstripLength = Math.floor(1500 + rand() * 2500);
    airport.plannedStop = rand() > 0.5;
    airport.plannedFueling = rand() > 0.5;
    airport.plannedQuickMaintenance = rand() > 0.5;
    airport.airlineServiceCustomerWeight = Math.floor((rand() - 0.5) * 2400);
    airport.airlineServiceCargoKg = Math.floor((rand() - 0.5) * 3600);
    airport.notes = `Randomized airport data (seed: ${seedValue})`;
  }
  simulationState.airportRandomSeed = seedValue;
  render();
}

function randomizeFlightPlan(seed) {
  const seedValue = deterministicSeed(seed);
  const rand = seededRandom(seedValue);
  const airports = [...network.vertices];
  if (airports.length < 2) return;

  airports.forEach((airport) => {
    airport.plannedStop = false;
    airport.plannedFueling = false;
    airport.plannedQuickMaintenance = false;
    airport.airlineServiceCustomerWeight = 0;
    airport.airlineServiceCargoKg = 0;
  });

  const shuffled = airports.slice().sort(() => rand() - 0.5);
  const departure = shuffled[0];
  const destination = shuffled[1];
  const stopCount = Math.min(Math.max(0, Math.floor(rand() * (airports.length - 2))), 3);
  const stops = shuffled.slice(2, 2 + stopCount);

  flightPlan.departure = departure.id;
  flightPlan.destination = destination.id;

  for (const stop of stops) {
    stop.plannedStop = true;
    stop.plannedFueling = rand() > 0.5;
    stop.plannedQuickMaintenance = rand() > 0.5;
    stop.airlineServiceCustomerWeight = Math.floor((rand() - 0.5) * 2400);
    stop.airlineServiceCargoKg = Math.floor((rand() - 0.5) * 3600);
  }

  simulationState.planningRandomSeed = seedValue;
  render();
}

function cloneAircraft(aircraftModel) {
  const clone = Object.create(Object.getPrototypeOf(aircraftModel));
  return Object.assign(clone, aircraftModel);
}

function getFlightPlanEndpoints() {
  const sourceId = Number.isFinite(flightPlan.departure) ? flightPlan.departure : null;
  const targetId = Number.isFinite(flightPlan.destination) ? flightPlan.destination : null;
  return {
    sourceId,
    targetId,
    source: network.getVertex(sourceId),
    target: network.getVertex(targetId),
  };
}

function createSimulationWeightFn(goal) {
  const aircraftClone = cloneAircraft(aircraft);
  return (edge) => {
    const distance = Number(edge.distance) || 1;
    const actualTime = Number(edge.actualTime || edge.baseTime) || distance;

    if (goal === 'Least Time Path') {
      return actualTime;
    }

    if (goal === 'Lowest Fuel Consumption') {
      aircraftClone.updateActualFCR(edge);
      return distance * aircraftClone.actualFCR;
    }

    if (goal === 'Best Health Preservation') {
      const lightningSeverity = edge?.weather?.averageAtmosphericWeather?.lightning?.severityLevel ?? 0;
      const hailSeverity = edge?.weather?.averageAtmosphericWeather?.hail?.severityLevel ?? 0;
      return aircraftClone.decayingRate + lightningSeverity * 0.4 + hailSeverity * 0.3;
    }

    if (goal === 'Lowest Operating Cost') {
      const origin = network.getVertex(edge.from);
      const fuelCost = Number(origin?.fuelingCost) || 4.5;
      aircraftClone.updateActualFCR(edge);
      return distance * aircraftClone.actualFCR * fuelCost;
    }

    return distance;
  };
}

function getRequiredPlannedStopIds(sourceId, targetId) {
  return network.vertices
    .filter((vertex) => vertex.plannedStop && vertex.id !== sourceId && vertex.id !== targetId)
    .map((vertex) => vertex.id);
}

function reconstructFloydWarshallPath(next, sourceId, targetId) {
  if (!next || !next[sourceId] || next[sourceId][targetId] === undefined || next[sourceId][targetId] === null) {
    return [];
  }

  const path = [sourceId];
  let current = sourceId;
  while (current !== targetId) {
    current = next[current][targetId];
    if (current === undefined || current === null) return [];
    path.push(current);
  }
  return path;
}

function computePathWeight(path, edges, weightFn) {
  let total = 0;
  for (let i = 0; i < path.length - 1; i += 1) {
    const edge = edges.find((e) =>
      (e.from === path[i] && e.to === path[i + 1]) ||
      (e.to === path[i] && e.from === path[i + 1])
    );
    if (!edge) return Infinity;
    total += typeof weightFn === 'function' ? Number(weightFn(edge)) || 1 : Number(edge.distance) || 1;
  }
  return total;
}

function computePathWithMethod(sourceId, targetId, params, method) {
  const result = method({ ...params, sourceId, targetId });
  if (Array.isArray(result.path)) {
    return result.path;
  }
  if (result.method === 'Floyd–Warshall' && result.next) {
    return reconstructFloydWarshallPath(result.next, sourceId, targetId);
  }
  return null;
}

function getPermutations(array) {
  if (array.length === 0) return [[]];
  const results = [];
  for (let i = 0; i < array.length; i += 1) {
    const current = array[i];
    const remaining = [...array.slice(0, i), ...array.slice(i + 1)];
    for (const permutation of getPermutations(remaining)) {
      results.push([current, ...permutation]);
    }
  }
  return results;
}

function mergePathSegments(segments) {
  const fullPath = [];
  for (const segment of segments) {
    if (fullPath.length > 0 && fullPath[fullPath.length - 1] === segment[0]) {
      fullPath.pop();
    }
    fullPath.push(...segment);
  }
  return fullPath;
}

function buildPathThroughRequiredStops(sourceId, targetId, stopIds, params, method) {
  if (!stopIds.length) return null;

  const permutations = getPermutations(stopIds);
  let bestPath = null;
  let bestCost = Infinity;
  const cache = new Map();

  const getCachedSegment = (from, to) => {
    const key = `${from}->${to}`;
    if (cache.has(key)) return cache.get(key);
    const path = computePathWithMethod(from, to, params, method);
    cache.set(key, path && path.length > 0 ? path : null);
    return cache.get(key);
  };

  for (const order of permutations) {
    let current = sourceId;
    const segments = [];
    let valid = true;
    let totalCost = 0;

    for (const stopId of order) {
      const segment = getCachedSegment(current, stopId);
      if (!segment) {
        valid = false;
        break;
      }
      segments.push(segment);
      totalCost += computePathWeight(segment, params.edges, params.weightFn);
      current = stopId;
    }

    if (!valid) continue;

    const lastSegment = getCachedSegment(current, targetId);
    if (!lastSegment) continue;

    segments.push(lastSegment);
    totalCost += computePathWeight(lastSegment, params.edges, params.weightFn);
    const fullPath = mergePathSegments(segments);

    if (fullPath.length > 0 && totalCost < bestCost) {
      bestCost = totalCost;
      bestPath = fullPath;
    }
  }

  return bestPath;
}

function buildPathEdges(path, edges) {
  const pathEdges = [];
  for (let i = 0; i < path.length - 1; i += 1) {
    const edge = edges.find((e) =>
      (e.from === path[i] && e.to === path[i + 1]) ||
      (e.to === path[i] && e.from === path[i + 1])
    );
    if (!edge) return null;
    pathEdges.push(edge);
  }
  return pathEdges;
}

function findReachableAirports(fromId, fuelRemaining, graph, excludeIds = []) {
  const from = network.getVertex(fromId);
  if (!from) return [];

  const reachable = [];
  for (const airport of graph.vertices) {
    if (airport.id === fromId || excludeIds.includes(airport.id)) continue;

    const edge = graph.edges.find((e) =>
      (e.from === fromId && e.to === airport.id) ||
      (e.to === fromId && e.from === airport.id)
    );
    if (!edge) continue;

    const distance = Number(edge.distance) || 0;
    if (distance <= fuelRemaining) {
      reachable.push({ airport, edge, distance });
    }
  }
  return reachable;
}

function selectEmergencyAirport(reachable, needsFuel, needsMaintenance) {
  if (reachable.length === 0) return null;

  let candidates = reachable;
  if (needsFuel) {
    candidates = candidates.filter((r) => r.airport.plannedFueling);
  }
  if (needsMaintenance) {
    candidates = candidates.filter((r) => r.airport.plannedQuickMaintenance);
  }
  if (candidates.length === 0) return null;

  // Pick nearest that meets emergency requirement
  // If multiple are at similar distance, prefer cheaper
  const sorted = candidates.slice().sort((a, b) => {
    const distDiff = a.distance - b.distance;
    if (Math.abs(distDiff) > 10) return distDiff; // Prioritize distance
    // If distances are similar, prefer cheaper fuel
    const costA = Number(a.airport.fuelingCost) || 4.5;
    const costB = Number(b.airport.fuelingCost) || 4.5;
    return costA - costB;
  });

  return sorted[0];
}

function calculateEmergencyStopCost(airport, aircraftClone, needsFuel, needsMaintenance) {
  let delayMinutes = 0;
  if (needsFuel) {
    delayMinutes += airport.estimatedFuelingMinutes;
  }
  if (needsMaintenance) {
    delayMinutes += airport.estimatedTurnaroundMinutes;
  }
  return delayMinutes;
}

function simulatePathMetrics(path, graph) {
  let currentPath = [...path];
  const aircraftClone = cloneAircraft(aircraft);
  const initialHealth = aircraftClone.currentHealth;
  let totalDistance = 0;
  let totalTime = 0;
  let totalFuel = 0;
  let totalCost = 0;
  let totalMaintenanceCost = 0;

  // Simulate flight segment by segment
  let i = 0;
  while (i < currentPath.length - 1) {
    const fromId = currentPath[i];
    const toId = currentPath[i + 1];
    
    const edge = graph.edges.find((e) =>
      (e.from === fromId && e.to === toId) ||
      (e.to === fromId && e.from === toId)
    );
    if (!edge) return null;

    const from = network.getVertex(fromId);
    const to = network.getVertex(toId);
    if (typeof edge.computeActualTime === 'function') {
      edge.computeActualTime(from, to);
    }

    // Fly this segment
    const distance = Number(edge.distance) || 0;
    const actualTime = Number(edge.actualTime || edge.baseTime) || 0;
    totalDistance += distance;
    totalTime += actualTime;

    aircraftClone.updateActualFCR(edge);
    const fuelKg = distance * aircraftClone.actualFCR;
    totalFuel += fuelKg;
    totalCost += fuelKg * (Number(from?.fuelingCost) || 4.5);

    aircraftClone.remainingFuelWeight = Math.max(0, aircraftClone.remainingFuelWeight - fuelKg);
    aircraftClone.updateHealthAfterFlight(edge);

    // Check for emergency conditions after landing
    const fuelPercent = (aircraftClone.remainingFuelWeight / aircraftClone.maximumFuelWeight) * 100;
    const hpPercent = (aircraftClone.currentHealth / aircraftClone.totalHealth) * 100;
    const needsFuel = fuelPercent < 30;
    const needsMaintenance = hpPercent < 80 && hpPercent > 0;

    if ((needsFuel || needsMaintenance) && i < currentPath.length - 2) {
      const reachable = findReachableAirports(
        toId,
        aircraftClone.remainingFuelWeight,
        graph,
        [currentPath[0]]
      );

      let emergency = selectEmergencyAirport(reachable, needsFuel, needsMaintenance);
      if (!emergency && reachable.length > 0) {
        emergency = reachable[0];
      }

      if (emergency) {
        const emergencyAirport = emergency.airport;
        const detourEdge = emergency.edge;

        // Calculate detour cost
        const detourDistance = Number(detourEdge.distance) || 0;
        const detourTime = Number(detourEdge.actualTime || detourEdge.baseTime) || 0;
        totalDistance += detourDistance;
        totalTime += detourTime;

        aircraftClone.updateActualFCR(detourEdge);
        const detourFuel = detourDistance * aircraftClone.actualFCR;
        totalFuel += detourFuel;
        totalCost += detourFuel * (Number(to?.fuelingCost) || 4.5);

        aircraftClone.remainingFuelWeight = Math.max(0, aircraftClone.remainingFuelWeight - detourFuel);

        // Apply emergency service delays
        const emergencyDelayMinutes = calculateEmergencyStopCost(emergencyAirport, aircraftClone, needsFuel, needsMaintenance);
        totalTime += emergencyDelayMinutes;

        // Refuel and/or repair
        if (needsFuel) {
          aircraftClone.remainingFuelWeight = aircraftClone.maximumFuelWeight;
          totalCost += (Number(emergencyAirport.fuelingCost) || 4.5) * aircraftClone.maximumFuelWeight;
        }
        if (needsMaintenance) {
          const recoveryPercent = emergencyAirport.maintenanceRecoveryRate / 100;
          const recoveredHealth = recoveryPercent * emergencyAirport.maintenanceCompetencyLevel * 5;
          aircraftClone.currentHealth = Math.min(aircraftClone.totalHealth, aircraftClone.currentHealth + recoveredHealth);
          totalMaintenanceCost += Number(emergencyAirport.maintenanceCost) || 0;
          totalCost += Number(emergencyAirport.maintenanceCost) || 0;
        }

        // Inject emergency airport into path
        currentPath.splice(i + 1, 0, emergencyAirport.id);
        // Next iteration will go from emergency airport to original next destination
      }
    }

    i += 1;
  }

  // Apply weight transfers at planned stops
  const stops = currentPath.map((id) => network.getVertex(id)).filter(Boolean);
  for (const airport of stops) {
    if (airport.plannedStop) {
      const customerDelta = Number(airport.airlineServiceCustomerWeight) || 0;
      const cargoDelta = Number(airport.airlineServiceCargoKg) || 0;
      
      aircraftClone.passengerWeight = Math.max(0, aircraftClone.passengerWeight + customerDelta);
      aircraftClone.passengerCargoWeight = Math.max(0, aircraftClone.passengerCargoWeight + cargoDelta);
    }
    
    if (airport.plannedQuickMaintenance) {
      totalMaintenanceCost += Number(airport.maintenanceCost) || 0;
    }
    if (airport.plannedFueling) {
      totalCost += (Number(airport.fuelingCost) || 4.5) * (aircraft.remainingFuelWeight || 0);
    }
  }

  const remainingHealth = Number(aircraftClone.currentHealth.toFixed(2));
  return {
    flightPlanPath: currentPath,
    flightPlanStops: stops.map((airport) => airport.name),
    totalDistance: Number(totalDistance.toFixed(2)),
    totalTime: Number(totalTime.toFixed(2)),
    totalFuelKg: Number(totalFuel.toFixed(2)),
    totalOperatingCostUSD: Number((totalCost + totalMaintenanceCost).toFixed(2)),
    totalMaintenanceCostUSD: Number(totalMaintenanceCost.toFixed(2)),
    remainingHealth,
    healthLoss: Number((initialHealth - remainingHealth).toFixed(2)),
  };
}

function extractTraversalPath(result, sourceId, targetId) {
  if (Array.isArray(result.path) && result.path.length > 0) return result.path;
  if (result.method === 'Floyd–Warshall' && result.next) return reconstructFloydWarshallPath(result.next, sourceId, targetId);
  if (Array.isArray(result.tour) && result.tour.length > 0) return result.tour;
  return null;
}

function formatRouteString(route) {
  if (!Array.isArray(route) || route.length === 0) return 'N/A';
  return route.map((id) => network.getVertex(id)?.name || id).join(' → ');
}

function formatCurrency(value) {
  return `$${Number(value ?? 0).toFixed(2)}`;
}

function escapeCsvValue(value) {
  const text = String(value ?? '');
  if (text.includes('"') || text.includes(',') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function parseCsvLine(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else if (ch === '"') {
      inQuotes = true;
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function buildSimulationNote(result, metrics) {
  if (result.error) return String(result.error);
  if (result.status === 'unreachable') {
    const traversed = Array.isArray(result.traversed) && result.traversed.length > 0
      ? result.traversed.join(' → ')
      : 'none';
    const lastVisited = result.lastVisited ?? 'N/A';
    return `Unreachable route. Last visited vertex: ${lastVisited}. Traversed: ${traversed}.`;
  }
  return metrics ? '' : 'No traversable route or not applicable';
}

function graphToCsv(graph) {
  const vertexHeader = [
    'type', 'id', 'name', 'x', 'y', 'fuelingCost', 'fuelingEfficiencyLevel',
    'maintenanceCompetencyLevel', 'maintenanceEfficiencyLevel', 'maintenanceCost',
    'airTrafficDensity', 'trafficDemand', 'airportCapacityLevel', 'airstripLength',
    'plannedStop', 'plannedFueling', 'plannedQuickMaintenance',
    'airlineServiceCustomerWeight', 'airlineServiceCargoKg', 'notes'
  ];
  const edgeHeader = [
    'type', 'id', 'from', 'to', 'distance', 'baseTime', 'actualTime', 'color', 'weather'
  ];

  const rows = [];
  rows.push(vertexHeader.map(escapeCsvValue).join(','));
  for (const airport of graph.vertices) {
    rows.push([
      'vertex',
      airport.id,
      airport.name,
      airport.x,
      airport.y,
      airport.fuelingCost,
      airport.fuelingEfficiencyLevel,
      airport.maintenanceCompetencyLevel,
      airport.maintenanceEfficiencyLevel,
      airport.maintenanceCost,
      airport.airTrafficDensity,
      airport.trafficDemand,
      airport.airportCapacityLevel,
      airport.airstripLength,
      airport.plannedStop,
      airport.plannedFueling,
      airport.plannedQuickMaintenance,
      airport.airlineServiceCustomerWeight,
      airport.airlineServiceCargoKg,
      airport.notes,
    ].map(escapeCsvValue).join(','));
  }
  rows.push('');
  rows.push(edgeHeader.map(escapeCsvValue).join(','));
  for (const edge of graph.edges) {
    rows.push([
      'edge',
      edge.id,
      edge.from,
      edge.to,
      edge.distance,
      edge.baseTime,
      edge.actualTime,
      edge.color || '',
      JSON.stringify(edge.weather || {}),
    ].map(escapeCsvValue).join(','));
  }
  return rows.join('\n');
}

function downloadGraphCSV() {
  const graph = { vertices: network.vertices, edges: network.edges };
  const csv = graphToCsv(graph);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `graph-${Date.now()}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function parseGraphCsv(csvText) {
  const lines = csvText.replace(/\r/g, '').split('\n');
  let section = 'vertices';
  let vertexHeaders = [];
  let edgeHeaders = [];
  const vertices = [];
  const edges = [];

  for (let line of lines) {
    line = line.trim();
    if (!line) {
      if (section === 'vertices' && vertexHeaders.length > 0) section = 'edges';
      continue;
    }
    const cells = parseCsvLine(line);
    if (cells.length === 0) continue;
    if (cells[0] === 'type') {
      if (cells.includes('name') && cells.includes('x')) {
        vertexHeaders = cells;
        section = 'vertices';
      } else if (cells.includes('from') && cells.includes('to')) {
        edgeHeaders = cells;
        section = 'edges';
      }
      continue;
    }
    if (section === 'vertices') {
      const row = Object.fromEntries(cells.map((value, index) => [vertexHeaders[index], value]));
      vertices.push({
        id: Number(row.id),
        name: row.name,
        x: Number(row.x),
        y: Number(row.y),
        fuelingCost: Number(row.fuelingCost),
        fuelingEfficiencyLevel: Number(row.fuelingEfficiencyLevel),
        maintenanceCompetencyLevel: Number(row.maintenanceCompetencyLevel),
        maintenanceEfficiencyLevel: Number(row.maintenanceEfficiencyLevel),
        maintenanceCost: Number(row.maintenanceCost),
        airTrafficDensity: Number(row.airTrafficDensity),
        trafficDemand: Number(row.trafficDemand),
        airportCapacityLevel: Number(row.airportCapacityLevel),
        airstripLength: Number(row.airstripLength),
        plannedStop: row.plannedStop === 'true' || row.plannedStop === 'True',
        plannedFueling: row.plannedFueling === 'true' || row.plannedFueling === 'True',
        plannedQuickMaintenance: row.plannedQuickMaintenance === 'true' || row.plannedQuickMaintenance === 'True',
        airlineServiceCustomerWeight: Number(row.airlineServiceCustomerWeight),
        airlineServiceCargoKg: Number(row.airlineServiceCargoKg),
        notes: row.notes,
      });
    } else if (section === 'edges') {
      const row = Object.fromEntries(cells.map((value, index) => [edgeHeaders[index], value]));
      let weather = {};
      try {
        weather = JSON.parse(row.weather || '{}');
      } catch (e) {
        weather = {};
      }
      edges.push({
        id: Number(row.id),
        from: Number(row.from),
        to: Number(row.to),
        distance: Number(row.distance),
        baseTime: Number(row.baseTime),
        actualTime: Number(row.actualTime),
        color: row.color || '#94a3b8',
        weather,
      });
    }
  }
  return { vertices, edges };
}

function loadGraphFromCsv(csvText) {
  const { vertices, edges } = parseGraphCsv(csvText);
  network.vertices = vertices.map((airport) => new Airport({
    id: airport.id,
    name: airport.name,
    x: airport.x,
    y: airport.y,
    props: {
      fuelingCost: airport.fuelingCost,
      fuelingEfficiencyLevel: airport.fuelingEfficiencyLevel,
      maintenanceCompetencyLevel: airport.maintenanceCompetencyLevel,
      maintenanceEfficiencyLevel: airport.maintenanceEfficiencyLevel,
      maintenanceCost: airport.maintenanceCost,
      airTrafficDensity: airport.airTrafficDensity,
      trafficDemand: airport.trafficDemand,
      airportCapacityLevel: airport.airportCapacityLevel,
      airstripLength: airport.airstripLength,
      plannedStop: airport.plannedStop,
      plannedFueling: airport.plannedFueling,
      plannedQuickMaintenance: airport.plannedQuickMaintenance,
      airlineServiceCustomerWeight: airport.airlineServiceCustomerWeight,
      airlineServiceCargoKg: airport.airlineServiceCargoKg,
      notes: airport.notes,
    },
  }));
  network.edges = edges.map((edge) => {
    const route = new Route({
      id: edge.id,
      from: edge.from,
      to: edge.to,
      distance: edge.distance,
      baseTime: edge.baseTime,
      weather: edge.weather,
    });
    route.actualTime = edge.actualTime || route.baseTime;
    route.color = edge.color || '#94a3b8';
    return route;
  });
  network.selectedType = null;
  network.selectedId = null;
  network.nextVertexId = Math.max(0, ...network.vertices.map((v) => Number(v.id))) + 1;
  network.nextEdgeId = Math.max(0, ...network.edges.map((e) => Number(e.id))) + 1;
  flightPlan.departure = null;
  flightPlan.destination = null;
  flightPlan.assigning = false;
  simulationState.result = 'Graph loaded successfully.';
  simulationState.lastResults = [];
  render();
}

function handleGraphCsvFile(file) {
  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      loadGraphFromCsv(String(event.target.result));
    } catch (error) {
      simulationState.result = `Failed to load graph: ${error.message}`;
      renderInspector();
    }
  };
  reader.readAsText(file);
}

function buildRouteDescription(result, sourceId, targetId) {
  const routePath = extractTraversalPath(result, sourceId, targetId);
  if (routePath) return formatRouteString(routePath);
  if (Array.isArray(result.tree) && result.tree.length > 0) {
    return result.tree.map((edge) => {
      const fromName = network.getVertex(edge.node)?.name || edge.node;
      const to = edge.from === undefined ? edge.node : edge.to;
      const toName = network.getVertex(to)?.name || to;
      return `${fromName}–${toName}`;
    }).join(', ');
  }
  if (typeof result.result !== 'undefined') {
    return String(result.result);
  }
  return 'N/A';
}

function runAllSimulationMethods() {
  const graph = {
    vertices: network.vertices,
    edges: network.edges,
  };

  const { sourceId, targetId, source, target } = getFlightPlanEndpoints();
  if (!sourceId || !targetId) {
    simulationState.result = 'Flight Plan departure and destination must both be selected before simulation.';
    simulationState.lastResults = [];
    return [];
  }

  const params = {
    vertices: graph.vertices,
    edges: graph.edges,
  };

  const pathBasedGoals = new Set([
    'Shortest Path (distance)',
    'Least Time Path',
    'Lowest Fuel Consumption',
    'Lowest Operating Cost',
    'Best Health Preservation',
  ]);

  if (pathBasedGoals.has(simulationState.goal)) {
    params.weightFn = createSimulationWeightFn(simulationState.goal);
  }

  const results = [];
  const traversalMethods = ['Dijkstra', 'Bellman–Ford', 'Floyd–Warshall', 'A*'];
  const requiredStopIds = getRequiredPlannedStopIds(sourceId, targetId);

  for (const methodName of traversalMethods) {
    const methodFn = simulationMethodMap[methodName];
    if (typeof methodFn !== 'function') continue;

    const methodParams = { ...params, sourceId, targetId };
    const startTime = performance.now();
    let result;
    try {
      result = methodFn(methodParams) || {};
    } catch (error) {
      result = { method: methodName, error: String(error), status: 'error' };
    }

    if (pathBasedGoals.has(simulationState.goal) && requiredStopIds.length > 0) {
      const requiredPath = buildPathThroughRequiredStops(sourceId, targetId, requiredStopIds, methodParams, methodFn);
      if (requiredPath && requiredPath.length > 0) {
        result = {
          ...result,
          method: result.method || methodName,
          path: requiredPath,
          distance: computePathWeight(requiredPath, graph.edges, methodParams.weightFn),
          status: 'success',
        };
      } else {
        result = {
          method: result.method || methodName,
          sourceId,
          targetId,
          path: [],
          distance: null,
          status: 'unreachable',
          error: 'Unable to find a route that visits all planned stops.',
        };
      }
    }
    const elapsedMs = Number((performance.now() - startTime).toFixed(2));

    const traversalPath = extractTraversalPath(result, sourceId, targetId);
    const metrics = traversalPath ? simulatePathMetrics(traversalPath, graph) : null;
    const routeDescription = buildRouteDescription(result, sourceId, targetId);

    results.push({
      method: result.method || methodName,
      route: routeDescription,
      calculationTimeMs: elapsedMs,
      totalOperatingCostUSD: metrics ? metrics.totalOperatingCostUSD : null,
      totalDistance: metrics ? metrics.totalDistance : null,
      totalFuelKg: metrics ? metrics.totalFuelKg : null,
      healthLoss: metrics ? metrics.healthLoss : null,
      status: result.status || 'unknown',
      note: buildSimulationNote(result, metrics),
      metrics,
    });
  }

  simulationState.lastResults = results;
  simulationState.result = JSON.stringify(results, null, 2);
  return results;
}

function downloadSimulationCSV(results) {
  const headers = [
    'Method name',
    'Taken route',
    'Calculation time (ms)',
    'Total operational cost (USD)',
    'Total distance travelled (km)',
    'Total fuel consumed (kg)',
    'Cumulated HP loss',
    'Status',
    'Note',
  ];
  const rows = results.map((item) => [
    item.method,
    item.route,
    item.calculationTimeMs ?? '',
    item.totalOperatingCostUSD !== null ? item.totalOperatingCostUSD : '',
    item.totalDistance !== null ? item.totalDistance : '',
    item.totalFuelKg !== null ? item.totalFuelKg : '',
    item.healthLoss !== null ? item.healthLoss : '',
    item.status,
    item.note,
  ]);

  const csvText = [headers, ...rows]
    .map((row) => row.map(escapeCsvValue).join(','))
    .join('\n');

  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `simulation-methods-${Date.now()}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function runSimulation() {
  const graph = {
    vertices: network.vertices,
    edges: network.edges,
  };
  const method = simulationMethodMap[simulationState.method];
  if (!method) {
    simulationState.result = 'Selected simulation method is not available.';
    return;
  }

  const { sourceId, targetId, source, target } = getFlightPlanEndpoints();
  if (!sourceId || !targetId) {
    simulationState.result = 'Flight Plan departure and destination must both be selected before simulation.';
    return;
  }

  const params = {
    vertices: graph.vertices,
    edges: graph.edges,
    sourceId,
    targetId,
  };

  const pathBasedGoals = new Set([
    'Shortest Path (distance)',
    'Least Time Path',
    'Lowest Fuel Consumption',
    'Lowest Operating Cost',
    'Best Health Preservation',
  ]);

  if (pathBasedGoals.has(simulationState.goal)) {
    params.weightFn = createSimulationWeightFn(simulationState.goal);
  }

  if (simulationState.method === 'Dynamic Programming') {
    params.subproblem = simulationState.goal.replace('Dynamic Programming - ', '');
  }

  const requiredStopIds = getRequiredPlannedStopIds(sourceId, targetId);
  let result = method(params);

  if (pathBasedGoals.has(simulationState.goal) && requiredStopIds.length > 0) {
    const requiredPath = buildPathThroughRequiredStops(sourceId, targetId, requiredStopIds, params, method);
    if (requiredPath && requiredPath.length > 0) {
      result = {
        ...result,
        path: requiredPath,
        distance: computePathWeight(requiredPath, graph.edges, params.weightFn),
        status: 'success',
      };
    } else {
      result = {
        method: result.method,
        sourceId,
        targetId,
        path: [],
        distance: null,
        status: 'unreachable',
        error: 'Unable to find a route that visits all planned stops.',
      };
    }
  }

  let enhanced = result;

  if (pathBasedGoals.has(simulationState.goal) && Array.isArray(result.path)) {
    const metrics = simulatePathMetrics(result.path, graph);
    enhanced = {
      ...result,
      flightPlanSource: source?.name ?? null,
      flightPlanTarget: target?.name ?? null,
      metrics,
    };
  } else if (simulationState.goal === 'Lowest Operating Cost') {
    enhanced = {
      ...result,
      flightPlanSource: source?.name ?? null,
      flightPlanTarget: target?.name ?? null,
    };
  }

  simulationState.lastResult = enhanced;
  simulationState.result = JSON.stringify(enhanced, null, 2);
}

function downloadSimulationResult(result) {
  const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `simulation-result-${Date.now()}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function formatMinutes(minutes) {
  const total = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(total / 60);
  const mins = Math.round(total % 60);
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

function showSimulationPopup(results) {
  const existing = document.getElementById('simulationPopupOverlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'simulationPopupOverlay';
  overlay.innerHTML = `
    <div id="simulationPopup">
      <div id="simulationPopupHeader">
        <div>
          <h3>Simulation Results</h3>
          <p id="simulationPopupSubtitle">All methods for ${escapeHtml(simulationState.goal)}</p>
        </div>
        <button id="simulationPopupClose" class="button">Close</button>
      </div>
      <div id="simulationPopupContent"></div>
    </div>
  `;

  document.body.appendChild(overlay);
  const content = overlay.querySelector('#simulationPopupContent');
  const closeBtn = overlay.querySelector('#simulationPopupClose');
  closeBtn.addEventListener('click', () => overlay.remove());

  if (!Array.isArray(results) || results.length === 0) {
    content.innerHTML = `
      <div class="section">
        <pre>${escapeHtml(simulationState.result)}</pre>
      </div>
    `;
    return;
  }

  const tableRows = results.map((row) => `
      <tr>
        <td>${escapeHtml(row.method)}</td>
        <td>${escapeHtml(row.route)}</td>
        <td>${escapeHtml(String(row.calculationTimeMs))}</td>
        <td>${escapeHtml(row.totalOperatingCostUSD !== null ? String(row.totalOperatingCostUSD) : 'N/A')}</td>
        <td>${escapeHtml(row.totalDistance !== null ? String(row.totalDistance) : 'N/A')}</td>
        <td>${escapeHtml(row.totalFuelKg !== null ? String(row.totalFuelKg) : 'N/A')}</td>
        <td>${escapeHtml(row.healthLoss !== null ? String(row.healthLoss) : 'N/A')}</td>
        <td>${escapeHtml(row.status)}</td>
        <td>${escapeHtml(row.note)}</td>
      </tr>
    `).join('');

  content.innerHTML = `
    <div class="section">
      <div class="field">
        <button type="button" id="downloadResultBtn" class="button">Download Result Table</button>
      </div>
      <div class="table-wrapper">
        <table class="simulation-results-table">
          <thead>
            <tr>
              <th>Method name</th>
              <th>Taken route</th>
              <th>Calculation time (ms)</th>
              <th>Total operational cost (USD)</th>
              <th>Total distance travelled (km)</th>
              <th>Total fuel consumed (kg)</th>
              <th>Cumulated HP loss</th>
              <th>Status</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
      </div>
    </div>
  `;

  const downloadBtn = content.querySelector('#downloadResultBtn');
  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => downloadSimulationCSV(results));
  }
}

function renderInspector() {
  const vertex = network.selectedVertex();
  const edge = network.selectedEdge();

  if (currentMode === 'Aircraft') {
    inspector.classList.remove('hidden');
    inspectorEmpty.classList.add('hidden');
    inspector.innerHTML = `
      <div class="section">
        <div class="section__title">
          <h3>Aircraft Mechanical Integrity</h3>
          <span class="badge">Health & Damage</span>
        </div>
        ${field('Maximum Health', 'maxHealth', aircraft.maxHealth, 'number')}
        ${field('Current Health', 'currentHealth', aircraft.currentHealth, 'number')}
        ${field('Decaying Rate', 'decayingRate', aircraft.decayingRate, 'number')}
        <div class="field">
          <label>Mechanical Integrity</label>
          <input id="aircraft_ami" type="text" value="${aircraft.aircraftMechanicalIntegrity}%" disabled />
        </div>
        <div class="field">
          <label>Status</label>
          <input id="aircraft_status" type="text" value="${aircraft.isGrounded ? 'GROUNDED (AMI < 76%)' : 'Airworthy'}" disabled style="font-weight: 600;" />
        </div>
      </div>

      <div class="section">
        <div class="section__title">
          <h3>Fuel Management</h3>
          <span class="badge">Consumption</span>
        </div>
        ${field('Basic Fuel Consumption Rate (kg/km)', 'basicFCR', aircraft.basicFCR, 'number')}<span class="unit">kg/km</span>
        <div class="field">
          <label>Actual Fuel Consumption Rate (kg/km)</label>
          <input id="aircraft_actualFCR" type="text" value="${aircraft.actualFCR.toFixed(3)} kg/km" disabled />
        </div>
      </div>

      <div class="section">
        <div class="section__title">
          <h3>Cargo Management</h3>
          <span class="badge">Weight & Distribution</span>
        </div>
        <div class="field">
          <label>Total Plane Weight (kg)</label>
          <input id="aircraft_totalWeight" type="text" value="${aircraft.totalWeight.toFixed(0)} kg" disabled />
        </div>
        <div class="field">
          <label>Total Human Weight (kg)</label>
          <input id="aircraft_totalHumanWeight" type="text" value="${aircraft.totalHumanWeight.toFixed(0)} kg" disabled />
        </div>
        <div class="field">
          <label>Total Cargo Weight (kg)</label>
          <input id="aircraft_totalCargoWeight" type="text" value="${aircraft.totalCargoWeight.toFixed(0)} kg" disabled />
        </div>
        ${field('Empty Plane Weight (kg)', 'emptyAircraftWeight', aircraft.emptyAircraftWeight, 'number')}
        ${field('Maximum Fuel Weight (kg)', 'maximumFuelWeight', aircraft.maximumFuelWeight, 'number')}
        ${field('Remaining Fuel Weight (kg)', 'remainingFuelWeight', aircraft.remainingFuelWeight, 'number')}
        ${field('Cargo Weight (kg)', 'passengerCargoWeight', aircraft.passengerCargoWeight, 'number')}
        ${field('Human Weight (kg)', 'passengerWeight', aircraft.passengerWeight, 'number')}
      </div>

      <div class="section">
        <div class="section__title">
          <h3>Performance</h3>
          <span class="badge">Speed & Runway</span>
        </div>
        ${field('Required Runway Length (m)', 'requiredRunwayLength', aircraft.requiredRunwayLength, 'number')}<span class="unit">m</span>
        ${field('Average Cruising Speed (km/h)', 'averageCruisingSpeed', aircraft.averageCruisingSpeed, 'number')}<span class="unit">km/h</span>
      </div>
    `;

    inspector.querySelectorAll('input[data-key], select[data-key], textarea[data-key]').forEach((el) => {
      if (el.disabled) return;
      el.addEventListener('input', (ev) => {
        updateEntity(aircraft.id, ev.target.dataset.key, ev.target.value);
      });
    });
    updateAircraftInspectorFields();
    return;
  }

  if (currentMode === 'Simulation') {
    inspector.classList.remove('hidden');
    inspectorEmpty.classList.add('hidden');
    const { source, target } = getFlightPlanEndpoints();
    const flightPlanLabel = source && target ? `${source.name} → ${target.name}` : 'Set Flight Plan departure and destination first.';

    inspector.innerHTML = `
      <div class="section">
        <div class="section__title">
          <h3>Simulation</h3>
          <span class="badge">Goal-based traversal</span>
        </div>
        ${field('Flight Plan Route', 'flightPlanRoute', flightPlanLabel, 'text', null, 'disabled')}
        ${field('Goal', 'goal', simulationState.goal, 'select', simulationGoals)}
      </div>
      <div class="section">
        <div class="section__title">
          <h3>Randomization</h3>
          <span class="badge">Airport / Planning</span>
        </div>
        ${field('Airport Randomizer Seed', 'airportRandomSeed', simulationState.airportRandomSeed)}
        <div class="field">
          <button type="button" id="airportRandomizeBtn" class="button">Randomize Airports</button>
        </div>
        ${field('Planning Randomizer Seed', 'planningRandomSeed', simulationState.planningRandomSeed)}
        <div class="field">
          <button type="button" id="planningRandomizeBtn" class="button">Randomize Flight Plan</button>
        </div>
      </div>
      <div class="section">
        <div class="field">
          <button type="button" id="printResultBtn" class="button">Print Result</button>
        </div>
        <div class="field">
          <button type="button" id="downloadGraphBtn" class="button">Download Graph CSV</button>
        </div>
        <div class="field">
          <button type="button" id="loadGraphBtn" class="button">Load Graph CSV</button>
          <input id="graphCsvInput" type="file" accept=".csv" hidden />
        </div>
        <div class="field">
          <label>Result</label>
          <textarea id="simulationResult" readonly>${escapeHtml(simulationState.result)}</textarea>
        </div>
        <div class="small-note">Flight Plan departure and destination now control Simulation source and target automatically.</div>
      </div>
    `;

    inspector.querySelectorAll('[data-key]').forEach((el) => {
      if (el.disabled) return;
      const eventType = el.tagName.toLowerCase() === 'select' ? 'change' : 'input';
      el.addEventListener(eventType, (ev) => {
        const key = ev.target.dataset.key;
        simulationState[key] = ev.target.value;
      });
    });

    const airportBtn = document.getElementById('airportRandomizeBtn');
    if (airportBtn) {
      airportBtn.addEventListener('click', () => {
        randomizeAirports(simulationState.airportRandomSeed);
      });
    }

    const planningBtn = document.getElementById('planningRandomizeBtn');
    if (planningBtn) {
      planningBtn.addEventListener('click', () => {
        randomizeFlightPlan(simulationState.planningRandomSeed);
      });
    }

    const printBtn = document.getElementById('printResultBtn');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        const allResults = runAllSimulationMethods();
        showSimulationPopup(allResults);
        renderInspector();
      });
    }

    const downloadGraphBtn = document.getElementById('downloadGraphBtn');
    if (downloadGraphBtn) {
      downloadGraphBtn.addEventListener('click', downloadGraphCSV);
    }

    const loadGraphBtn = document.getElementById('loadGraphBtn');
    const graphCsvInput = document.getElementById('graphCsvInput');
    if (loadGraphBtn && graphCsvInput) {
      loadGraphBtn.addEventListener('click', () => graphCsvInput.click());
      graphCsvInput.addEventListener('change', (event) => {
        const file = event.target.files?.[0];
        if (file) handleGraphCsvFile(file);
        event.target.value = ''; // reset input for same-file loads
      });
    }
    return;
  }

  if (currentMode === 'Flight Plan' && vertex) {
    inspector.classList.remove('hidden');
    inspectorEmpty.classList.add('hidden');
    inspector.innerHTML = `
      <div class="section">
        <div class="section__title">
          <h3>Flight Plan</h3>
          <span class=\"badge\">Vertex #${vertex.id}</span>
        </div>
        <div class="field">
          <label>Airport Name</label>
          <input type="text" value="${escapeHtml(vertex.name)}" disabled />
        </div>
        ${field('Planned Stop', 'plannedStop', vertex.plannedStop ? 'True' : 'False', 'select', ['True', 'False'])}
        ${vertex.plannedStop ? `${field('Planned Fueling', 'plannedFueling', vertex.plannedFueling ? 'True' : 'False', 'select', ['True', 'False'])}` : ''}
        ${vertex.plannedStop ? `${field('Planned Quick Maintenance', 'plannedQuickMaintenance', vertex.plannedQuickMaintenance ? 'True' : 'False', 'select', ['True', 'False'])}` : ''}
        ${vertex.plannedStop ? `${field('Total Customer Weight', 'airlineServiceCustomerWeight', vertex.airlineServiceCustomerWeight ?? 0, 'number')}<span class="unit">kg</span>` : ''}
        ${vertex.plannedStop ? `${field('Total Cargo Weight', 'airlineServiceCargoKg', vertex.airlineServiceCargoKg ?? 0, 'number')}<span class="unit">kg</span>` : ''}
        ${vertex.plannedStop ? `<div class="field"><label>Total Stop Weight Transfer</label><input type="text" value="${(vertex.totalAirlineServiceKg || 0).toFixed(0)} kg" disabled /></div>` : ''}
      </div>
      <div class="section">
        <div class="small-note">Flight Plan notes: Total customer weight is used directly instead of passenger count. This reflects loading impact on aircraft mass and fuel consumption.</div>
      </div>
      </div>
    `;

    inspector.querySelectorAll('input[data-key], select[data-key], textarea[data-key]').forEach((el) => {
      if (el.disabled) return;
      el.addEventListener('input', () => updateEntity(network.selectedId, el.dataset.key, el.value));
    });
    return;
  }

  if (currentMode === 'Flight Plan' && !vertex) {
    inspector.classList.add('hidden');
    inspectorEmpty.classList.remove('hidden');
    inspector.innerHTML = '';
    return;
  }

  if (!vertex && !edge) {
    inspector.classList.add('hidden');
    inspectorEmpty.classList.remove('hidden');
    inspector.innerHTML = '';
    return;
  }

  inspector.classList.remove('hidden');
  inspectorEmpty.classList.add('hidden');

  if (vertex) {
    inspector.innerHTML = `
      <div class="section">
        <div class="section__title">
          <h3>Airport</h3>
          <span class="badge">Vertex #${vertex.id}</span>
        </div>
        ${field('Name', 'name', vertex.name)}
        ${field('Air Traffic Density', 'airTrafficDensity', vertex.airTrafficDensity, 'number')}
        ${field('Airstrip Length', 'airstripLength', vertex.airstripLength, 'number')}
      </div>

      <div class="section">
        <div class="section__title">
          <h3>Maintenance Capability</h3>
          <span class="badge">Competency & Efficiency</span>
        </div>
        ${field('Maintenance Competency Level', 'maintenanceCompetencyLevel', vertex.maintenanceCompetencyLevel, 'number')}
        ${field('Maintenance Efficiency Level', 'maintenanceEfficiencyLevel', vertex.maintenanceEfficiencyLevel, 'number')}
        ${field('Maintenance Cost (USD)', 'maintenanceCost', vertex.maintenanceCost, 'number')}
        <div class="field"><label>Estimated AMI Recovery</label><input type="text" value="${vertex.maintenanceRecoveryRate}%${aircraft && aircraft.maxHealth ? ` (≈ ${Math.round((vertex.maintenanceRecoveryRate/100) * aircraft.maxHealth)} hp)` : ''}" disabled /></div>
        <div class="field"><label>Estimated Maintenance Delay</label><input type="text" value="${vertex.estimatedTurnaroundMinutes} min" disabled /></div>
      </div>
      <div class="section">
        <div class="section__title">
          <h3>Fueling Management</h3>
          <span class="badge">Cost & Speed</span>
        </div>
        ${field('Fueling Cost (USD/kg)', 'fuelingCost', vertex.fuelingCost ?? vertex.refuelingCost, 'number')}
        ${field('Fueling Efficiency Level', 'fuelingEfficiencyLevel', vertex.fuelingEfficiencyLevel, 'number')}
        <div class="field"><label>Estimated Refueling Delay</label><input type="text" value="${vertex.estimatedFuelingMinutes} min" disabled /></div>
      </div>

      <div class="section">
        <div class="section__title">
          <h3>Airport Position</h3>
          <span class="badge">Drag to move</span>
        </div>
        <div class="grid-2">
          ${field('X', 'x', Math.round(vertex.x), 'number')}
          ${field('Y', 'y', Math.round(vertex.y), 'number')}
        </div>
     </div>

      <button id="deleteSelectedBtn" class="delete-button">Delete airport</button>
    `;
  } else {
    const from = network.getVertex(edge.from);
    const to = network.getVertex(edge.to);
    inspector.innerHTML = `
      <div class="section">
        <div class="section__title">
          <h3>Route</h3>
          <span class="badge">Edge #${edge.id}</span>
        </div>
        <div class="field">
          <label>From</label>
          <input type="text" value="${escapeHtml(from?.name ?? 'Unknown')}" disabled />
        </div>
        <div class="field">
          <label>To</label>
          <input type="text" value="${escapeHtml(to?.name ?? 'Unknown')}" disabled />
        </div>
        ${field('Distance Between Points', 'distance', edge.distance, 'number')}
        <div class="field">
          <label>Base Time</label>
          <input type="text" value="${edge.baseTime ? `${String(Math.floor(edge.baseTime / 60)).padStart(2, '0')}${String(Math.round(edge.baseTime % 60)).padStart(2, '0')}` : 'n/a'}" disabled />
        </div>
        <div class="field">
          <label>Actual Time</label>
          <input type="text" value="${edge.actualTime ? `${String(Math.floor(edge.actualTime / 60)).padStart(2, '0')}${String(Math.round(edge.actualTime % 60)).padStart(2, '0')}` : 'n/a'}" disabled />
        </div>
        <div class="field">
          <label>Origin Maintenance Delay</label>
          <input type="text" value="${from ? `${from.plannedQuickMaintenance ? `${from.estimatedTurnaroundMinutes} min` : '0 min'}` : 'n/a'}" disabled />
        </div>
        <div class="field">
          <label>Origin Fueling Delay</label>
          <input type="text" value="${from ? `${from.plannedFueling ? `${from.estimatedFuelingMinutes} min` : '0 min'}` : 'n/a'}" disabled />
        </div>
        <div class="field">
          <label>Air Traffic Delay</label>
          <input type="text" value="${to ? String(Math.round(Math.max(0, (to.airTrafficDensity - 1) * (120 / 9)))).padStart(2, '0') + ' min' : 'n/a'}" disabled />
        </div>
      </div>

      <div class="section">
        <div class="small-note"><strong>Actual Time Calculation:</strong> Optional departure service delays + Base Time + Destination Air Traffic Delay + Weather Adjustments</div>
      </div>

      <div class="section">
        <div class="section__title">
          <h3>Weather</h3>
          <span class="badge">Sampled from global system</span>
        </div>
        ${field('Precipitation Severity Level', 'weather.averageAtmosphericWeather.precipitation.severityLevel', edge.weather.averageAtmosphericWeather.precipitation.severityLevel, 'number', null, 'disabled')}
        ${field('Lightning Severity Level', 'weather.averageAtmosphericWeather.lightning.severityLevel', edge.weather.averageAtmosphericWeather.lightning.severityLevel, 'number', null, 'disabled')}
        ${field('Hail Severity Level', 'weather.averageAtmosphericWeather.hail.severityLevel', edge.weather.averageAtmosphericWeather.hail.severityLevel, 'number', null, 'disabled')}
        ${field('Wind Type', 'weather.averageWindCondition.type', edge.weather.averageWindCondition.type, 'select', ['Tailwind', 'Headwind'], 'disabled')}
        ${field('Wind Speed', 'weather.averageWindCondition.speed', edge.weather.averageWindCondition.speed, 'number', null, 'disabled')}
      </div>
      <div class="section">
        <div class="small-note">Flight Route notes: Distance, base time, and weather conditions affect how long the flight takes. Headwind adds travel time, while tailwind reduces it. This section controls the route segment used in simulation calculations.</div>
      </div>
      <div class="small-note">Routes cannot be deleted directly. They are removed only when a connected airport is deleted.</div>
    `;
  }

  inspector.querySelectorAll('input[data-key], select[data-key], textarea[data-key]').forEach((el) => {
    if (el.disabled) return;
    el.addEventListener('input', () => updateEntity(network.selectedId, el.dataset.key, el.value));
  });

  const deleteBtn = inspector.querySelector('#deleteSelectedBtn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', deleteSelected);
  }
}

function renderNodes() {
  nodesLayer.innerHTML = '';

  for (const vertex of network.vertices) {
    const node = document.createElement('div');
    let nodeClass = 'node';
    if (vertex.id === network.selectedId && network.selectedType === 'vertex') {
      nodeClass += ' selected';
    }
    if (currentMode === 'Flight Plan') {
      if (vertex.plannedStop) {
        nodeClass += ' flight-planned';
      }
      if (flightPlan.departure === vertex.id) {
        nodeClass += ' flight-origin';
      }
      if (flightPlan.destination === vertex.id) {
        nodeClass += ' flight-final';
      }
      if (network.selectedType === 'vertex' && network.selectedId === vertex.id) {
        nodeClass += ' fp-selected';
      }
    }

    node.className = nodeClass;
    node.dataset.id = vertex.id;
    node.dataset.label = vertex.name;
    node.style.left = `${vertex.x}px`;
    node.style.top = `${vertex.y}px`;
    node.title = vertex.name;
    node.style.cursor = currentMode === 'Airport' ? 'grab' : currentMode === 'Flight Plan' ? 'pointer' : 'default';
    node.style.pointerEvents = currentMode === 'Airport' || currentMode === 'Flight Plan' ? 'auto' : 'none';

    if (currentMode === 'Airport') {
      node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();

        const { x: px, y: py } = screenToWorld(e.clientX, e.clientY);
        network.dragging = {
          id: vertex.id,
          offsetX: px - vertex.x,
          offsetY: py - vertex.y,
          pointerId: e.pointerId,
        };
        node.classList.add('dragging');
        node.setPointerCapture?.(e.pointerId);
        selectVertex(vertex.id);
      });

      node.addEventListener('click', (e) => {
        e.stopPropagation();
        selectVertex(vertex.id);
      });
    }

    if (currentMode === 'Flight Plan') {
      node.addEventListener('click', (e) => {
        e.stopPropagation();
        if (flightPlan.assigning) {
          if (flightPlan.departure === vertex.id) {
            flightPlan.departure = null;
          } else if (flightPlan.destination === vertex.id) {
            flightPlan.destination = null;
          } else if (!flightPlan.departure) {
            flightPlan.departure = vertex.id;
          } else if (!flightPlan.destination) {
            flightPlan.destination = vertex.id;
          }
          render();
        } else {
          if (network.selectedType === 'vertex' && network.selectedId === vertex.id) {
            clearSelection();
          } else {
            selectVertex(vertex.id);
          }
        }
      });

      node.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        setMode('Airport');
        selectVertex(vertex.id);
      });
    }

    nodesLayer.appendChild(node);
  }
}

function renderEdges() {
  edgesLayer.innerHTML = '';
  edgesLayer.removeAttribute('viewBox');
  edgesLayer.removeAttribute('preserveAspectRatio');
  edgesLayer.style.width = '100%';
  edgesLayer.style.height = '100%';
  edgesLayer.style.position = 'absolute';
  edgesLayer.style.inset = '0';
  edgesLayer.style.overflow = 'visible';

  for (const edge of network.edges) {
    const from = network.getVertex(edge.from);
    const to = network.getVertex(edge.to);
    if (!from || !to) continue;

    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const calculatedDistance = Math.sqrt(dx * dx + dy * dy);
    edge.distance = Math.round(calculatedDistance * 10) / 10;

    const hitLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    hitLine.setAttribute('x1', from.x);
    hitLine.setAttribute('y1', from.y);
    hitLine.setAttribute('x2', to.x);
    hitLine.setAttribute('y2', to.y);
    hitLine.setAttribute('stroke', 'transparent');
    hitLine.setAttribute('stroke-width', '22');
    hitLine.setAttribute('pointer-events', currentMode === 'Flight Route' ? 'stroke' : 'none');
    hitLine.style.cursor = currentMode === 'Flight Route' ? 'pointer' : 'default';
    hitLine.dataset.id = edge.id;
    if (currentMode === 'Flight Route') {
      hitLine.addEventListener('click', (e) => {
        e.stopPropagation();
        selectEdge(edge.id);
      });
    }

    const visibleLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    visibleLine.setAttribute('x1', from.x);
    visibleLine.setAttribute('y1', from.y);
    visibleLine.setAttribute('x2', to.x);
    visibleLine.setAttribute('y2', to.y);
    const isSelectedEdge = edge.id === network.selectedId && network.selectedType === 'edge';
    visibleLine.setAttribute('class', `edge${isSelectedEdge ? ' selected' : ''}`);
    visibleLine.setAttribute('stroke', edge.color ?? 'rgba(148, 163, 184, 0.45)');
    visibleLine.setAttribute('stroke-width', '2');
    visibleLine.setAttribute('stroke-linecap', 'round');
    visibleLine.setAttribute('pointer-events', 'none');
    if (aircraft && aircraft.averageCruisingSpeed) {
      edge.baseTime = Math.round((edge.distance / aircraft.averageCruisingSpeed) * 60 * 10) / 10;
    }
    visibleLine.title = `Route ${edge.id} - Distance: ${edge.distance} km - BaseTime: ${edge.baseTime ?? 'n/a'} min`;

    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2;
    const sample = weatherSystem ? weatherSystem.sample(midX, midY) : { severity: 0, wind: { type: 'Tailwind', speed: 0 } };
    const severity = sample.severity;
    const sevLevel = Math.round(severity * 10);
    if (!edge.weather) edge.weather = Route.defaultWeather?.() ?? { averageAtmosphericWeather: { precipitation: { severityLevel: 0 }, lightning: { severityLevel: 0 }, hail: { severityLevel: 0 } }, averageWindCondition: { type: 'Tailwind', speed: 0 } };
    edge.weather.averageAtmosphericWeather.precipitation.severityLevel = sevLevel;
    edge.weather.averageAtmosphericWeather.lightning.severityLevel = Math.round(sevLevel * 0.6);
    edge.weather.averageAtmosphericWeather.hail.severityLevel = Math.round(sevLevel * 0.4);
    edge.weather.averageWindCondition.type = sample.wind.type;
    edge.weather.averageWindCondition.speed = sample.wind.speed;
    if (typeof edge.computeActualTime === 'function') {
      edge.computeActualTime(from, to);
    }
    
    const routeLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    routeLabel.setAttribute('x', midX);
    routeLabel.setAttribute('y', midY);
    routeLabel.setAttribute('text-anchor', 'middle');
    routeLabel.setAttribute('dominant-baseline', 'middle');
    routeLabel.setAttribute('class', 'edge-label');
    routeLabel.setAttribute('pointer-events', 'none');
    
    const formatHHMM = (minutes) => {
      if (typeof minutes !== 'number' || Number.isNaN(minutes)) return 'n/a';
      const total = Math.max(0, Math.round(minutes));
      const hours = Math.floor(total / 60);
      const mins = total % 60;
      return `${String(hours).padStart(2, '0')}${String(mins).padStart(2, '0')}`;
    };
    
    const baseTimeStr = edge.baseTime ? formatHHMM(edge.baseTime) : 'n/a';
    const actualTimeStr = edge.actualTime ? formatHHMM(edge.actualTime) : 'n/a';
    
    const distanceTspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
    distanceTspan.setAttribute('x', midX);
    distanceTspan.setAttribute('dy', '-1.2em');
    distanceTspan.textContent = `${edge.distance} km`;
    
    const baseTimeTspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
    baseTimeTspan.setAttribute('x', midX);
    baseTimeTspan.setAttribute('dy', '1.2em');
    baseTimeTspan.textContent = `${baseTimeStr}`;
    
    const actualTimeTspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
    actualTimeTspan.setAttribute('x', midX);
    actualTimeTspan.setAttribute('dy', '1.2em');
    actualTimeTspan.textContent = `${actualTimeStr}`;
    
    routeLabel.appendChild(distanceTspan);
    routeLabel.appendChild(baseTimeTspan);
    routeLabel.appendChild(actualTimeTspan);

    edgesLayer.appendChild(hitLine);
    edgesLayer.appendChild(visibleLine);
    edgesLayer.appendChild(routeLabel);
  }
}

function updateActionButton() {
  if (currentMode === 'Aircraft') {
    addVertexBtn.style.display = 'none';
  } else if (currentMode === 'Airport') {
    addVertexBtn.style.display = 'flex';
    addVertexBtn.title = 'Add airport';
    addVertexBtn.textContent = '⊕';
  } else if (currentMode === 'Flight Route') {
    addVertexBtn.style.display = 'none';
  } else if (currentMode === 'Simulation') {
    addVertexBtn.style.display = 'none';
  } else if (currentMode === 'Flight Plan') {
    addVertexBtn.style.display = 'flex';
    addVertexBtn.title = flightPlan.assigning ? 'Cancel flight plan assignment' : 'Start flight plan assignment';
    addVertexBtn.textContent = flightPlan.assigning ? '✕' : '✈';
  }
}

function handleActionButtonClick() {
  if (currentMode === 'Airport') {
    const { x, y } = defaultVertexPosition();
    createVertex(x, y);
    recenterCoordinateSystem();
    return;
  }

  if (currentMode === 'Flight Route') {
    return;
  }

  if (currentMode === 'Flight Plan') {
    flightPlan.assigning = !flightPlan.assigning;
    if (!flightPlan.assigning) {
      render();
      return;
    }
    render();
  }
}

function render() {
  network.canvasRect = canvas.getBoundingClientRect();
  network.syncEdges();
  applyViewportTransform();
  renderNodes();
  renderEdges();
  renderInspector();
  updateActionButton();
}

addVertexBtn.addEventListener('click', handleActionButtonClick);

canvas.addEventListener('click', (e) => {
  if (e.target === canvas || e.target === viewport) {
    clearSelection();
  }
});

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 1) return;
  e.preventDefault();
  network.panning = {
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    originX: viewportState.x,
    originY: viewportState.y,
  };
  canvas.setPointerCapture?.(e.pointerId);
});

window.addEventListener('pointermove', (e) => {
  if (network.dragging) {
    const vertex = network.getVertex(network.dragging.id);
    if (!vertex) return;

    const { x: px, y: py } = screenToWorld(e.clientX, e.clientY);
    vertex.x = px - network.dragging.offsetX;
    vertex.y = py - network.dragging.offsetY;
    renderNodes();
    renderEdges();
    renderInspector();
    
    if (Math.abs(vertex.x) > 50000 || Math.abs(vertex.y) > 50000) {
      recenterCoordinateSystem();
      renderNodes();
      renderEdges();
    }
    return;
  }

  if (network.panning) {
    const deltaX = e.clientX - network.panning.startX;
    const deltaY = e.clientY - network.panning.startY;
    viewportState.x = network.panning.originX + deltaX;
    viewportState.y = network.panning.originY + deltaY;
    applyViewportTransform();
  }
});

window.addEventListener('pointerup', (e) => {
  if (network.dragging && e.pointerId === network.dragging.pointerId) {
    network.dragging = null;
    document.querySelectorAll('.node.dragging').forEach((node) => node.classList.remove('dragging'));
  }
  if (network.panning && e.pointerId === network.panning.pointerId) {
    network.panning = null;
  }
});

window.addEventListener('pointercancel', () => {
  network.dragging = null;
  network.panning = null;
  document.querySelectorAll('.node.dragging').forEach((node) => node.classList.remove('dragging'));
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const { x: screenX, y: screenY } = {
    x: e.clientX,
    y: e.clientY,
  };
  const rect = canvas.getBoundingClientRect();
  const worldX = (screenX - rect.left - viewportState.x) / viewportState.scale;
  const worldY = (screenY - rect.top - viewportState.y) / viewportState.scale;
  const factor = e.deltaY > 0 ? 0.92 : 1.1;
  const nextScale = clamp(viewportState.scale * factor, viewportState.minScale, viewportState.maxScale);

  viewportState.x = screenX - rect.left - worldX * nextScale;
  viewportState.y = screenY - rect.top - worldY * nextScale;
  viewportState.scale = nextScale;
  applyViewportTransform();
});

canvas.addEventListener('dblclick', (e) => {
  if (e.target === canvas || e.target === viewport) {
    e.preventDefault();
    autoFitGraph();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') {
    e.preventDefault();
    autoFitGraph();
    return;
  }
  if (e.key !== 'Delete') return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (network.selectedId === null) return;

  if (network.selectedType === 'vertex') {
    network.removeVertex(network.selectedId);
  }

  network.selectedType = null;
  network.selectedId = null;
  render();
});

airportModeBtn.addEventListener('click', () => setMode('Airport'));
routeModeBtn.addEventListener('click', () => setMode('Flight Route'));
flightPlanModeBtn.addEventListener('click', () => setMode('Flight Plan'));
aircraftModeBtn.addEventListener('click', () => setMode('Aircraft'));
simulationModeBtn.addEventListener('click', () => setMode('Simulation'));
const { x, y } = defaultVertexPosition();
createVertex(x, y);
autoFitGraph();
network.selectedType = 'vertex';
network.selectedId = 1;
setMode('Airport');
weatherSystem.start();
render();

window.__airportGraph = { network, routes, aircraft, flightPlan };
