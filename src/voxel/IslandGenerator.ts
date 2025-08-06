import { PerlinNoise } from '../utils/PerlinNoise';

export interface Island {
  centerX: number;
  centerZ: number;
  radius: number;
  area: number;
  hasVillage: boolean;
  villageStructures: VillageStructure[];
}

export interface VillageStructure {
  x: number;
  y: number;
  z: number;
  type: 'house' | 'well' | 'farm' | 'dock' | 'tower';
  width: number;
  height: number;
  depth: number;
}

export class IslandGenerator {
  private noise: PerlinNoise;
  private seed: number;
  private seaLevel: number = 8;
  private minIslandSize: number = 50; // Minimum area for village generation
  
  // Island detection cache
  private islandCache = new Map<string, Island[]>();
  private detectedIslands = new Map<string, Island>();

  constructor(seed: number = 12345) {
    this.seed = seed;
    this.noise = new PerlinNoise(seed);
  }

  // Generate height at world coordinates using Perlin noise
  getHeightAt(worldX: number, worldZ: number): number {
    const scale = 0.01;
    const islandScale = 0.003;
    const detailScale = 0.05;
    
    // Create archipelago pattern with large-scale noise
    const continentalNoise = this.noise.fractalNoise2D(worldX * islandScale, worldZ * islandScale, 3, 0.6, 1);
    
    // Add island clusters
    const islandNoise = this.noise.fractalNoise2D(worldX * scale, worldZ * scale, 4, 0.5, 1);
    
    // Add fine detail
    const detailNoise = this.noise.fractalNoise2D(worldX * detailScale, worldZ * detailScale, 2, 0.3, 1);
    
    // Combine noises to create island archipelago
    const baseHeight = continentalNoise * 0.6 + islandNoise * 0.3 + detailNoise * 0.1;
    
    // Convert to world height (sea level = 8)
    let height = this.seaLevel + baseHeight * 15;
    
    // Create more distinct islands by using a threshold
    if (baseHeight < -0.1) {
      height = this.seaLevel - 2; // Deep water
    } else if (baseHeight < 0.05) {
      height = this.seaLevel; // Shallow water/beach
    }
    
    return Math.max(this.seaLevel - 3, Math.floor(height));
  }

  // Get voxel type based on height and position
  getVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
    const height = this.getHeightAt(worldX, worldZ);
    
