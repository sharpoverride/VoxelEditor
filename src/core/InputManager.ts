import * as THREE from 'three';
import { 
  IInputSystem, 
  KeyboardState, 
  MouseState, 
  TouchState, 
  GamepadState
} from './interfaces/IInputSystem';

export interface InputState {
  keys: { [key: string]: boolean };
  mouse: {
    x: number;
    y: number;
    deltaX: number;
    deltaY: number;
    buttons: { [button: number]: boolean };
    wheel: number;
  };
  pointerLocked: boolean;
}

export class InputManager implements IInputSystem {
  private canvas: HTMLCanvasElement;
  private state!: InputState;
  private previousState!: InputState;
  private previousMouseX: number = 0;
  private previousMouseY: number = 0;
  private keyBindings: Map<string, string> = new Map();
  
  // Event listeners
  private keyDownListener!: (event: KeyboardEvent) => void;
  private keyUpListener!: (event: KeyboardEvent) => void;
  private mouseDownListener!: (event: MouseEvent) => void;
  private mouseUpListener!: (event: MouseEvent) => void;
  private mouseMoveListener!: (event: MouseEvent) => void;
  private mouseWheelListener!: (event: WheelEvent) => void;
  private pointerLockChangeListener!: () => void;
  private contextMenuListener!: (event: Event) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.initializeState();
    this.setupEventListeners();
  }

  private initializeState(): void {
    this.state = {
      keys: {},
      mouse: {
        x: 0,
        y: 0,
        deltaX: 0,
        deltaY: 0,
        buttons: {},
        wheel: 0
      },
      pointerLocked: false
    };
    
    // Deep copy for previous state tracking
    this.previousState = JSON.parse(JSON.stringify(this.state));
  }

  private setupEventListeners(): void {
    // Keyboard events
    this.keyDownListener = this.onKeyDown.bind(this);
    this.keyUpListener = this.onKeyUp.bind(this);
    document.addEventListener('keydown', this.keyDownListener);
    document.addEventListener('keyup', this.keyUpListener);

    // Mouse events
    this.mouseDownListener = this.onMouseDown.bind(this);
    this.mouseUpListener = this.onMouseUp.bind(this);
    this.mouseMoveListener = this.onMouseMove.bind(this);
    this.mouseWheelListener = this.onMouseWheel.bind(this);
    
    this.canvas.addEventListener('mousedown', this.mouseDownListener);
    document.addEventListener('mouseup', this.mouseUpListener);
    document.addEventListener('mousemove', this.mouseMoveListener);
    this.canvas.addEventListener('wheel', this.mouseWheelListener);

    // Pointer lock events
    this.pointerLockChangeListener = this.onPointerLockChange.bind(this);
    document.addEventListener('pointerlockchange', this.pointerLockChangeListener);

    // Prevent context menu
    this.contextMenuListener = (event: Event) => event.preventDefault();
    this.canvas.addEventListener('contextmenu', this.contextMenuListener);

    // Request pointer lock on canvas click
    this.canvas.addEventListener('click', (event) => {
      if (!this.state.pointerLocked) {
        event.preventDefault();
        this.requestPointerLock();
      }
    });
  }

  private onKeyDown(event: KeyboardEvent): void {
    this.state.keys[event.code] = true;
    
    // Prevent default behavior for certain keys
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.state.keys[event.code] = false;
  }

  private onMouseDown(event: MouseEvent): void {
    this.state.mouse.buttons[event.button] = true;
    event.preventDefault();
  }

  private onMouseUp(event: MouseEvent): void {
    this.state.mouse.buttons[event.button] = false;
  }

  private onMouseMove(event: MouseEvent): void {
    if (this.state.pointerLocked) {
      // Use movementX/Y for pointer locked mode
      this.state.mouse.deltaX = event.movementX || 0;
      this.state.mouse.deltaY = event.movementY || 0;
    } else {
      // Use regular mouse coordinates
      const rect = this.canvas.getBoundingClientRect();
      this.state.mouse.x = event.clientX - rect.left;
      this.state.mouse.y = event.clientY - rect.top;
      
      this.state.mouse.deltaX = this.state.mouse.x - this.previousMouseX;
      this.state.mouse.deltaY = this.state.mouse.y - this.previousMouseY;
    }
    
    this.previousMouseX = this.state.mouse.x;
    this.previousMouseY = this.state.mouse.y;
  }

  private onMouseWheel(event: WheelEvent): void {
    this.state.mouse.wheel = event.deltaY;
    event.preventDefault();
  }

  private onPointerLockChange(): void {
    this.state.pointerLocked = document.pointerLockElement === (this.canvas as unknown as Element);
  }

  // IInputSystem interface implementation
  update(): void {
    // Store previous state for "just pressed" detection
    this.previousState = JSON.parse(JSON.stringify(this.state));
    
    // Note: Don't reset mouse deltas here - they need to persist for camera reading
    // Mouse deltas will be reset after camera processing
    this.state.mouse.wheel = 0;
  }

  dispose(): void {
    // Remove all event listeners
    document.removeEventListener('keydown', this.keyDownListener);
    document.removeEventListener('keyup', this.keyUpListener);
    
    this.canvas.removeEventListener('mousedown', this.mouseDownListener);
    document.removeEventListener('mouseup', this.mouseUpListener);
    document.removeEventListener('mousemove', this.mouseMoveListener);
    this.canvas.removeEventListener('wheel', this.mouseWheelListener);
    
    document.removeEventListener('pointerlockchange', this.pointerLockChangeListener);
    this.canvas.removeEventListener('contextmenu', this.contextMenuListener);
    
    // Exit pointer lock if active
    if (this.state.pointerLocked) {
      document.exitPointerLock();
    }
  }

  // Public API methods
  isKeyPressed(keyCode: string): boolean {
    return !!this.state.keys[keyCode];
  }

  isMouseButtonPressed(button: number): boolean {
    return !!this.state.mouse.buttons[button];
  }

  getMousePosition(): { x: number; y: number } {
    return { x: this.state.mouse.x, y: this.state.mouse.y };
  }

  getMouseDelta(): { x: number; y: number } {
    return { x: this.state.mouse.deltaX, y: this.state.mouse.deltaY };
  }

  getMouseWheel(): number {
    return this.state.mouse.wheel;
  }

  isPointerLocked(): boolean {
    return this.state.pointerLocked;
  }

  requestPointerLock(): void {
    this.canvas.requestPointerLock();
  }

  exitPointerLock(): void {
    document.exitPointerLock();
  }

  // Helper methods for common key combinations
  isMovingForward(): boolean {
    return this.isKeyPressed('KeyW') || this.isKeyPressed('ArrowUp');
  }

  isMovingBackward(): boolean {
    return this.isKeyPressed('KeyS') || this.isKeyPressed('ArrowDown');
  }

  isMovingLeft(): boolean {
    return this.isKeyPressed('KeyA') || this.isKeyPressed('ArrowLeft');
  }

  isMovingRight(): boolean {
    return this.isKeyPressed('KeyD') || this.isKeyPressed('ArrowRight');
  }

  isJumping(): boolean {
    return this.isKeyPressed('Space');
  }

  isCrouching(): boolean {
    return this.isKeyPressed('ShiftLeft') || this.isKeyPressed('ShiftRight');
  }

  isRunning(): boolean {
    return this.isKeyPressed('ShiftLeft') || this.isKeyPressed('ShiftRight');
  }

  // Get the full input state (useful for debugging)
  getState(): InputState {
    return { ...this.state };
  }

  // Handle engine stop with Ctrl+C
  handleKeyboardShortcuts(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
      document.dispatchEvent(new CustomEvent('stopEngine'));
    }
  }

  bindKeyboardShortcuts(): void {
    document.addEventListener('keydown', this.handleKeyboardShortcuts.bind(this));
  }

  unbindKeyboardShortcuts(): void {
    document.removeEventListener('keydown', this.handleKeyboardShortcuts.bind(this));
  }

  // IInputSystem interface methods - additional required methods
  getKeyboardState(): KeyboardState {
    return this.state.keys;
  }

  getMouseState(): MouseState {
    return {
      position: new THREE.Vector2(this.state.mouse.x, this.state.mouse.y),
      deltaPosition: new THREE.Vector2(this.state.mouse.deltaX, this.state.mouse.deltaY),
      buttons: Object.values(this.state.mouse.buttons),
      wheel: this.state.mouse.wheel
    };
  }

  getTouchState(): TouchState {
    // Simplified touch state - not implemented for desktop
    return {
      touches: [],
      gestures: {
        pinchScale: 1,
        pinchDelta: 0,
        rotation: 0,
        rotationDelta: 0
      }
    };
  }

  getGamepadState(_index: number): GamepadState {
    // Simplified gamepad state - not implemented
    return {
      connected: false,
      axes: [],
      buttons: []
    };
  }

  isKeyJustPressed(key: string): boolean {
    return !!this.state.keys[key] && !this.previousState.keys[key];
  }

  isKeyJustReleased(key: string): boolean {
    return !this.state.keys[key] && !!this.previousState.keys[key];
  }

  isMouseButtonJustPressed(button: number): boolean {
    return !!this.state.mouse.buttons[button] && !this.previousState.mouse.buttons[button];
  }

  isMouseButtonJustReleased(button: number): boolean {
    return !this.state.mouse.buttons[button] && !!this.previousState.mouse.buttons[button];
  }

  setMouseSensitivity(_sensitivity: number): void {
    // No-op in this simplified InputManager
  }

  setKeyBinding(action: string, key: string): void {
    this.keyBindings.set(action, key);
  }

  getKeyBinding(action: string): string {
    return this.keyBindings.get(action) || '';
  }

  // Reset mouse deltas after camera processing
  resetMouseDeltas(): void {
    this.state.mouse.deltaX = 0;
    this.state.mouse.deltaY = 0;
  }
}
