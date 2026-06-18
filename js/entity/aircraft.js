export default class Aircraft {
  constructor({ id, name = `Aircraft ${id}`, props = {} }) {
    this.id = id;
    this.name = name;

    this.totalHealth = props.totalHealth ?? 100;
    this.currentHealth = props.currentHealth ?? 100;
    this.decayingRate = props.decayingRate ?? 1;

    this.maximumFuelWeight = props.maximumFuelWeight ?? 12000;
    this.remainingFuelWeight = props.remainingFuelWeight ?? 8000;
    this.emptyAircraftWeight = props.emptyAircraftWeight ?? 40000;
    this.airlineCrewWeight = props.airlineCrewWeight ?? 330;
    this.passengerWeight = props.passengerWeight ?? 0;
    this.airlineEquipmentWeight = props.airlineEquipmentWeight ?? 50;
    this.passengerCargoWeight = props.passengerCargoWeight ?? 0;
    this.basicFCR = props.basicFCR ?? 2.8;
    this.actualFCR = props.actualFCR ?? this.basicFCR;
    this.requiredRunwayLength = props.requiredRunwayLength ?? 1800;
    this.averageCruisingSpeed = props.averageCruisingSpeed ?? 850;
  }

  get aircraftMechanicalIntegrity() {
    return Math.round((this.currentHealth / this.totalHealth) * 100);
  }

  get isGrounded() {
    return this.aircraftMechanicalIntegrity < 76;
  }

  get totalHumanWeight() {
    return this.airlineCrewWeight + this.passengerWeight;
  }

  get totalCargoWeight() {
    return this.airlineEquipmentWeight + this.passengerCargoWeight;
  }

  get totalWeight() {
    return this.emptyAircraftWeight + this.remainingFuelWeight + this.totalHumanWeight + this.totalCargoWeight;
  }

  updateActualFCR(route) {
    const base = this.basicFCR;
    const weightRatio = Math.max(0, (this.totalWeight - this.emptyAircraftWeight) / this.emptyAircraftWeight);
    const loadFactor = 1 + Math.min(1.5, weightRatio * 0.8);
    const precipitationSeverity = route?.weather?.averageAtmosphericWeather?.precipitation?.severityLevel ?? 0;
    const weatherFactor = 1 + Math.min(0.35, precipitationSeverity * 0.03);
    this.actualFCR = Number((base * loadFactor * weatherFactor).toFixed(3));
    return this.actualFCR;
  }

  updateHealthAfterFlight(route) {
    const durationHours = Math.max(0, (route?.actualTime ?? route?.baseTime ?? 0) / 60);
    const lightningSeverity = route?.weather?.averageAtmosphericWeather?.lightning?.severityLevel ?? 0;
    const hailSeverity = route?.weather?.averageAtmosphericWeather?.hail?.severityLevel ?? 0;
    const weatherDamagePerHour = lightningSeverity * 0.4 + hailSeverity * 0.3;
    const damage = durationHours * (this.decayingRate + weatherDamagePerHour);
    this.currentHealth = Math.max(0, this.currentHealth - damage);
    return this.currentHealth;
  }

  canLandAt(airport) {
    return airport && airport.airstripLength >= this.requiredRunwayLength;
  }
}
