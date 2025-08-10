import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { IWorldManager, Voxel, VoxelChunk, BoundingBox, WorldMetadata } from '../core/interfaces/IWorldManager';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { IslandGenerator } from './IslandGenerator';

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

export interface Chunk {
  x: number;
  y: number;
  z: number;
  voxels: Uint8Array;
  mesh?: THREE.Mesh;
  physicsBody?: CANNON.Body;
  generated: boolean;
  dirty: boolean;
}

export class VoxelWorld implements IWorldManager {
  private chunks: Map<string, Chunk> = new Map();
  private physics: PhysicsWorld;
  private scene: THREE.Scene | null = null;
  
  // World configuration
  private readonly chunkSize = 16;
  private readonly worldHeight = 256;
  private readonly voxelSize = 0.5; // Smaller voxels
  
  // Voxel types
  private voxelTypes: Map<number, VoxelType> = new Map();
  
  // Materials
  private voxelMaterial!: THREE.MeshLambertMaterial;
  
  // Island generation
  private islandGenerator: IslandGenerator;
  
  constructor(physics: PhysicsWorld) {
    this.physics = physics;
    this.initializeVoxelTypes();
    this.initializeMaterials();
    this.islandGenerator = new IslandGenerator(42); // Fixed seed for consistent world
  }

