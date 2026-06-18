export default class Airport {
  constructor({ id, name, x, y, props = {} }) {
    this.id = id;
    this.name = name ?? `Airport ${id}`;
    this.x = x;
    this.y = y;

    this.fuelingCost = props.fuelingCost ?? 4.5;
    this.fuelingEfficiencyLevel = Math.max(1, Math.min(10, props.fuelingEfficiencyLevel ?? 1));
    this.maintenanceCompetencyLevel = Math.max(1, Math.min(10, props.maintenanceCompetencyLevel ?? 1));
    this.maintenanceEfficiencyLevel = Math.max(1, Math.min(10, props.maintenanceEfficiencyLevel ?? 1));
    this.maintenanceCost = props.maintenanceCost ?? 1200;
    this.airTrafficDensity = props.airTrafficDensity ?? 1;
    this.trafficDemand = props.trafficDemand ?? 100;
    this.airportCapacityLevel = props.airportCapacityLevel ?? 1;
    this.airstripLength = props.airstripLength ?? 2200;
    this.plannedStop = props.plannedStop ?? false;
    this.plannedFueling = props.plannedFueling ?? false;
    this.plannedQuickMaintenance = props.plannedQuickMaintenance ?? false;
    this.airlineServiceCustomerWeight = props.airlineServiceCustomerWeight ?? 0;
    this.airlineServiceCargoKg = props.airlineServiceCargoKg ?? 0;
    this.notes = props.notes ?? 'Starter airport node';
  }

  get maintenanceRecoveryRate() {
    return Math.min(100, this.maintenanceCompetencyLevel * 5);
  }

  get maintenanceTurnaroundMultiplier() {
    return Math.max(0.25, 1 / Math.max(1, this.maintenanceEfficiencyLevel));
  }

  get fuelingTurnaroundMultiplier() {
    return Math.max(0.25, 1 / Math.max(1, this.fuelingEfficiencyLevel));
  }

  get trafficImpactFactor() {
    return 1 + Math.max(0, this.airTrafficDensity - 1) * 0.08;
  }

  get estimatedTurnaroundMinutes() {
    const base = 30;
    return Math.max(1, Math.round(base * this.maintenanceTurnaroundMultiplier));
  }

  get estimatedFuelingMinutes() {
    const base = 20;
    return Math.max(1, Math.round(base * this.fuelingTurnaroundMultiplier));
  }

  static create(id, x, y) {
    return new Airport({ id, name: `Airport ${id}`, x, y });
  }

  static get averagePassengerWeight() {
    return 82;
  }

  get totalAirlineServiceKg() {
    return (this.airlineServiceCustomerWeight || 0) + (this.airlineServiceCargoKg || 0);
  }
}
