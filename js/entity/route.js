export default class Route {
  constructor({ id, from, to, distance = 0, baseTime = 0, weather = {} }) {
    this.id = id;
    this.from = from;
    this.to = to;
    this.distance = distance;
    this.baseTime = baseTime;
    this.actualTime = baseTime;
    this.weather = {
      averageAtmosphericWeather: {
        precipitation: { severityLevel: 0 },
        lightning: { severityLevel: 0 },
        hail: { severityLevel: 0 },
      },
      averageWindCondition: {
        type: 'Tailwind',
        speed: 0,
      },
      ...weather,
    };
  }

  computeActualTime(airportFrom, airportTo) {
    let actual = this.baseTime;
    
    const originMaintenanceDelay = airportFrom?.plannedQuickMaintenance ? airportFrom.estimatedTurnaroundMinutes : 0;
    const originFuelingDelay = airportFrom?.plannedFueling ? airportFrom.estimatedFuelingMinutes : 0;
    actual += originMaintenanceDelay + originFuelingDelay;
    
    const destinationTraffic = airportTo?.airTrafficDensity ?? 1;
    const trafficDelay = Math.max(0, (destinationTraffic - 1) * (120 / 9));
    actual += trafficDelay;
    
    const weather = this.weather;
    const precipitationSeverity = weather.averageAtmosphericWeather.precipitation.severityLevel;
    const wind = weather.averageWindCondition;
    const windModifier = wind.type === 'Headwind'
      ? 1 + Math.min(0.35, (wind.speed / 100) * 0.14)
      : 1 - Math.min(0.25, (wind.speed / 100) * 0.1);
    const precipitationModifier = 1 + Math.min(0.25, precipitationSeverity * 0.02);
    
    const weatherAdjustedBase = this.baseTime * windModifier * precipitationModifier;
    const adjustment = weatherAdjustedBase - this.baseTime;
    actual += adjustment;
    
    this.actualTime = Math.max(0, Number(actual.toFixed(2)));
    return this.actualTime;
  }

  static minutesToHM(minutes) {
    const total = Math.max(0, Number(minutes) || 0);
    const hours = Math.floor(total / 60);
    const mins = Math.round(total % 60);
    return { hours, minutes: mins };
  }

  get baseTimeHM() {
    return Route.minutesToHM(this.baseTime);
  }

  get actualTimeHM() {
    return Route.minutesToHM(this.actualTime);
  }

  get baseTimeFormatted() {
    const { hours, minutes } = this.baseTimeHM;
    return `${hours}h ${minutes}m`;
  }

  get actualTimeFormatted() {
    const { hours, minutes } = this.actualTimeHM;
    return `${hours}h ${minutes}m`;
  }
}