    if (worldY < this.seaLevel - 2) {
      return 5; // Deep water (dark blue)
    } else if (worldY < this.seaLevel) {
      return 6; // Water (blue)
    } else if (worldY < height - 3) {
      return 1; // Stone
    } else if (worldY < height - 1) {
      return 2; // Dirt
    } else if (worldY < height) {
      if (height <= this.seaLevel + 1) {
        return 7; // Sand (beach)
      } else {
        return 3; // Grass
      }
    } else {
      return 0; // Air
    }
  }

  // Detect islands in a chunk area
  detectIslandsInChunk(chunkX: number, chunkZ: number, chunkSize: number): Island[] {
    const chunkKey = `${chunkX},${chunkZ}`;
    
    if (this.islandCache.has(chunkKey)) {
      return this.islandCache.get(chunkKey)!;
    }

    const islands: Island[] = [];
    const visited = new Set<string>();
    const searchRadius = chunkSize * 2; // Search beyond chunk boundaries
    
    // Sample points within and around the chunk
    for (let x = chunkX * chunkSize - searchRadius; x < (chunkX + 1) * chunkSize + searchRadius; x += 4) {
      for (let z = chunkZ * chunkSize - searchRadius; z < (chunkZ + 1) * chunkSize + searchRadius; z += 4) {
        const key = `${x},${z}`;
        if (visited.has(key)) continue;
        
        const height = this.getHeightAt(x, z);
        if (height > this.seaLevel + 1) { // Found land
          const island = this.traceIsland(x, z, visited);
          if (island && island.area > 20) { // Only keep significant islands
            islands.push(island);
          }
        }
      }
    }

    // Cache the results
    this.islandCache.set(chunkKey, islands);
    return islands;
  }

  // Trace an island starting from a land point
  private traceIsland(startX: number, startZ: number, visited: Set<string>): Island | null {
    const queue = [{ x: startX, z: startZ }];
    const islandPoints: { x: number, z: number }[] = [];
    
    let minX = startX, maxX = startX;
    let minZ = startZ, maxZ = startZ;
    
    while (queue.length > 0) {
      const { x, z } = queue.shift()!;
      const key = `${x},${z}`;
      
      if (visited.has(key)) continue;
      visited.add(key);
      
      const height = this.getHeightAt(x, z);
      if (height <= this.seaLevel) continue; // Not land
      
      islandPoints.push({ x, z });
      
      // Update bounds
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
      
      // Add neighbors (4-directional)
      const neighbors = [
        { x: x + 4, z: z },
        { x: x - 4, z: z },
        { x: x, z: z + 4 },
        { x: x, z: z - 4 }
      ];
      
      for (const neighbor of neighbors) {
        const neighborKey = `${neighbor.x},${neighbor.z}`;
        if (!visited.has(neighborKey) && 
            Math.abs(neighbor.x - startX) < 100 && 
            Math.abs(neighbor.z - startZ) < 100) { // Limit search area
          queue.push(neighbor);
        }
      }
    }
    
    if (islandPoints.length < 5) return null; // Too small
    
    const centerX = (minX + maxX) / 2;
    const centerZ = (minZ + maxZ) / 2;
    const radius = Math.max(maxX - minX, maxZ - minZ) / 2;
    const area = islandPoints.length * 16; // Approximate area
    
    const hasVillage = area >= this.minIslandSize;
    const villageStructures = hasVillage ? this.generateVillage(centerX, centerZ, radius) : [];
    
    return {
      centerX,
      centerZ,
      radius,
      area,
      hasVillage,
      villageStructures
    };
  }

  // Generate village structures on an island
  private generateVillage(centerX: number, centerZ: number, radius: number): VillageStructure[] {
    const structures: VillageStructure[] = [];
    const villageRandom = this.seededRandom(this.seed + centerX * 1000 + centerZ);
    
    const numHouses = Math.min(8, Math.max(3, Math.floor(radius / 10)));
    const baseY = this.getHeightAt(centerX, centerZ);
    
    // Central well
    structures.push({
      x: centerX,
      y: baseY + 1,
      z: centerZ,
      type: 'well',
      width: 3,
      height: 4,
      depth: 3
    });
    
    // Houses around the center
    for (let i = 0; i < numHouses; i++) {
      const angle = (i / numHouses) * Math.PI * 2;
      const distance = radius * 0.3 + villageRandom() * radius * 0.4;
      const x = centerX + Math.cos(angle) * distance;
      const z = centerZ + Math.sin(angle) * distance;
      const y = this.getHeightAt(x, z);
      
      if (y > this.seaLevel + 1) {
        structures.push({
          x: Math.floor(x),
          y: y + 1,
          z: Math.floor(z),
          type: 'house',
          width: 5 + Math.floor(villageRandom() * 3),
          height: 4 + Math.floor(villageRandom() * 2),
          depth: 5 + Math.floor(villageRandom() * 3)
        });
      }
    }
    
    // Farms on larger islands
    if (radius > 20) {
      const numFarms = Math.floor(radius / 15);
      for (let i = 0; i < numFarms; i++) {
        const angle = villageRandom() * Math.PI * 2;
        const distance = radius * 0.6 + villageRandom() * radius * 0.3;
        const x = centerX + Math.cos(angle) * distance;
        const z = centerZ + Math.sin(angle) * distance;
        const y = this.getHeightAt(x, z);
        
        if (y > this.seaLevel + 2) {
          structures.push({
            x: Math.floor(x),
            y: y + 1,
            z: Math.floor(z),
            type: 'farm',
            width: 8 + Math.floor(villageRandom() * 4),
            height: 1,
            depth: 8 + Math.floor(villageRandom() * 4)
          });
        }
      }
    }
    
    // Dock if near water
    const dockAngle = villageRandom() * Math.PI * 2;
    const dockX = centerX + Math.cos(dockAngle) * radius * 0.8;
    const dockZ = centerZ + Math.sin(dockAngle) * radius * 0.8;
    const dockY = this.getHeightAt(dockX, dockZ);
    
    if (dockY <= this.seaLevel + 1) {
      structures.push({
        x: Math.floor(dockX),
        y: this.seaLevel,
        z: Math.floor(dockZ),
        type: 'dock',
        width: 6,
        height: 1,
        depth: 12
      });
    }
    
    return structures;
  }

  // Generate structure voxels
  generateStructureVoxels(structure: VillageStructure, localX: number, localY: number, localZ: number): number {
    const relX = localX - structure.x;
    const relY = localY - structure.y;
    const relZ = localZ - structure.z;
    
    // Check if we're within structure bounds
    if (relX < 0 || relX >= structure.width || 
        relY < 0 || relY >= structure.height || 
        relZ < 0 || relZ >= structure.depth) {
      return 0; // Air
    }
    
    switch (structure.type) {
      case 'house':
        return this.generateHouseVoxel(relX, relY, relZ, structure);
      case 'well':
        return this.generateWellVoxel(relX, relY, relZ, structure);
      case 'farm':
        return this.generateFarmVoxel(relX, relY, relZ, structure);
      case 'dock':
        return this.generateDockVoxel(relX, relY, relZ, structure);
      case 'tower':
        return this.generateTowerVoxel(relX, relY, relZ, structure);
      default:
        return 0;
    }
  }

  private generateHouseVoxel(x: number, y: number, z: number, structure: VillageStructure): number {
    const isWall = (x === 0 || x === structure.width - 1 || z === 0 || z === structure.depth - 1);
    const isRoof = (y === structure.height - 1);
    const isDoor = (x === Math.floor(structure.width / 2) && z === 0 && y < 2);
    
    if (isDoor) return 0; // Door opening
    if (isRoof) return 8; // Roof (red clay)
    if (isWall && y > 0) return 4; // Walls (wood)
    if (y === 0) return 1; // Floor (stone)
    return 0; // Interior air
  }

  private generateWellVoxel(x: number, y: number, z: number, structure: VillageStructure): number {
    const centerX = Math.floor(structure.width / 2);
    const centerZ = Math.floor(structure.depth / 2);
    const distFromCenter = Math.abs(x - centerX) + Math.abs(z - centerZ);
    
    if (distFromCenter === 1 && y < structure.height - 1) return 1; // Stone rim
    if (x === centerX && z === centerZ && y < structure.height - 2) return 6; // Water
    if (y === structure.height - 1 && distFromCenter <= 1) return 4; // Wood top
    return 0;
  }

  private generateFarmVoxel(x: number, y: number, z: number, structure: VillageStructure): number {
    if (y === 0) return 2; // Dirt base
    if ((x + z) % 4 === 0) return 9; // Crops (green)
    return 0;
  }

  private generateDockVoxel(x: number, y: number, z: number, structure: VillageStructure): number {
    return 4; // Wood planks
  }

  private generateTowerVoxel(x: number, y: number, z: number, structure: VillageStructure): number {
    const isWall = (x === 0 || x === structure.width - 1 || z === 0 || z === structure.depth - 1);
    if (isWall) return 1; // Stone
    return 0; // Hollow interior
  }

  private seededRandom(seed: number): () => number {
    let x = Math.sin(seed) * 10000;
    return () => {
      x = Math.sin(x) * 10000;
      return x - Math.floor(x);
    };
  }

  // Get all structures that might affect a world position
  getStructuresAt(worldX: number, worldY: number, worldZ: number, chunkSize: number = 16): VillageStructure[] {
    const chunkX = Math.floor(worldX / chunkSize);
    const chunkZ = Math.floor(worldZ / chunkSize);
    
    const structures: VillageStructure[] = [];
    
    // Check this chunk and neighboring chunks for structures
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const islands = this.detectIslandsInChunk(chunkX + dx, chunkZ + dz, chunkSize);
        for (const island of islands) {
          structures.push(...island.villageStructures);
        }
      }
    }
    
    return structures.filter(structure => {
      return worldX >= structure.x && worldX < structure.x + structure.width &&
             worldY >= structure.y && worldY < structure.y + structure.height &&
             worldZ >= structure.z && worldZ < structure.z + structure.depth;
    });
  }
}
