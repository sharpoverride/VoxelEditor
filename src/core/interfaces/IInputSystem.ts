import * as THREE from 'three';

export interface KeyboardState {
  [key: string]: boolean;
}

export interface MouseState {
  position: THREE.Vector2;
  deltaPosition: THREE.Vector2;
  buttons: boolean[];
  wheel: number;
}

export interface TouchState {
  touches: TouchPoint[];
  gestures: GestureState;
}

export interface TouchPoint {
  id: number;
  position: THREE.Vector2;
  force: number;
}

export interface GestureState {
  pinchScale: number;
  pinchDelta: number;
  rotation: number;
  rotationDelta: number;
}

export interface GamepadState {
  connected: boolean;
  axes: number[];
  buttons: boolean[];
}

export interface IInputSystem {
  // Input state
  getKeyboardState(): KeyboardState;
  getMouseState(): MouseState;
  getTouchState(): TouchState;
  getGamepadState(index: number): GamepadState;
  
  // Event handling
  isKeyPressed(key: string): boolean;
  isKeyJustPressed(key: string): boolean;
  isKeyJustReleased(key: string): boolean;
  
  isMouseButtonPressed(button: number): boolean;
  isMouseButtonJustPressed(button: number): boolean;
  isMouseButtonJustReleased(button: number): boolean;
  
  // Input configuration
  setMouseSensitivity(sensitivity: number): void;
  setKeyBinding(action: string, key: string): void;
  getKeyBinding(action: string): string;
  
  // Pointer lock
  requestPointerLock(): void;
  exitPointerLock(): void;
  isPointerLocked(): boolean;
  
  // System management
  update(): void;
  dispose(): void;
}