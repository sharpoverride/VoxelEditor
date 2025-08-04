import * as CANNON from 'cannon-es';
import * as THREE from 'three';

export interface RaycastResult {
  hit: boolean;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  body?: CANNON.Body;
}

export interface VehicleConfig {
  mass: number;
  dimensions: THREE.Vector3;
  position: THREE.Vector3;
  material: CANNON.Material;
}

export interface BoatConfig extends VehicleConfig {
  buoyancy: number;
  waterDrag: number;
}

export interface PlaneConfig extends VehicleConfig {
  wingArea: number;
  liftCoefficient: number;
  dragCoefficient: number;
}

export interface IVehicle {
  getPosition(): THREE.Vector3;
  getRotation(): THREE.Quaternion;
  getVelocity(): THREE.Vector3;
  
  // Control interface
  setThrottle(value: number): void;
  setSteering(value: number): void;
  setBrake(value: number): void;
  
  // State
  isPlayerControlled(): boolean;
  setPlayerControl(enabled: boolean): void;
  destroy(): void;
}

export interface IBoat extends IVehicle {
  getBuoyancy(): number;
  getWaterLevel(): number;
  setWaveInteraction(enabled: boolean): void;
}

export interface IPlane extends IVehicle {
  getAltitude(): number;
  getAirspeed(): number;
  setFlaps(angle: number): void;
  setRudder(angle: number): void;
  setElevator(angle: number): void;
}

export interface IPhysicsSystem {
  // World physics
  step(deltaTime: number): void;
  setGravity(gravity: THREE.Vector3): void;
  getWorld(): CANNON.World;
  
  // Body management
  addRigidBody(body: CANNON.Body): void;
  removeRigidBody(body: CANNON.Body): void;
  
  // Collision detection
  raycast(from: THREE.Vector3, to: THREE.Vector3): RaycastResult[];
  
  // Vehicle physics
  createVehicle(config: VehicleConfig): IVehicle;
  createBoat(config: BoatConfig): IBoat;
  createPlane(config: PlaneConfig): IPlane;
  
  // System state
  dispose(): void;
}