  private initializeVoxelTypes(): void {
    // Define voxel types for island world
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
      color: 0x808080,
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(2, {
      id: 2,
      name: 'dirt',
      color: 0x8B4513,
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(3, {
      id: 3,
      name: 'grass',
      color: 0x228B22,
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(4, {
      id: 4,
      name: 'wood',
      color: 0xDEB887,
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(5, {
      id: 5,
      name: 'deep_water',
      color: 0x1e3a8a,
      solid: false,
      transparent: true
    });
    
    this.voxelTypes.set(6, {
      id: 6,
      name: 'water',
      color: 0x3b82f6,
      solid: false,
      transparent: true
    });
    
    this.voxelTypes.set(7, {
      id: 7,
      name: 'sand',
      color: 0xC2B280,
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(8, {
      id: 8,
      name: 'clay_roof',
      color: 0xdc2626,
      solid: true,
      transparent: false
    });
    
    this.voxelTypes.set(9, {
      id: 9,
      name: 'crops',
      color: 0x16a34a,
      solid: false,
      transparent: true
    });
  }

  private initializeMaterials(): void {
    this.voxelMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true
    });
  }

  // Interface methods
  getChunk(x: number, y: number, z: number): VoxelChunk | null {
    const chunkKey = this.getChunkKey(x, y, z);
    const chunk = this.chunks.get(chunkKey);

    if (chunk) {
      return {
        position: new THREE.Vector3(chunk.x, chunk.y, chunk.z),
        size: this.chunkSize,
        voxels: new Uint16Array(chunk.voxels),
        mesh: chunk.mesh || null,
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
      position: new THREE.Vector3(chunk.x, chunk.y, chunk.z),
      size: this.chunkSize,
      voxels: new Uint16Array(chunk.voxels),
      mesh: chunk.mesh || null,
      isDirty: chunk.dirty,
      isLoaded: chunk.generated
    };
  }

  unloadChunk(x: number, y: number, z: number): void {
    const chunkKey = this.getChunkKey(x, y, z);
    const chunk = this.chunks.get(chunkKey);
    
    if (chunk) {
      if (chunk.mesh) {
        chunk.mesh.geometry.dispose();
        this.scene?.remove(chunk.mesh);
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
        color: new THREE.Color(voxelTypeInfo.color),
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
    // Assumes region is axis-aligned and start to end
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
      name: 'Voxel World',
      version: '1.0',
      created: new Date(),
      modified: new Date(),
      chunkSize: this.chunkSize,
      worldBounds: {
        min: new THREE.Vector3(-Infinity, -Infinity, -Infinity),
        max: new THREE.Vector3(Infinity, Infinity, Infinity)
      },
      spawnPoint: new THREE.Vector3(0, 0, 0),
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

  private createChunk(chunkX: number, chunkY: number, chunkZ: number): Chunk {
    const chunk: Chunk = {
      x: chunkX,
      y: chunkY,
      z: chunkZ,
      voxels: new Uint8Array(this.chunkSize * this.chunkSize * this.chunkSize),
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
    
    // Island-based terrain generation
    for (let x = 0; x < this.chunkSize; x++) {
      for (let z = 0; z < this.chunkSize; z++) {
        for (let y = 0; y < this.chunkSize; y++) {
          const worldX = chunkX * this.chunkSize + x;
          const worldY = chunkY * this.chunkSize + y;
          const worldZ = chunkZ * this.chunkSize + z;
          
          const voxelIndex = this.getVoxelIndex(x, y, z);
          
          // Get base terrain type from island generator
          let voxelType = this.islandGenerator.getVoxelTypeAt(worldX, worldY, worldZ);
          
          // Check for village structures
          const structures = this.islandGenerator.getStructuresAt(worldX, worldY, worldZ, this.chunkSize);
          for (const structure of structures) {
            const structureVoxel = this.islandGenerator.generateStructureVoxels(structure, worldX, worldY, worldZ);
            if (structureVoxel !== 0) {
              voxelType = structureVoxel;
              break; // First structure wins
            }
          }
          
          chunk.voxels[voxelIndex] = voxelType;
        }
      }
    }
    
    chunk.generated = true;
    chunk.dirty = true;
    
    // Generate mesh
    await this.generateChunkMesh(chunk);
  }

  private getHeightAt(x: number, z: number): number {
    return this.islandGenerator.getHeightAt(x, z);
  }

  private async generateChunkMesh(chunk: Chunk): Promise<void> {
    if (!chunk.dirty) return;
    
    const geometry = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    
    let vertexIndex = 0;
    
    for (let x = 0; x < this.chunkSize; x++) {
      for (let y = 0; y < this.chunkSize; y++) {
        for (let z = 0; z < this.chunkSize; z++) {
          const voxelIndex = this.getVoxelIndex(x, y, z);
          const voxelType = chunk.voxels[voxelIndex];
          
          if (voxelType === 0) continue; // Skip air
          
          const voxelInfo = this.voxelTypes.get(voxelType);
          if (!voxelInfo) continue;
          
          const worldX = (chunk.x * this.chunkSize + x) * this.voxelSize;
          const worldY = (chunk.y * this.chunkSize + y) * this.voxelSize;
          const worldZ = (chunk.z * this.chunkSize + z) * this.voxelSize;
          
          // Check each face to see if it should be rendered
          const faces = [
            { dir: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }, // Top
            { dir: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] }, // Bottom
            { dir: [1, 0, 0], corners: [[1, 0, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0]] }, // Right
            { dir: [-1, 0, 0], corners: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]] }, // Left
            { dir: [0, 0, 1], corners: [[1, 0, 1], [0, 0, 1], [0, 1, 1], [1, 1, 1]] }, // Front
            { dir: [0, 0, -1], corners: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] }  // Back
          ];
          
          faces.forEach(face => {
            const [dx, dy, dz] = face.dir;
            const neighborX = x + dx;
            const neighborY = y + dy;
            const neighborZ = z + dz;
            
            // Check if neighbor is solid
            let neighborSolid = true;
            if (neighborX >= 0 && neighborX < this.chunkSize &&
                neighborY >= 0 && neighborY < this.chunkSize &&
                neighborZ >= 0 && neighborZ < this.chunkSize) {
              const neighborIndex = this.getVoxelIndex(neighborX, neighborY, neighborZ);
              const neighborType = chunk.voxels[neighborIndex];
              neighborSolid = neighborType !== 0;
            }
            
            // Only render face if neighbor is not solid
            if (!neighborSolid) {
              const color = new THREE.Color(voxelInfo.color);
              
              // Add vertices for this face
              face.corners.forEach(corner => {
                vertices.push(
                  worldX + corner[0] * this.voxelSize,
                  worldY + corner[1] * this.voxelSize,
                  worldZ + corner[2] * this.voxelSize
                );
                colors.push(color.r, color.g, color.b);
              });
              
              // Add indices for two triangles
              indices.push(
                vertexIndex, vertexIndex + 1, vertexIndex + 2,
                vertexIndex, vertexIndex + 2, vertexIndex + 3
              );
              
              vertexIndex += 4;
            }
          });
        }
      }
    }
    
    if (vertices.length > 0) {
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      
      // Create or update mesh
      if (chunk.mesh) {
        chunk.mesh.geometry.dispose();
        chunk.mesh.geometry = geometry;
      } else {
        chunk.mesh = new THREE.Mesh(geometry, this.voxelMaterial);
        chunk.mesh.castShadow = true;
        chunk.mesh.receiveShadow = true;
        
        // Add to scene if available
        if (this.scene) {
          this.scene.add(chunk.mesh);
        }
      }
    }
    
    chunk.dirty = false;
  }

  // IWorldManager interface implementation
  updateChunkLoading(cameraPosition: THREE.Vector3): void {
    const chunkX = Math.floor(cameraPosition.x / (this.chunkSize * this.voxelSize));
    const chunkY = Math.floor(cameraPosition.y / (this.chunkSize * this.voxelSize));
    const chunkZ = Math.floor(cameraPosition.z / (this.chunkSize * this.voxelSize));
    
    const renderDistance = 3; // Load chunks within 3 chunk radius
    
    // Generate chunks around camera
    for (let dx = -renderDistance; dx <= renderDistance; dx++) {
      for (let dy = -1; dy <= 1; dy++) { // Limited Y range for now
        for (let dz = -renderDistance; dz <= renderDistance; dz++) {
          const cx = chunkX + dx;
          const cy = chunkY + dy;
          const cz = chunkZ + dz;
          
          const chunkKey = this.getChunkKey(cx, cy, cz);
          if (!this.chunks.has(chunkKey)) {
            this.generateChunk(cx, cy, cz);
          }
        }
      }
    }
  }

  dispose(): void {
    // Dispose of all chunk meshes and physics bodies
    this.chunks.forEach(chunk => {
      if (chunk.mesh) {
        chunk.mesh.geometry.dispose();
        if (chunk.mesh.material instanceof THREE.Material) {
          chunk.mesh.material.dispose();
        }
      }
      
      if (chunk.physicsBody) {
        this.physics.removeBody(chunk.physicsBody);
      }
    });
    
    this.chunks.clear();
    this.voxelMaterial.dispose();
  }

  // Public API methods
  getChunkMeshes(): THREE.Mesh[] {
    const meshes: THREE.Mesh[] = [];
    this.chunks.forEach(chunk => {
      if (chunk.mesh) {
        meshes.push(chunk.mesh);
      }
    });
    return meshes;
  }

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
      
      // Regenerate mesh
      this.generateChunkMesh(chunk);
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

  // Set the scene reference for automatic mesh management
  setScene(scene: THREE.Scene): void {
    this.scene = scene;
    
    // Add existing chunk meshes to the scene
    this.chunks.forEach(chunk => {
      if (chunk.mesh && this.scene) {
        this.scene.add(chunk.mesh);
      }
    });
  }
}
