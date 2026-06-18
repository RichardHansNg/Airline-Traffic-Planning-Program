export default class WeatherSystem {
  constructor(canvas, layerId = 'weatherLayer') {
    this.canvas = canvas;
    this.layerId = layerId;
    this.events = [];
    this.animationId = null;
    this.spawnIntervalId = null;
  }

  start() {
    if (this.animationId) return;
    this.spawnIntervalId = setInterval(() => this.spawnRandomEvent(), 2500);
    this.animationId = requestAnimationFrame(() => this.loop());
  }

  stop() {
    if (this.spawnIntervalId) {
      clearInterval(this.spawnIntervalId);
      this.spawnIntervalId = null;
    }
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
  }

  static _noise(x, y, seed) {
    const value = Math.sin(x * 12.9898 + y * 78.233 + seed * 0.3183) * 43758.5453;
    return value - Math.floor(value);
  }
  static _getWeatherColor(density, stage) {
    const alpha = 0.16 + density * 0.44;
    switch (stage) {
      case 1:
        return `rgba(90, ${170 + Math.round(60 * density)}, 220, ${alpha})`;
      case 2:
        return `rgba(70, ${155 + Math.round(60 * density)}, 100, ${alpha})`;
      case 3:
        return `rgba(235, 205, 65, ${alpha})`;
      case 4:
        return `rgba(235, 135, 40, ${alpha})`;
      case 5:
        return `rgba(220, 70, 35, ${alpha})`;
      case 6:
        return `rgba(170, 50, 210, ${alpha})`;
      default: {
        const shade = 16 + Math.round(34 * density);
        return `rgba(${shade}, ${shade}, ${shade + 24}, ${Math.max(0.12, alpha - 0.12)})`;
      }
    }
  }

  static _nextColorStage(stage, radius) {
    const sizeFactor = Math.min(1, radius / 180);
    const bonus = 0.4 + sizeFactor * 1.2;
    const chance = (base) => Math.min(1, base * bonus);
    if (stage === 0 && Math.random() < chance(1 / 2)) return 1;
    if (stage === 1 && Math.random() < chance(1 / 4)) return 2;
    if (stage === 2 && Math.random() < chance(1 / 8)) return 3;
    if (stage === 3 && Math.random() < chance(1 / 16)) return 4;
    if (stage === 4 && Math.random() < chance(1 / 32)) return 5;
    if (stage === 5 && Math.random() < chance(1 / 64)) return 6;
    return stage;
  }

  _generatePixels(radius, shapeSeed) {
    const pixels = [];
    const step = Math.max(8, Math.round(radius / 20));
    const detail = Math.ceil((radius * 2.2) / step);
    const shapeType = Math.floor(WeatherSystem._noise(shapeSeed, shapeSeed, 1) * 3);
    
    for (let yi = -detail; yi <= detail; yi += 1) {
      for (let xi = -detail; xi <= detail; xi += 1) {
        const cellX = xi * step;
        const cellY = yi * step;
        let dist = Math.hypot(cellX, cellY);
        
        if (shapeType === 0) {
          const angleNoise = WeatherSystem._noise(cellX * 0.15, cellY * 0.15, shapeSeed);
          const radiusNoise = 0.4 + angleNoise * 1.1;
          dist *= radiusNoise;
        } else if (shapeType === 1) {
          const stretchX = Math.abs(cellX) * 0.3;
          dist = Math.hypot(stretchX, cellY);
        }
        
        if (dist > radius + step) continue;
        const density = Math.max(0, 1 - Math.pow(Math.max(0, dist) / (radius + step * 0.5), 1.6));
        const noise = WeatherSystem._noise(cellX * 0.26, cellY * 0.26, shapeSeed);
        const threshold = 0.15 + density * 0.65 + noise * 0.1;
        if (noise > threshold) continue;
        
        pixels.push({
          x: cellX,
          y: cellY,
          stage: 0,
          lifetime: 120 + Math.random() * 80,
          maxLifetime: 200 + Math.random() * 100,
        });
      }
    }
    return pixels;
  }

  spawnRandomEvent() {
    const rect = this.canvas.getBoundingClientRect();
    const dir = (Math.random() > 0.5) ? 1 : -1;
    const initialRadius = 2 + Math.random() * 3;
    const maxRadius = 60 + Math.random() * 220;
    const shapeSeed = Math.random() * 10000;
    
    this.events.push({
      id: Date.now() + Math.floor(Math.random() * 1000),
      x: Math.random() * rect.width,
      y: Math.random() * rect.height,
      initialRadius,
      radius: initialRadius,
      maxRadius,
      growthFactor: 0,
      age: 0,
      maxAge: 300 + Math.random() * 700,
      severity: Math.random() * 0.06 + 0.02,
      shapeSeed,
      colorSeed: Math.random() * 10000,
      pixels: [],
      vx: dir * (0.3 + Math.random() * 1.2),
      vy: (Math.random() - 0.5) * 1.2,
    });
    const evt = this.events[this.events.length - 1];
    evt.pixels = this._generatePixels(initialRadius, shapeSeed);
    if (this.events.length > 12) this.events.shift();
  }

  loop() {
    const rect = this.canvas.getBoundingClientRect();
    for (let i = this.events.length - 1; i >= 0; i -= 1) {
      const e = this.events[i];
      e.x += e.vx * 2;
      e.y += e.vy * 2;

      if (e.x < -e.radius * 1.5 || e.y < -e.radius * 1.5 || e.x > rect.width + e.radius * 1.5 || e.y > rect.height + e.radius * 1.5) {
        this.events.splice(i, 1);
        continue;
      }

      e.age += 1;
      const lifespanRatio = e.age / e.maxAge;
      if (lifespanRatio > 0.75) {
        e.radius = Math.max(0, e.radius * 0.98);
      } else if (e.radius < e.maxRadius) {
        e.radius = Math.min(e.maxRadius, e.initialRadius + (e.age * e.age * (e.maxRadius / 20000)));
      }

      if (e.pixels.length > 0 && e.age % 5 === 0) {
        for (const pixel of e.pixels) {
          pixel.lifetime -= 1;
          if (pixel.lifetime < 0) continue;

          const pixelStageChance = (1 / 30) * Math.pow(Math.min(1, e.radius / 150), 1.2);
          if (Math.random() < pixelStageChance && pixel.stage < 6) {
            pixel.stage = WeatherSystem._nextColorStage(pixel.stage, e.radius);
            pixel.lifetime = Math.max(pixel.lifetime, pixel.maxLifetime * 0.6);
          }
        }
      }
    }

    for (let i = 0; i < this.events.length; i += 1) {
      for (let j = i + 1; j < this.events.length; j += 1) {
        const a = this.events[i];
        const b = this.events[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius * 0.6 + b.radius * 0.6;
        if (dist <= 0 || dist > minDist) continue;

        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        const aMass = a.radius * a.radius;
        const bMass = b.radius * b.radius;
        const totalMass = aMass + bMass;

        a.x -= nx * overlap * (bMass / totalMass);
        a.y -= ny * overlap * (bMass / totalMass);
        b.x += nx * overlap * (aMass / totalMass);
        b.y += ny * overlap * (aMass / totalMass);

        const relativeSpeed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        const impulse = relativeSpeed * 0.75;
        a.vx -= impulse * nx * (bMass / totalMass);
        a.vy -= impulse * ny * (bMass / totalMass);
        b.vx += impulse * nx * (aMass / totalMass);
        b.vy += impulse * ny * (aMass / totalMass);

        const aSpeed = Math.max(0.1, Math.hypot(a.vx, a.vy));
        const bSpeed = Math.max(0.1, Math.hypot(b.vx, b.vy));
        const aNormX = a.vx / aSpeed;
        const aNormY = a.vy / aSpeed;
        const bNormX = b.vx / bSpeed;
        const bNormY = b.vy / bSpeed;

        const influenceA = Math.min(0.75, bMass / totalMass);
        const influenceB = Math.min(0.75, aMass / totalMass);
        a.vx = a.vx * (1 - influenceA) + bNormX * influenceA * (0.8 + Math.random() * 0.7);
        a.vy = a.vy * (1 - influenceA) + bNormY * influenceA * (0.8 + Math.random() * 0.7);
        b.vx = b.vx * (1 - influenceB) + aNormX * influenceB * (0.8 + Math.random() * 0.7);
        b.vy = b.vy * (1 - influenceB) + aNormY * influenceB * (0.8 + Math.random() * 0.7);
        const mergedRadius = Math.sqrt(aMass + bMass);
        const mergedX = (a.x * aMass + b.x * bMass) / totalMass;
        const mergedY = (a.y * aMass + b.y * bMass) / totalMass;
        const mergedVx = (a.vx * aMass + b.vx * bMass) / totalMass;
        const mergedVy = (a.vy * aMass + b.vy * bMass) / totalMass;
        const mergedSeverity = Math.min(1, Math.max(a.severity, b.severity) + 0.06 * Math.min(1, totalMass / 30000));
        const mergedMaxRadius = Math.max(a.maxRadius, b.maxRadius, mergedRadius * 1.1);

        a.radius = mergedRadius;
        a.x = mergedX;
        a.y = mergedY;
        a.vx = mergedVx;
        a.vy = mergedVy;
        a.severity = mergedSeverity;
        a.maxRadius = mergedMaxRadius;
        a.initialRadius = Math.min(a.initialRadius, mergedRadius);
        a.growthFactor = Math.max(a.growthFactor, b.growthFactor);
        a.shapeSeed = (a.shapeSeed + b.shapeSeed + 1) * 0.5;
        a.colorSeed = (a.colorSeed + b.colorSeed + 2) * 0.5;
        a.pixels = a.pixels.concat(b.pixels.map(p => ({
          ...p,
          stage: Math.max(p.stage, WeatherSystem._nextColorStage(p.stage, mergedRadius)),
        })));
        this.events.splice(j, 1);
        j -= 1;
      }
    }

    this.render();
    this.animationId = requestAnimationFrame(() => this.loop());
  }

  render() {
    const weatherLayer = document.getElementById(this.layerId);
    if (!weatherLayer) return;
    weatherLayer.innerHTML = '';
    const rect = this.canvas.getBoundingClientRect();
    weatherLayer.setAttribute('viewBox', `0 0 ${rect.width} ${rect.height}`);
    weatherLayer.setAttribute('width', rect.width);
    weatherLayer.setAttribute('height', rect.height);
    const svgNS = 'http://www.w3.org/2000/svg';

    for (const w of this.events) {
      const group = document.createElementNS(svgNS, 'g');
      group.setAttribute('transform', `translate(${w.x}, ${w.y})`);
      group.setAttribute('opacity', '0.95');

      for (const pixel of w.pixels) {
        if (pixel.lifetime <= 0) continue;

        const lifeRatio = Math.max(0, pixel.lifetime / pixel.maxLifetime);
        const radiusRatio = w.radius / (w.maxRadius || 80);
        const density = Math.min(1, lifeRatio * radiusRatio * 1.2);
        const pixelAlpha = density * 0.7;

        const fill = WeatherSystem._getWeatherColor(pixelAlpha, pixel.stage);
        const decayFade = Math.max(0.15, lifeRatio);

        const rectElement = document.createElementNS(svgNS, 'rect');
        rectElement.setAttribute('x', pixel.x - 4);
        rectElement.setAttribute('y', pixel.y - 4);
        rectElement.setAttribute('width', '8');
        rectElement.setAttribute('height', '8');
        rectElement.setAttribute('fill', fill);
        rectElement.setAttribute('shape-rendering', 'crispEdges');
        rectElement.setAttribute('opacity', String(decayFade));
        rectElement.setAttribute('pointer-events', 'none');
        group.appendChild(rectElement);
      }

      weatherLayer.appendChild(group);
    }
  }

  sample(x, y) {
    let severity = 0;
    for (const w of this.events) {
      const d = Math.hypot(x - w.x, y - w.y);
      if (d < w.radius) {
        const maxPixelStage = Math.max(...w.pixels.map(p => (p.lifetime > 0 ? p.stage : 0)));
        const baseSeverity = 0.04 + maxPixelStage * 0.14;
        const contrib = (1 - d / w.radius) * baseSeverity;
        severity = Math.max(severity, contrib);
      }
    }
    const wind = { type: 'Tailwind', speed: 0 };
    if (severity > 0.1) {
      wind.type = Math.random() > 0.5 ? 'Tailwind' : 'Headwind';
      wind.speed = Math.round(severity * 120);
    }
    return { severity, wind };
  }
}
