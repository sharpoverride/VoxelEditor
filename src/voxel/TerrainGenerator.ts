import { PerlinNoise } from '../utils/PerlinNoise';

export class PlaygroundGenerator {
  private noise: PerlinNoise;
  private groundLevel: number = 8;

  constructor(seed: number = 12345) {
    this.noise = new PerlinNoise(seed);
  }

  // Get the voxel type at a specific world coordinate
  getVoxelTypeAt(worldX: number, worldY: number, worldZ: number): number {
    // Ground plane
    if (worldY < this.groundLevel) {
      return this.getGroundType(worldX, worldZ);
    }

    // Air above ground level
    if (worldY > this.groundLevel + 15) {
      return 0; // Air
    }

    // Generate playground structures above ground
    return this.generatePlaygroundStructures(worldX, worldY, worldZ);
  }

  private getGroundType(worldX: number, worldZ: number): number {
    // Create a checkerboard pattern with different colors
    const tileSize = 8;
    const tileX = Math.floor(worldX / tileSize);
    const tileZ = Math.floor(worldZ / tileSize);
    
    if ((tileX + tileZ) % 2 === 0) {
      return 3; // Grass (green)
    } else {
      return 7; // Sand (yellow)
    }
  }

  private generatePlaygroundStructures(worldX: number, worldY: number, worldZ: number): number {
    const localY = worldY - this.groundLevel;
    
    // Generate various playground structures
    
    // Colorful towers at regular intervals
    if (this.isInTowerArea(worldX, worldZ)) {
      return this.generateTower(worldX, localY, worldZ);
    }

    // Maze walls
    if (this.isInMazeArea(worldX, worldZ)) {
      return this.generateMaze(worldX, localY, worldZ);
    }

    // Random scattered blocks for climbing
    if (this.isClimbingBlock(worldX, localY, worldZ)) {
      return this.getRandomColorBlock();
    }

    // Platforms at different heights
    if (this.isPlatform(worldX, localY, worldZ)) {
      return 1; // Stone platforms
    }

    // Jungle gym structures
    if (this.isJungleGym(worldX, localY, worldZ)) {
      return 4; // Wood jungle gym
    }

    return 0; // Air
  }

  private isInTowerArea(worldX: number, worldZ: number): boolean {
    // Place towers every 20 blocks
    const spacing = 20;
    const towerX = Math.round(worldX / spacing) * spacing;
    const towerZ = Math.round(worldZ / spacing) * spacing;
    
    return Math.abs(worldX - towerX) <= 2 && Math.abs(worldZ - towerZ) <= 2;
  }

  private generateTower(worldX: number, localY: number, worldZ: number): number {
    const spacing = 20;
    const towerX = Math.round(worldX / spacing) * spacing;
    const towerZ = Math.round(worldZ / spacing) * spacing;
    
    const distFromCenter = Math.abs(worldX - towerX) + Math.abs(worldZ - towerZ);
    
    // Tower height varies by position
    const towerHeight = 8 + Math.abs(Math.sin(towerX * 0.1) * Math.cos(towerZ * 0.1)) * 6;
    
    if (localY <= towerHeight && distFromCenter <= 2) {
      // Different colors for different tower levels
      if (localY < 2) return 8; // Red base
      if (localY < 4) return 5; // Blue middle
      if (localY < 6) return 3; // Green upper
      return 7; // Yellow top
    }
    
    return 0;
  }

  private isInMazeArea(worldX: number, worldZ: number): boolean {
    // Create maze in a specific area
    return worldX >= 50 && worldX < 100 && worldZ >= 50 && worldZ < 100;
  }

  private generateMaze(worldX: number, localY: number, worldZ: number): number {
    if (localY > 3) return 0; // Maze walls are only 3 blocks high
    
    // Simple maze pattern
    const mazeX = worldX - 50;
    const mazeZ = worldZ - 50;
    
    // Create maze walls using a simple pattern
    if (mazeX % 6 === 0 || mazeZ % 6 === 0) {
      if ((mazeX % 12 === 0 && mazeZ % 6 !== 3) || (mazeZ % 12 === 0 && mazeX % 6 !== 3)) {
        return 1; // Stone maze walls
      }
    }
    
    return 0;
  }

  private isClimbingBlock(worldX: number, localY: number, worldZ: number): boolean {
    // Random climbing blocks using noise
    const density = this.noise.noise3D(worldX * 0.1, localY * 0.2, worldZ * 0.1);
    return density > 0.7 && localY > 0 && localY < 8;
  }

  private isPlatform(worldX: number, localY: number, worldZ: number): boolean {
    // Create platforms at specific heights and positions
    const platformHeight1 = 3;
    const platformHeight2 = 6;
    const platformHeight3 = 9;
    
    if (localY === platformHeight1 || localY === platformHeight2 || localY === platformHeight3) {
      const platformX = Math.floor(worldX / 10) * 10;
      const platformZ = Math.floor(worldZ / 10) * 10;
      
      return Math.abs(worldX - platformX - 5) <= 3 && Math.abs(worldZ - platformZ - 5) <= 3;
    }
    
    return false;
  }

  private isJungleGym(worldX: number, localY: number, worldZ: number): boolean {
    // Jungle gym in a specific area
    if (worldX >= -30 && worldX < -10 && worldZ >= -30 && worldZ < -10) {
      // Create monkey bars and climbing structures
      const structX = worldX + 30;
      const structZ = worldZ + 30;
      
      // Monkey bars (horizontal)
      if (localY === 4 && structZ % 4 === 0 && structX >= 2 && structX <= 18) {
        return true;
      }
      
      // Vertical supports
      if ((structX === 2 || structX === 18) && localY <= 6 && structZ % 4 === 0) {
        return true;
      }
      
      // Climbing wall
      if (structX === 10 && localY <= 8 && localY > 0) {
        return structZ % 2 === 0;
      }
    }
    
    return false;
  }

  private getRandomColorBlock(): number {
    const colors = [1, 2, 3, 4, 5, 6, 7, 8]; // All available block types
    return colors[Math.floor(Math.random() * colors.length)];
  }

  getGroundLevel(): number {
    return this.groundLevel;
  }
}
