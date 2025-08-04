import { IRenderer } from './IRenderer';
import { IPhysicsSystem } from './IPhysicsSystem';
import { IWorldManager } from './IWorldManager';
import { IInputSystem } from './IInputSystem';
import { IAudioSystem } from './IAudioSystem';

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  enablePhysics?: boolean;
  enableAudio?: boolean;
  renderDistance?: number;
  chunkSize?: number;
  debugMode?: boolean;
}

export interface IVoxelEngine {
  initialize(options: EngineOptions): Promise<void>;
  update(deltaTime: number): void;
  render(): void;
  dispose(): void;
  
  // Mode switching
  setMode(mode: 'editor' | 'play'): void;
  getMode(): 'editor' | 'play';
  
  // System access
  getRenderer(): IRenderer;
  getPhysics(): IPhysicsSystem;
  getWorld(): IWorldManager;
  getInput(): IInputSystem;
  getAudio(): IAudioSystem;
  
  // Engine state
  isInitialized(): boolean;
  isRunning(): boolean;
  start(): void;
  stop(): void;
  pause(): void;
  resume(): void;
}