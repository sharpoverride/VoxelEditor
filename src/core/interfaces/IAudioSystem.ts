import * as THREE from 'three';

export interface AudioConfig {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  enable3D: boolean;
}

export interface Sound {
  id: string;
  buffer: AudioBuffer;
  volume: number;
  loop: boolean;
  positional: boolean;
}

export interface IAudioSystem {
  // Audio management
  loadSound(id: string, url: string): Promise<void>;
  playSound(id: string, position?: THREE.Vector3): void;
  stopSound(id: string): void;
  pauseSound(id: string): void;
  
  // 3D Audio
  setListenerPosition(position: THREE.Vector3): void;
  setListenerOrientation(forward: THREE.Vector3, up: THREE.Vector3): void;
  
  // Configuration
  setConfig(config: AudioConfig): void;
  getConfig(): AudioConfig;
  
  // System state
  dispose(): void;
}