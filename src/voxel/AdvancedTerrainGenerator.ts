import { PerlinNoise } from '../utils/PerlinNoise';

// Deterministic 2D random function (from provided code)
function det_random_2d(seed: number, layers: number, layer: number, x: number, y: number): number {
    // merge coords with layers
    if (x % 2 == y % 2) {
        x = x * layers;
        y = y * layers;
        x = x + layer;
    } else {
        x = x * layers;
        y = y * layers;
        y = y + layer;
    }
    
    // compute
    let val = 0;

    // temporary vars for linear transformations
    let nx, ny;

    x += seed;
    
    // xor shuffle
    y ^= x;
    nx = x - y;
    ny = x + y - seed;
    x = nx;
    y = ny;
    x ^= y;

    // radius shuffle
    y ^= ((x * x) & -Math.abs(x)) * Math.sign(x);
    x ^= ((y * y) & -Math.abs(y)) * Math.sign(y);
    y ^= ((x * x) & -Math.abs(x)) * Math.sign(x);
    x ^= ((y * y) & -Math.abs(y)) * Math.sign(y);
    
    val = x ^ y ^ seed;
   
    // and return
    if (Math.floor(val / 997) % 2 == 0)
        val = ((997 + (val % 997)) % 997) / 997;
    else
        val = ((997 + (-val % 997)) % 997) / 997;
       
    return val;
}

const HALF_PI = Math.PI / 2;
const TWO_PI = Math.PI * 2;

function smoothf_norm(val: number): number {
    return Math.sin(val * HALF_PI);
}

// smooth function
function smoothf(val: number): number {
    let fixval = val * 2 - 1;
    let smoothval = smoothf_norm(fixval);
    let backval = (smoothval + 1) / 2;
    return backval;
}

// Cache for perlin noise
let pnoise_cache: Array<{ci: number, cj: number, cmseed: number, crsize: number, value: number}> = [];
let pnoise_cache_entries = 2000;

for (let k = 0; k < pnoise_cache_entries; ++k) {
    pnoise_cache.push({ ci : 0, cj : 0, cmseed : 0, crsize : 0, value : 0});
}

// Advanced perlin noise function
function pnoise(i: number, j: number, mseed: number, rsize: number): number {
    // check cache
    let hash = Math.abs(((rsize << 8) ^ (mseed << 4) ^ (i << 2) ^ (j) ^ (-1))) % pnoise_cache_entries;
    let def = pnoise_cache[hash];

    if (def.crsize === rsize && def.cmseed === mseed && def.ci === i && def.cj === j) {
        return def.value;
    }
    
    rsize = Math.floor(rsize);
    
    if (rsize === 0)
        return 0.5;
    
    i = Math.floor(i);
    j = Math.floor(j);

    let idrsize = Math.floor(i / rsize);
    let jdrsize = Math.floor(j / rsize);

    let tl_r = det_random_2d(mseed, 1, 0, idrsize, jdrsize);
    let tr_r = det_random_2d(mseed, 1, 0, idrsize + 1, jdrsize);
    let bl_r = det_random_2d(mseed, 1, 0, idrsize, jdrsize + 1);
    let br_r = det_random_2d(mseed, 1, 0, idrsize + 1, jdrsize + 1);
            
    let tl_x = Math.sin(TWO_PI * tl_r);
    let tr_x = Math.sin(TWO_PI * tr_r);
    let bl_x = Math.sin(TWO_PI * bl_r);
    let br_x = Math.sin(TWO_PI * br_r);

    let tl_y = Math.cos(TWO_PI * tl_r);
    let tr_y = Math.cos(TWO_PI * tr_r);
    let bl_y = Math.cos(TWO_PI * bl_r);
    let br_y = Math.cos(TWO_PI * br_r);
    
    let ceili = Math.ceil(i / rsize);
    if (ceili == idrsize)
        ceili++;

    let ceilj = Math.ceil(j / rsize);
    if (ceilj == jdrsize)
        ceilj++;

    let idr_r_size = idrsize * rsize;
    let jdr_r_size = jdrsize * rsize;

    let dx = (i - idr_r_size) / (ceili * rsize - idr_r_size);
    let dy = (j - jdr_r_size) / (ceilj * rsize - jdr_r_size);

    let dxm = dx - 1;
    let dym = dy - 1;

    let tl = (dx * tl_x) + (dy * tl_y);
    let tr = (dxm * tr_x) + (dy * tr_y);
    let bl = (dx * bl_x) + (dym * bl_y);
    let br = (dxm * br_x) + (dym * br_y);

    dx = smoothf(dx);
    dy = smoothf(dy);

    tl = smoothf_norm(tl);
    tr = smoothf_norm(tr);
    bl = smoothf_norm(bl);
    br = smoothf_norm(br);

    dxm = 1 - dx;
    dym = 1 - dy;

    let power = (tl * dxm + tr * dx) * dym + (bl * dxm + br * dx) * dy;
    let val = (power + 1) / 2;

    def.ci = i;
    def.cj = j;
    def.cmseed = mseed;
    def.crsize = rsize;
    def.value = val;
    
    return val;
}

