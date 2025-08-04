import * as THREE from 'three';

export interface GraphicsQuality {
  shadowMapSize: number;
  maxLights: number;
  particleCount: number;
  lodDistance: number;
  enablePBR: boolean;
  enableSSAO: boolean;
}

export interface LODLevel {
  distance: number;
  quality: number;
}

export enum AAType {
  NONE = 'none',
  FXAA = 'fxaa',
  MSAA = 'msaa',
  TAA = 'taa'
}

export interface IRenderer {
  // Core rendering
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  resize(width: number, height: number): void;
  
  // Scene management
  getScene(): THREE.Scene;
  getCamera(): THREE.Camera;
  setCamera(camera: THREE.Camera): void;
  
  // Voxel-specific rendering
  setRenderDistance(distance: number): void;
  setLODLevels(levels: LODLevel[]): void;
  
  // Graphics settings
  setGraphicsQuality(quality: GraphicsQuality): void;
  enableShadows(enabled: boolean): void;
  setAntiAliasing(type: AAType): void;
  
  // Renderer state
  getRenderer(): THREE.WebGLRenderer;
  dispose(): void;
}