
export interface IslandCenter {
  x: number; // voxel coords
  z: number; // voxel coords
  radius: number; // in voxels
}

export class SimpleTerrainGenerator {
  private seaLevel = 2; // voxel Y units
  private centers: IslandCenter[] = [];
  private minClearRadius = 50; // ensure enough clearance around the ship
  private islandMinR = 16; // min island radius in voxels
  private islandMaxR = 42; // max island radius in voxels
  private maxIslands = 20;

  constructor(shipWorldPos: { x: number; z: number }, voxelSize: number, seed: number = 1337) {
    const sx = Math.round(shipWorldPos.x / voxelSize);
    const sz = Math.round(shipWorldPos.z / voxelSize);
    this.centers = this.computeIslandCenters({ x: sx, z: sz }, seed);
  }

  getGroundLevel(): number {
    return this.seaLevel;
  }

  getIslandCenters(): IslandCenter[] {
    return this.centers.slice();
  }

  // Compute surface height at X,Z (seaLevel-1 if not on any island)
  getSurfaceY(x: number, z: number): number {
    let bestHeight = -Infinity;
    for (const c of this.centers) {
      const dx = x - c.x;
      const dz = z - c.z;
      const d2 = dx * dx + dz * dz;
      const r = c.radius;
      if (d2 <= r * r) {
        const d = Math.sqrt(d2);
        const t = 1 - d / r;
        const mound = Math.max(0, t);
        const height = this.seaLevel + 2 + mound * 12;
        if (height > bestHeight) bestHeight = height;
      }
    }
    if (bestHeight === -Infinity) return this.seaLevel - 1;
    return Math.floor(bestHeight);
  }

  // Simple circular island with a soft mound profile
  getVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
    const surfaceY = this.getSurfaceY(worldX, worldZ);
    if (surfaceY < this.seaLevel) return 0;

    if (worldY > surfaceY) return 0; // air above terrain

    // Materials
    if (worldY >= this.seaLevel && worldY <= this.seaLevel + 2) return 7; // sand beaches
    if (worldY < surfaceY - 2) return 1; // stone deeper
    if (worldY < surfaceY) return 2; // dirt subsurface
    if (worldY === surfaceY) return 10; // grass top

    return 0;
  }

  // Very simple radial placement: generate concentric rings
  private computeIslandCenters(origin: { x: number; z: number }, seed: number): IslandCenter[] {
    const rng = (() => {
      let s = seed >>> 0;
      return () => {
        s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
        return (s >>> 0) / 0xffffffff;
      };
    })();

    const centers: IslandCenter[] = [];

    const r0 = this.minClearRadius;
    const ringCount = 8;
    const ringStep = 120;

    let candidateIndex = 0;
    for (let ring = 0; ring < ringCount && centers.length < this.maxIslands; ring++) {
      const radius = r0 + ring * ringStep;
      const approxSpacing = 160;
      const count = Math.max(6, Math.floor((2 * Math.PI * radius) / approxSpacing));
      for (let i = 0; i < count && centers.length < this.maxIslands; i++) {
        const theta = (i / count) * Math.PI * 2 + ring * 0.37;
        candidateIndex++;
        if (candidateIndex % 3 !== 0 && ring > 0) continue;
        const cx = Math.round(origin.x + Math.cos(theta) * radius);
        const cz = Math.round(origin.z + Math.sin(theta) * radius);
        const r = Math.round(this.islandMinR + rng() * (this.islandMaxR - this.islandMinR));
        centers.push({ x: cx, z: cz, radius: r });
      }
    }

    while (centers.length < this.maxIslands) {
      const radius = r0 + ringCount * ringStep;
      const theta = centers.length * 0.8;
      const cx = Math.round(origin.x + Math.cos(theta) * radius);
      const cz = Math.round(origin.z + Math.sin(theta) * radius);
      const r = Math.round(this.islandMinR + rng() * (this.islandMaxR - this.islandMinR));
      centers.push({ x: cx, z: cz, radius: r });
    }

    return centers;
  }
}

