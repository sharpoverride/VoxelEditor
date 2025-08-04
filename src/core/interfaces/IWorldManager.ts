import * as THREE from 'three';

export interface Voxel {
  materialId: number;
  color?: THREE.Color;
  properties?: VoxelProperties;
}

export interface VoxelProperties {
  hardness: number;
  transparency: number;
  emission: number;
  animated: boolean;
  fluid: boolean;
}

export interface VoxelChunk {
  position: THREE.Vector3;
  size: number;
  voxels: Uint16Array; // Material IDs
  mesh: THREE.Mesh | null;
  isDirty: boolean;
  isLoaded: boolean;
}

export interface BoundingBox {
  min: THREE.Vector3;
  max: THREE.Vector3;
}

export interface WorldMetadata {
  name: string;
  version: string;
  created: Date;
  modified: Date;
  chunkSize: number;
  worldBounds: BoundingBox;
  spawnPoint: THREE.Vector3;
  gameMode: 'creative' | 'survival';
}

export interface IWorldManager {
  // Chunk management
  getChunk(x: number, y: number, z: number): VoxelChunk | null;
  loadChunk(x: number, y: number, z: number): Promise<VoxelChunk>;
  unloadChunk(x: number, y: number, z: number): void;
  
  // Voxel operations
  setVoxel(x: number, y: number, z: number, voxel: Voxel): void;
  getVoxel(x: number, y: number, z: number): Voxel | null;
  removeVoxel(x: number, y: number, z: number): void;
  
  // Batch operations
  setVoxelRegion(region: BoundingBox, voxels: Voxel[]): void;
  getVoxelRegion(region: BoundingBox): Voxel[];
  
  // World management
  getMetadata(): WorldMetadata;
  setMetadata(metadata: WorldMetadata): void;
  
  // Streaming
  updateChunkLoading(cameraPosition: THREE.Vector3): void;
  setRenderDistance(distance: number): void;
  
  // System state
  dispose(): void;
}