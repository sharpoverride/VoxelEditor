import { Vector3, Color3 } from '@babylonjs/core';
import * as CANNON from 'cannon-es';
import { IWorldManager, Voxel, VoxelChunk, BoundingBox, WorldMetadata } from '../core/interfaces/IWorldManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { TerrainGenerator } from './TerrainGenerator';
import { BabylonRenderer } from '../rendering/BabylonRenderer';

export interface VoxelType {
  id: number;
  name: string;
  color: number;
  solid: boolean;
  transparent: boolean;
}

export interface VoxelPosition {
  x: number;
  y: number;
  z: number;
}

export interface BabylonChunk {
  x: number;
  y: number;
  z: number;
  voxels: Uint8Array;
  voxelInstanceData: Array<{ position: Vector3; voxelType: number; color: Color3 }>;
  generated: boolean;
  dirty: boolean;
}

export class BabylonVoxelWorld implements IWorldManager {
  private chunks: Map<string, BabylonChunk> = new Map();
  private physics: PhysicsWorld;
  private renderer: BabylonRenderer | null = null;
  
  // World configuration
  private readonly chunkSize = 16;
  private readonly worldHeight = 256;
  private readonly voxelSize = 0.5; // Smaller voxels for finer appearance
  
  // Voxel types
  private voxelTypes: Map<number, VoxelType> = new Map();
  
  // Terrain generation
  private terrain: TerrainGenerator;
  
  // Performance optimization
  private lastUpdatePosition: Vector3 | null = null;
  private updateThreshold = 10; // Update when camera moves 10 units
  
  constructor(physics: PhysicsWorld) {
    this.physics = physics;
    this.initializeVoxelTypes();
    this.terrain = new TerrainGenerator(1337666); // Fixed seed for consistent terrain
  }