export class AdvancedTerrainGenerator {
    private seed: number;
    private groundLevel: number = 8;

    constructor(seed: number = 1337666) {
        this.seed = seed;
    }

    // Get the voxel type at a specific world coordinate
    getVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
        // Use the advanced perlin noise for height generation with larger scale
        let height = pnoise(worldX, worldZ, this.seed, 40); // Increased scale for larger terrain features
        
        // Create more varied terrain with better height distribution
        let maxHeight = Math.floor(30 * height) + this.groundLevel; // More reasonable height variation
        
        // Add secondary noise for more interesting terrain
        let detailNoise = pnoise(worldX, worldZ, this.seed + 100, 10) * 3;
        maxHeight += Math.floor(detailNoise);

        if (worldY > maxHeight) return 0; // Air above terrain
        
        // Surface layer - vary based on height and position
        if (worldY === maxHeight) {
            if (maxHeight <= this.groundLevel - 2) {
                return 6; // Water for very low areas
            } else if (maxHeight <= this.groundLevel + 1) {
                return 7; // Sand for beaches and low areas
            } else if (maxHeight >= this.groundLevel + 15) {
                return 1; // Stone for mountain peaks
            } else {
                return 3; // Grass for normal terrain
            }
        }
        
        // Sub-surface layers
        if (worldY > maxHeight - 3) {
            return 2; // Dirt layer
        }
        
        // Deep underground
        return 1; // Stone base
    }

    // Add some variety with different terrain types
    getEnhancedVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
        // Base terrain
        let baseVoxel = this.getVoxelTypeAt(worldX, worldY, worldZ);
        
        // Add water at sea level and below
        if (baseVoxel === 0 && worldY <= this.groundLevel) {
            if (worldY <= this.groundLevel - 3) {
                return 5; // Deep water
            } else {
                return 6; // Shallow water
            }
        }
        
        // Add floating islands
        if (baseVoxel === 0 && worldY > this.groundLevel + 10) {
            let floatingNoise = pnoise(worldX, worldZ, this.seed + 1000, 80);
            let heightNoise = pnoise(worldX, worldY, this.seed + 1100, 20);
            
            if (floatingNoise > 0.7 && heightNoise > 0.6 && worldY < this.groundLevel + 30) {
                if (worldY === Math.floor(this.groundLevel + 15 + floatingNoise * 10)) {
                    return 3; // Grass on floating islands
                } else if (worldY < Math.floor(this.groundLevel + 15 + floatingNoise * 10)) {
                    return 2; // Dirt in floating islands
                }
            }
        }
        
        // Add caves in underground areas
        if (baseVoxel === 1 && worldY < this.groundLevel - 5) {
            let caveNoise1 = pnoise(worldX, worldY, this.seed + 2000, 12);
            let caveNoise2 = pnoise(worldY, worldZ, this.seed + 3000, 12);
            let caveNoise3 = pnoise(worldZ, worldX, this.seed + 4000, 12);
            
            if (caveNoise1 > 0.65 && caveNoise2 > 0.65 && caveNoise3 > 0.65) {
                return 0; // Cave air
            }
        }
        
        // Add ore deposits in stone
        if (baseVoxel === 1 && worldY < this.groundLevel) {
            let oreNoise = pnoise(worldX + worldY, worldZ + worldY, this.seed + 5000, 8);
            if (oreNoise > 0.88) {
                return 8; // Red ore (using clay_roof color)
            }
        }
        
        // Add trees on grass surfaces
        if (baseVoxel === 3) {
            let treeNoise = pnoise(worldX, worldZ, this.seed + 7000, 15);
            if (treeNoise > 0.85) {
                // Simple tree structure
                let treeHeight = Math.floor(3 + treeNoise * 5);
                for (let h = 1; h <= treeHeight; h++) {
                    if (worldY === this.getVoxelTypeAt(worldX, worldY - h, worldZ) + h) {
                        return 4; // Wood trunk
                    }
                }
            }
        }
        
        return baseVoxel;
    }

    getGroundLevel(): number {
        return this.groundLevel;
    }
}
