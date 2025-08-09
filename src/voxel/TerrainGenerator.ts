import { PerlinNoise } from '../utils/PerlinNoise';

export class TerrainGenerator {
  private noise: PerlinNoise;
  private seaLevel: number = 8; // water plane height

  constructor(seed: number = 1337666) {
    this.noise = new PerlinNoise(seed);
  }

  // Simple island heightmap with shoreline layering
  getVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
    const height = this.sampleIslandHeight(worldX, worldZ);
    const surfaceY = Math.floor(height);

    // Below surface: stone/dirt layers
    if (worldY < surfaceY - 3) return 1; // stone
    if (worldY < surfaceY - 1) return 2; // dirt

    // Shoreline ring and pastures
    if (worldY === this.seaLevel) return 7; // sand
    if (worldY === this.seaLevel + 1 || worldY === this.seaLevel + 2) {
      if (surfaceY >= worldY) return 3; // grass just above sand
    }

    // Inland surface
    if (worldY === surfaceY && surfaceY > this.seaLevel + 2) return 3;

    // Air elsewhere (water handled by plane in renderer)
    return 0;
  }

  private sampleIslandHeight(x: number, z: number): number {
    // Archipelago mask
    const r = Math.sqrt(x * x + z * z);
    const radial = Math.max(0, 1 - Math.pow(r / 400.0, 2));
    const waves = (Math.sin(x * 0.004) + Math.sin(z * 0.004) + 2) / 4; // 0..1
    const mask = Math.min(1, radial + 0.5 * waves);

    // Terrain base (fbm-like)
    const s = 0.02;
    const base = this.noise.fractalNoise2D(x * s, z * s, 4, 0.5, 1.0); // 0..1
    const detail = this.noise.fractalNoise2D(x * 0.08, z * 0.08, 3, 0.6, 1.0) * 1.2;

    const h = base * 14.0 + detail; // vertical relief
    return this.seaLevel + 2.0 + h * mask;
  }

  getGroundLevel(): number {
    return this.seaLevel;
  }
}