  private initializeVoxelTypes(): void {
    // Define voxel types for island world with enhanced colors
    this.voxelTypes.set(0, {
      id: 0,
      name: 'air',
      color: 0x000000,
      solid: false,
      transparent: true
    });
    
    this.voxelTypes.set(1, {
      id: 1,
      name: 'stone',
      color: 0x666666, // Darker stone for better contrast
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(2, {
      id: 2,
      name: 'dirt',
      color: 0x8B4513, // Rich brown
      solid: true,
      transparent: false
    });
    
    // Repurpose id 3 to be dirt-like surface (formerly grass)
    this.voxelTypes.set(3, {
      id: 3,
      name: 'topsoil',
      color: 0x7A5230, // Brown topsoil/dirt-like
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(4, {
      id: 4,
      name: 'wood',
      color: 0xD2B48C, // Warm wood tone
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(5, {
      id: 5,
      name: 'deep_water',
      color: 0x1565C0, // Deep ocean blue
      solid: true, // Change to solid so water voxels render
      transparent: false
    });
    
    this.voxelTypes.set(6, {
      id: 6,
      name: 'water',
      color: 0x2196F3, // Clear water blue
      solid: true, // Change to solid so water voxels render
      transparent: false
    });
    
    this.voxelTypes.set(7, {
      id: 7,
      name: 'sand',
      color: 0xC2B280, // Light brown sand
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(8, {
      id: 8,
      name: 'clay_roof',
      color: 0xD32F2F, // Rich red clay
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(9, {
      id: 9,
      name: 'crops',
      color: 0x8BC34A, // Fresh green crops
      solid: false,
      transparent: true
    });

    // New true grass voxel with vibrant green
    this.voxelTypes.set(10, {
      id: 10,
      name: 'grass',
      color: 0x4CAF50, // Vibrant green grass
      solid: true,
      transparent: false
    });
  }

  // Interface methods
  getChunk(x: number, y: number, z: number): VoxelChunk | null {
    const chunkKey = this.getChunkKey(x, y, z);
    const chunk = this.chunks.get(chunkKey);

    if (chunk) {
      return {
        position: new Vector3(chunk.x, chunk.y, chunk.z) as any,
        size: this.chunkSize,
        voxels: new Uint16Array(chunk.voxels) as any,
        mesh: null, // Babylon.js uses ThinInstances instead of individual meshes
        isDirty: chunk.dirty,
        isLoaded: chunk.generated
      };
    }

    return null;
  }

  async loadChunk(x: number, y: number, z: number): Promise<VoxelChunk> {
    const chunkKey = this.getChunkKey(x, y, z);
    let chunk = this.chunks.get(chunkKey);
    
    if (!chunk) {
      await this.generateChunk(x, y, z);
      chunk = this.chunks.get(chunkKey);
    }
    
    if (!chunk) {
      throw new Error('Failed to load chunk');
    }

    return {
      position: new Vector3(chunk.x, chunk.y, chunk.z) as any,
      size: this.chunkSize,
      voxels: new Uint16Array(chunk.voxels) as any,
      mesh: null,
      isDirty: chunk.dirty,
      isLoaded: chunk.generated
    };
  }

  unloadChunk(x: number, y: number, z: number): void {
    const chunkKey = this.getChunkKey(x, y, z);
    const chunk = this.chunks.get(chunkKey);
    
    if (chunk) {
      // Clear this chunk's voxel instances from renderer
      if (this.renderer) {
        // We don't need to dispose individual meshes since we're using ThinInstances
        // The renderer will handle cleanup when regenerating instances
      }
      
      this.chunks.delete(chunkKey);
    }
  }

  setVoxelFromInterface(x: number, y: number, z: number, voxel: Voxel): void {
    const voxelType = this.voxelTypes.get(voxel.materialId)?.id || 0;
    this.setVoxelType(x, y, z, voxelType);
  }

  getVoxelFromInterface(x: number, y: number, z: number): Voxel | null {
    const voxelType = this.getVoxelType(x, y, z);
    const voxelTypeInfo = this.voxelTypes.get(voxelType);
    
    if (voxelTypeInfo) {
      return {
        materialId: voxelTypeInfo.id,
        color: new Color3().fromHexString('#' + voxelTypeInfo.color.toString(16).padStart(6, '0')) as any,
        properties: {
          hardness: 0,
          transparency: voxelTypeInfo.transparent ? 1 : 0,
          emission: 0,
          animated: false,
          fluid: false
        }
      };
    }

    return null;
  }

  removeVoxel(x: number, y: number, z: number): void {
    this.setVoxelType(x, y, z, 0);
  }

  setVoxelRegion(region: BoundingBox, voxels: Voxel[]): void {
    const startX = Math.floor(region.min.x);
    const startY = Math.floor(region.min.y);
    const startZ = Math.floor(region.min.z);
    const endX = Math.ceil(region.max.x);
    const endY = Math.ceil(region.max.y);
    const endZ = Math.ceil(region.max.z);

    const voxelIterator = voxels[Symbol.iterator]();

    for (let x = startX; x <= endX; x++) {
      for (let y = startY; y <= endY; y++) {
        for (let z = startZ; z <= endZ; z++) {
          const voxel = voxelIterator.next();
          if (voxel.done) { return; }
          this.setVoxelFromInterface(x, y, z, voxel.value);
        }
      }
    }
  }

  getVoxelRegion(region: BoundingBox): Voxel[] {
    const voxels: Voxel[] = [];

    const startX = Math.floor(region.min.x);
    const startY = Math.floor(region.min.y);
    const startZ = Math.floor(region.min.z);
    const endX = Math.ceil(region.max.x);
    const endY = Math.ceil(region.max.y);
    const endZ = Math.ceil(region.max.z);

    for (let x = startX; x <= endX; x++) {
      for (let y = startY; y <= endY; y++) {
        for (let z = startZ; z <= endZ; z++) {
          const voxel = this.getVoxelFromInterface(x, y, z);
          if (voxel) {
            voxels.push(voxel);
          }
        }
      }
    }
    
    return voxels;
  }

  getMetadata(): WorldMetadata {
    return {
      name: 'Babylon Voxel World',
      version: '2.0',
      created: new Date(),
      modified: new Date(),
      chunkSize: this.chunkSize,
      worldBounds: {
        min: new Vector3(-Infinity, -Infinity, -Infinity) as any,
        max: new Vector3(Infinity, Infinity, Infinity) as any
      },
      spawnPoint: new Vector3(0, 0, 0) as any,
      gameMode: 'creative'
    };
  }

  setMetadata(metadata: WorldMetadata): void {
    // For now, this doesn't modify any internal state, just a stub
  }

  // IWorldManager interface methods
  setVoxel(x: number, y: number, z: number, voxel: Voxel): void {
    this.setVoxelFromInterface(x, y, z, voxel);
  }

  getVoxel(x: number, y: number, z: number): Voxel | null {
    return this.getVoxelFromInterface(x, y, z);
  }

  setRenderDistance(distance: number): void {
    // Implement render distance logic if needed
  }

  private getChunkKey(x: number, y: number, z: number): string {
    return `${x},${y},${z}`;
  }

  private createChunk(chunkX: number, chunkY: number, chunkZ: number): BabylonChunk {
    const chunk: BabylonChunk = {
      x: chunkX,
      y: chunkY,
      z: chunkZ,
      voxels: new Uint8Array(this.chunkSize * this.chunkSize * this.chunkSize),
      voxelInstanceData: [],
      generated: false,
      dirty: true
    };
    
    return chunk;
  }

  private getVoxelIndex(x: number, y: number, z: number): number {
    return x + y * this.chunkSize + z * this.chunkSize * this.chunkSize;
  }

  async generateChunk(chunkX: number, chunkY: number, chunkZ: number): Promise<void> {
    const chunkKey = this.getChunkKey(chunkX, chunkY, chunkZ);
    let chunk = this.chunks.get(chunkKey);
    
    if (!chunk) {
      chunk = this.createChunk(chunkX, chunkY, chunkZ);
      this.chunks.set(chunkKey, chunk);
    }
    
    if (chunk.generated) {
      return;
    }
    
    // Island terrain generation
    for (let x = 0; x < this.chunkSize; x++) {
      for (let z = 0; z < this.chunkSize; z++) {
        for (let y = 0; y < this.chunkSize; y++) {
          const worldX = chunkX * this.chunkSize + x;
          const worldY = chunkY * this.chunkSize + y;
          const worldZ = chunkZ * this.chunkSize + z;
          
          const voxelIndex = this.getVoxelIndex(x, y, z);
          
          // Get voxel type from terrain generator
          const voxelType = this.terrain.getVoxelTypeAt(worldX, worldY, worldZ);
          
          chunk.voxels[voxelIndex] = voxelType;
        }
      }
    }
    
    chunk.generated = true;
    chunk.dirty = true;
    
    // Generate instance data for Babylon.js ThinInstances
    await this.generateChunkInstanceData(chunk);
  }

  private async generateChunkInstanceData(chunk: BabylonChunk): Promise<void> {
    if (!chunk.dirty) return;
    
    console.log(`Generating instance data for chunk ${chunk.x}, ${chunk.y}, ${chunk.z}`);
    
    // Clear previous instance data
    chunk.voxelInstanceData = [];
    
    // Debug counts to verify tinting behavior
    let greenTintCount = 0;
    let sandyCount = 0;
    
    // Surface-only instances: only add voxels with air above (to reduce counts)
    const isAirAbove = (lx: number, ly: number, lz: number): boolean => {
      const ny = ly + 1;
      if (ny >= this.chunkSize) return true; // top of chunk treated as exposed
      const idx = this.getVoxelIndex(lx, ny, lz);
      return chunk.voxels[idx] === 0;
    };

    for (let x = 0; x < this.chunkSize; x++) {
      for (let z = 0; z < this.chunkSize; z++) {
        for (let y = 0; y < this.chunkSize; y++) {
          const voxelIndex = this.getVoxelIndex(x, y, z);
          const voxelType = chunk.voxels[voxelIndex];
          if (voxelType === 0) continue;
          if (!isAirAbove(x, y, z)) continue;

          const voxelInfo = this.voxelTypes.get(voxelType);
          if (!voxelInfo) continue;
          
          const worldX = (chunk.x * this.chunkSize + x) * this.voxelSize;
          const worldY = (chunk.y * this.chunkSize + y) * this.voxelSize;
          const worldZ = (chunk.z * this.chunkSize + z) * this.voxelSize;
          
          // Default to uniform sandy for all voxels
          const sandy = new Color3().fromHexString('#' + (0xC2B280).toString(16));
          let finalColor = sandy;

          // Determine logical world coordinates (unscaled)
          const logicalY = chunk.y * this.chunkSize + y;
          const seaLevel = this.terrain.getGroundLevel();

          // Make grass (green) voxels at level 5 and higher (>= seaLevel + 5) use their green with a subtle tint
          if (voxelType === 10 && logicalY >= seaLevel + 5) {
            const grassBase = new Color3().fromHexString('#' + (0x4CAF50).toString(16));
            const variation = 0.06; // increase to make tint more visible
            const r = Math.max(0, Math.min(1, grassBase.r + (Math.random() - 0.5) * variation));
            const g = Math.max(0, Math.min(1, grassBase.g + (Math.random() - 0.5) * variation));
            const b = Math.max(0, Math.min(1, grassBase.b + (Math.random() - 0.5) * variation));
            finalColor = new Color3(r, g, b);
            greenTintCount++;
          } else {
            sandyCount++;
          }
          
          chunk.voxelInstanceData.push({
            position: new Vector3(worldX, worldY, worldZ),
            voxelType,
            color: finalColor
          });
        }
      }
    }
    
    chunk.dirty = false;
    console.log(`Generated ${chunk.voxelInstanceData.length} voxel instances for chunk (greenTint=${greenTintCount}, sandy=${sandyCount})`);
  }

  private hasVisibleFace(chunk: BabylonChunk, x: number, y: number, z: number): boolean {
    const directions = [
      [0, 1, 0], [0, -1, 0], // Up, Down
      [1, 0, 0], [-1, 0, 0], // Right, Left  
      [0, 0, 1], [0, 0, -1]  // Front, Back
    ];
    
    for (const [dx, dy, dz] of directions) {
      const neighborX = x + dx;
      const neighborY = y + dy;
      const neighborZ = z + dz;
      
      // Check if neighbor is air
      let neighborIsAir = true;
      
      if (neighborX >= 0 && neighborX < this.chunkSize &&
          neighborY >= 0 && neighborY < this.chunkSize &&
          neighborZ >= 0 && neighborZ < this.chunkSize) {
        const neighborIndex = this.getVoxelIndex(neighborX, neighborY, neighborZ);
        const neighborType = chunk.voxels[neighborIndex];
        neighborIsAir = neighborType === 0;
      }
      
      if (neighborIsAir) {
        return true; // At least one face is visible
      }
    }
    
    return false; // No visible faces
  }

  private updateRendererInstances(): void {
    if (!this.renderer) return;
    
    // Collect all voxel instance data from loaded chunks
    const allVoxelData: Array<{ position: Vector3; voxelType: number; color: Color3 }> = [];
    
    this.chunks.forEach(chunk => {
      if (chunk.generated && chunk.voxelInstanceData) {
        allVoxelData.push(...chunk.voxelInstanceData);
      }
    });
    
    // Update renderer with all instance data
    this.renderer.createVoxelInstances(allVoxelData);
  }

  // IWorldManager interface implementation
  updateChunkLoading(cameraPosition: any): void {
    // Convert camera position to Babylon.js Vector3 if needed
    const position = cameraPosition as Vector3;
    
    // Optimization: only update if camera moved significantly
    if (this.lastUpdatePosition && 
        Vector3.Distance(position, this.lastUpdatePosition) < this.updateThreshold) {
      return;
    }
    
    this.lastUpdatePosition = position.clone();
    
    const chunkX = Math.floor(position.x / (this.chunkSize * this.voxelSize));
    const chunkY = Math.floor(position.y / (this.chunkSize * this.voxelSize));
    const chunkZ = Math.floor(position.z / (this.chunkSize * this.voxelSize));
    
    const renderDistance = 8; // Larger render distance to see more islands and water
    let chunksGenerated = false;
    
    console.log(`Updating chunk loading around position ${chunkX}, ${chunkY}, ${chunkZ}`);
    
    // Generate chunks around camera with vertical range for water and islands
    for (let dx = -renderDistance; dx <= renderDistance; dx++) {
      for (let dy = -3; dy <= 4; dy++) { // Extended vertical range to include water depths and island heights
        for (let dz = -renderDistance; dz <= renderDistance; dz++) {
          const cx = chunkX + dx;
          const cy = chunkY + dy;
          const cz = chunkZ + dz;
          
          const chunkKey = this.getChunkKey(cx, cy, cz);
          if (!this.chunks.has(chunkKey)) {
            console.log(`Generating chunk at ${cx}, ${cy}, ${cz}`);
            this.generateChunk(cx, cy, cz);
            chunksGenerated = true;
          }
        }
      }
    }
    
    // Update renderer if chunks were generated
    if (chunksGenerated) {
      console.log('Updating renderer with new chunks');
      this.updateRendererInstances();
    }
  }

  dispose(): void {
    // Clear all chunks
    this.chunks.forEach(chunk => {
      // No individual mesh disposal needed for ThinInstances
    });
    
    this.chunks.clear();
  }

  // Public API methods
  setVoxelType(x: number, y: number, z: number, voxelType: number): void {
    const chunkX = Math.floor(x / this.chunkSize);
    const chunkY = Math.floor(y / this.chunkSize);
    const chunkZ = Math.floor(z / this.chunkSize);
    
    const chunkKey = this.getChunkKey(chunkX, chunkY, chunkZ);
    const chunk = this.chunks.get(chunkKey);
    
    if (chunk) {
      const localX = x - chunkX * this.chunkSize;
      const localY = y - chunkY * this.chunkSize;
      const localZ = z - chunkZ * this.chunkSize;
      
      const voxelIndex = this.getVoxelIndex(localX, localY, localZ);
      chunk.voxels[voxelIndex] = voxelType;
      chunk.dirty = true;
      
      // Regenerate instance data and refresh renderer immediately
      this.generateChunkInstanceData(chunk);
      this.updateRendererInstances();
    }
  }

  getVoxelType(x: number, y: number, z: number): number {
    const chunkX = Math.floor(x / this.chunkSize);
    const chunkY = Math.floor(y / this.chunkSize);
    const chunkZ = Math.floor(z / this.chunkSize);
    
    const chunkKey = this.getChunkKey(chunkX, chunkY, chunkZ);
    const chunk = this.chunks.get(chunkKey);
    
    if (chunk) {
      const localX = x - chunkX * this.chunkSize;
      const localY = y - chunkY * this.chunkSize;
      const localZ = z - chunkZ * this.chunkSize;
      
      const voxelIndex = this.getVoxelIndex(localX, localY, localZ);
      return chunk.voxels[voxelIndex];
    }
    
    return 0; // Air by default
  }

  getVoxelTypes(): Map<number, VoxelType> {
    return this.voxelTypes;
  }

  getChunkSize(): number {
    return this.chunkSize;
  }

  getVoxelSize(): number {
    return this.voxelSize;
  }

  // Set the renderer reference for ThinInstance updates
  setRenderer(renderer: BabylonRenderer): void {
    this.renderer = renderer;

    // Inform renderer about current voxel size and water level alignment
    this.renderer.setVoxelSize(this.voxelSize);
    // Lower water slightly (1 world unit) to expose beaches with smaller voxels
    this.renderer.setWaterLevelY(this.terrain.getGroundLevel() * this.voxelSize - 1.0);
    
    // Update renderer with existing chunk data
    this.updateRendererInstances();
  }
  
  // Get loaded chunks for debugging/monitoring
  getLoadedChunks(): BabylonChunk[] {
    return Array.from(this.chunks.values());
  }
  
  // Get statistics about the world
  getWorldStats(): {
    loadedChunks: number;
    totalVoxels: number;
    visibleVoxels: number;
  } {
    let totalVoxels = 0;
    let visibleVoxels = 0;
    
    this.chunks.forEach(chunk => {
      if (chunk.generated) {
        totalVoxels += this.chunkSize * this.chunkSize * this.chunkSize;
        visibleVoxels += chunk.voxelInstanceData.length;
      }
    });
    
    return {
      loadedChunks: this.chunks.size,
      totalVoxels,
      visibleVoxels
    };
  }

  // Helpers for gameplay systems
  isSolidAtWorld(x: number, y: number, z: number): boolean {
    // Convert from world units to voxel grid coordinates
    const vx = Math.floor(x / this.voxelSize);
    const vy = Math.floor(y / this.voxelSize);
    const vz = Math.floor(z / this.voxelSize);
    const type = this.terrain.getVoxelTypeAt(vx, vy, vz);
    const info = this.voxelTypes.get(type);
    return !!info && info.solid;
  }

  // Land-only solidity (excludes water types)
  isLandAtWorld(x: number, y: number, z: number): boolean {
    const vx = Math.floor(x / this.voxelSize);
    const vy = Math.floor(y / this.voxelSize);
    const vz = Math.floor(z / this.voxelSize);
    const type = this.terrain.getVoxelTypeAt(vx, vy, vz);
    // Exclude water-type voxels (5: deep_water, 6: water)
    if (type === 5 || type === 6) return false;
    const info = this.voxelTypes.get(type);
    return !!info && info.solid;
  }

  getVoxelWorldScale(): number {
    return this.voxelSize;
  }
}
