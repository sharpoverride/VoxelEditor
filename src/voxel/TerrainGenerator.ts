import { PerlinNoise } from '../utils/PerlinNoise';

export class TerrainGenerator {
  private noise: PerlinNoise;
  private seaLevel: number = 2; // water plane height

  // Tunable parameters for islands, channels, and rivers
  private islandRadius: number = 1200; // larger islands (~2400 diameter) and bigger water buffer to next land
  private islandWavesAmp: number = 0.35; // reduce small noisy peninsulas to keep islands more separated
  private islandWavesFreq: number = 0.003; // broad features, fewer nearby outcrops
  private baseScale: number = 0.018; // base terrain scale
  private detailScale: number = 0.06; // detail terrain scale
  private baseAmp: number = 16.0; // base terrain amplitude
  private detailAmp: number = 1.5; // detail amplitude

  // River parameters
  private riverFreq: number = 0.01; // lower frequency -> long meanders
  private riverWidth: number = 0.06; // normalized width around ridge line
  private riverDepth: number = 3.5; // how much to carve rivers
  // private _riverBankSandWidth: number = 1.2; // vertical tolerance for sand along rivers

  constructor(seed: number = 1337666) {
    this.noise = new PerlinNoise(seed);
  }

  // Island heightmap with wide navigable channels and river insets
  getVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
    const result = this.sampleHeightAndTags(worldX, worldZ);
    const surfaceY = Math.floor(result.height);

    // Island horizontal growth at level 1 above sea level:
    // If this position would be water at this Y, probabilistically extend nearby land
    if (worldY === this.seaLevel + 1) {
      if (surfaceY < worldY) {
        // Compute a per-location expansion radius in [1..6]
        const n = this.noise.fractalNoise2D(worldX * 0.07, worldZ * 0.07, 2, 0.5, 1.0); // 0..1
        const radius = 1 + Math.floor(Math.max(0, Math.min(0.999, n)) * 6);
        // Check neighborhood for existing land at or above sea level
        for (let dx = -radius; dx <= radius; dx++) {
          for (let dz = -radius; dz <= radius; dz++) {
            if (dx === 0 && dz === 0) continue;
            const neighbor = this.sampleHeightAndTags(worldX + dx, worldZ + dz);
            const neighborSurface = Math.floor(neighbor.height);
            if (neighborSurface >= this.seaLevel) {
              return 7; // sand to create extended beach at level +1
            }
          }
        }
      }
    }

    // Guaranteed beach ring: any land between sea level and +3 becomes sand
    if (worldY >= this.seaLevel && worldY <= this.seaLevel + 3 && worldY <= surfaceY) {
      return 7; // sand beach/shelf
    }

    // Below surface: stone/dirt layers
    if (worldY < surfaceY - 3) return 1; // stone
    if (worldY < surfaceY - 1) return 2; // dirt (subsurface)

    // Surface material assignment (explicit bands for clear beaches and green above)
    if (worldY === surfaceY) {
      // Force visible beaches at/near sea level
      if (surfaceY <= this.seaLevel + 2) {
        return 7; // sand on visible shoreline
      }
      // Green band above beaches for lush coastline
      if (surfaceY <= this.seaLevel + 5) {
        return 10; // green grass just above shore
      }
      // Higher elevations
      if (surfaceY >= this.seaLevel + 15) {
        return 1; // stone peaks
      }
      // Mid elevations default to topsoil/grass mix (use grass for better look)
      return 10;
    }

    // Air elsewhere (water handled by plane in renderer)
    return 0;
  }

  private sampleHeightAndTags(x: number, z: number): { height: number; isRiver: boolean } {
    // Large island mask with broad waves to keep wide water corridors
    const r = Math.sqrt(x * x + z * z);
    const radial = Math.max(0, 1 - Math.pow(r / this.islandRadius, 2));
    const waves = (Math.sin(x * this.islandWavesFreq) + Math.sin(z * this.islandWavesFreq) + 2) / 4; // 0..1
    let islandMask = Math.min(1, radial + this.islandWavesAmp * waves);
    // Sharpen island interior and suppress tiny specks
    islandMask = Math.pow(islandMask, 1.15);

    // Base terrain
    const base = this.noise.fractalNoise2D(x * this.baseScale, z * this.baseScale, 4, 0.5, 1.0); // 0..1
    const detail = this.noise.fractalNoise2D(x * this.detailScale, z * this.detailScale, 3, 0.6, 1.0) * this.detailAmp;
    let h = base * this.baseAmp + detail; // vertical relief prior to rivers

    // River mask: carve along noise ridgelines where noise ~ 0.5
    const rnoise = this.noise.fractalNoise2D(x * this.riverFreq, z * this.riverFreq, 5, 0.55, 1.0); // 0..1
    const distToCenter = Math.abs(rnoise - 0.5); // 0 at center line
    const riverProfile = Math.max(0, 1 - distToCenter / this.riverWidth); // bell around 0.5
    const riverCarve = riverProfile * this.riverDepth;
    const isRiver = riverProfile > 0.4; // tag voxels near river center for bank material

    // Apply island mask (keeps navigable water corridors where mask low)
    const height = this.seaLevel + 2.0 + (h - riverCarve) * islandMask;
    return { height, isRiver };
  }

  getGroundLevel(): number {
    return this.seaLevel;
  }

  // Public helper to query surface Y at a world X,Z
  getSurfaceY(x: number, z: number): number {
    const result = this.sampleHeightAndTags(x, z);
    return Math.floor(result.height);
  }
}
