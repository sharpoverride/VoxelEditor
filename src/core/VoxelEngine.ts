import { IVoxelEngine, EngineOptions } from './interfaces/IVoxelEngine';
import { IRenderer } from './interfaces/IRenderer';
import { IPhysicsSystem } from './interfaces/IPhysicsSystem';
import { IWorldManager } from './interfaces/IWorldManager';
import { IInputSystem } from './interfaces/IInputSystem';
import { IAudioSystem } from './interfaces/IAudioSystem';
import { EventSystem, IEventSystem, EngineEvents } from './events/EventSystem';

export class VoxelEngine implements IVoxelEngine {
  private renderer: IRenderer | null = null;
  private physics: IPhysicsSystem | null = null;
  private world: IWorldManager | null = null;
  private input: IInputSystem | null = null;
  private audio: IAudioSystem | null = null;
  private eventSystem: IEventSystem;
  
  private mode: 'editor' | 'play' = 'editor';
  private initialized = false;
  private running = false;
  private paused = false;

  // Boat/camera control
  private boatController: any | null = null;
  private followBoatCamera: boolean = false;
  private lastCDown: boolean = false;
  
  private lastFrameTime = 0;
  private animationFrameId: number | null = null;
  
  // Performance tracking
  private frameCount = 0;
  private lastFPSUpdate = 0;
  private currentFPS = 0;
  
  constructor() {
    this.eventSystem = new EventSystem();
    this.setupErrorHandling();
  }

  async initialize(options: EngineOptions): Promise<void> {
    if (this.initialized) {
      throw new Error('Engine is already initialized');
    }

    try {
      console.log('Initializing Voxel Engine...');
      
      // Initialize systems in dependency order
      await this.initializeRenderer(options);
      
      if (options.enablePhysics !== false) {
        await this.initializePhysics(options);
      }
      
      await this.initializeWorld(options);
      await this.initializeInput(options);
      
      if (options.enableAudio !== false) {
        await this.initializeAudio(options);
      }
      
      this.initialized = true;
      this.eventSystem.emit(EngineEvents.ENGINE_INITIALIZED, { options });
      
      console.log('Voxel Engine initialized successfully');
    } catch (error) {
      console.error('Failed to initialize Voxel Engine:', error);
      this.eventSystem.emit(EngineEvents.ERROR, { error, context: 'initialization' });
      throw error;
    }
  }

  private async initializeRenderer(options: EngineOptions): Promise<void> {
    console.log('🎨 Initializing BabylonRenderer with canvas:', options.canvas);
    const { BabylonRenderer } = await import('../rendering/BabylonRenderer');
    console.log('⚡ BabylonRenderer class imported, creating instance...');
    this.renderer = new BabylonRenderer(options.canvas);
    console.log('✨ Babylon.js Renderer initialized with voxel instances');
    this.eventSystem.emit(EngineEvents.RENDERER_INITIALIZED);
  }

  private async initializePhysics(options: EngineOptions): Promise<void> {
    const { PhysicsWorld } = await import('../physics/PhysicsWorld');
    this.physics = new PhysicsWorld();
    console.log('Physics initialized');
    this.eventSystem.emit(EngineEvents.PHYSICS_INITIALIZED);
  }

  private async initializeWorld(options: EngineOptions): Promise<void> {
    const { BabylonVoxelWorld } = await import('../voxel/BabylonVoxelWorld');
    this.world = new BabylonVoxelWorld(this.physics as any);

    // Set the renderer reference for ThinInstance updates
    if (this.renderer && this.world && 'setRenderer' in this.world) {
      (this.world as any).setRenderer(this.renderer);
    }

    console.log('Babylon.js Voxel World initialized');
    this.eventSystem.emit(EngineEvents.WORLD_INITIALIZED);

    // Initialize boat after world and renderer are ready
    await this.initializeBoatIfNeeded();
  }

  private async initializeInput(options: EngineOptions): Promise<void> {
    const { InputManager } = await import('./InputManager');
    this.input = new InputManager(options.canvas);
    console.log('Input initialized');
    this.eventSystem.emit(EngineEvents.INPUT_INITIALIZED);
  }

  private async initializeAudio(options: EngineOptions): Promise<void> {
    // Placeholder for audio initialization
    // This will be implemented in a later task
    console.log('Audio initialization placeholder');
    this.eventSystem.emit(EngineEvents.AUDIO_INITIALIZED);
  }

  start(): void {
    if (!this.initialized) {
      throw new Error('Engine must be initialized before starting');
    }
    
    if (this.running) {
      console.warn('Engine is already running');
      return;
    }
    
    this.running = true;
    this.paused = false;
    this.lastFrameTime = performance.now();
    this.lastFPSUpdate = this.lastFrameTime;
    this.frameCount = 0;
    
    this.gameLoop();
    this.eventSystem.emit(EngineEvents.ENGINE_STARTED);
    
    console.log('Voxel Engine started');
  }

  stop(): void {
    if (!this.running) {
      return;
    }
    
    this.running = false;
    this.paused = false;
    
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    
    this.eventSystem.emit(EngineEvents.ENGINE_STOPPED);
    console.log('Voxel Engine stopped');
  }

  pause(): void {
    if (!this.running || this.paused) {
      return;
    }
    
    this.paused = true;
    this.eventSystem.emit(EngineEvents.ENGINE_PAUSED);
    console.log('Voxel Engine paused');
  }

  resume(): void {
    if (!this.running || !this.paused) {
      return;
    }
    
    this.paused = false;
    this.lastFrameTime = performance.now(); // Reset frame time to avoid large delta
    this.eventSystem.emit(EngineEvents.ENGINE_RESUMED);
    console.log('Voxel Engine resumed');
  }

  private gameLoop = (): void => {
    if (!this.running) {
      return;
    }
    
    const currentTime = performance.now();
    const deltaTime = (currentTime - this.lastFrameTime) / 1000; // Convert to seconds
    this.lastFrameTime = currentTime;
    
    // Update FPS counter
    this.frameCount++;
    if (currentTime - this.lastFPSUpdate >= 1000) {
      this.currentFPS = this.frameCount;
      this.frameCount = 0;
      this.lastFPSUpdate = currentTime;
    }
    
    this.eventSystem.emit(EngineEvents.FRAME_START, { deltaTime, fps: this.currentFPS });
    
    if (!this.paused) {
      this.update(deltaTime);
      // Babylon handles rendering in its own loop; avoid double-render to prevent tearing
      // this.render();
    }
    
    this.eventSystem.emit(EngineEvents.FRAME_END, { deltaTime, fps: this.currentFPS });
    
    this.animationFrameId = requestAnimationFrame(this.gameLoop);
  };

  update(deltaTime: number): void {
    // Process input without advancing the previous-state snapshot yet,
    // so isKeyJustPressed works correctly this frame.
    if (this.input) {
      // Toggle boat camera on 'C' using edge detection (independent of input.update order)
      const isCDown = (this.input as any).isKeyPressed ? (this.input as any).isKeyPressed('KeyC') : false;
      if (isCDown && !this.lastCDown) {
        this.followBoatCamera = !this.followBoatCamera;
      }
      this.lastCDown = !!isCDown;

      // Update free-fly camera only when not following boat
      if (this.renderer && 'updateCamera' in this.renderer && !this.followBoatCamera) {
        (this.renderer as any).updateCamera(this.input, deltaTime);
      }
    }

    // Update boat controller only when boat camera is active
    if (this.boatController && this.input && this.renderer && this.followBoatCamera) {
      this.boatController.update(deltaTime, this.input);

      // Update third-person follow camera
      const cam = this.renderer.getCamera();
      const boatPos = this.boatController.getPosition();
      const heading = this.boatController.getHeading();
      // Camera offset behind and above the boat
      const distance = 10;
      const height = 4;
      const offsetX = Math.sin(heading) * distance;
      const offsetZ = Math.cos(heading) * distance;
      cam.position.x = boatPos.x - offsetX;
      cam.position.y = boatPos.y + height;
      cam.position.z = boatPos.z - offsetZ;
      this.renderer.setCameraTarget(boatPos.x, boatPos.y + 1.5, boatPos.z);
    }
    
    // Update physics
    if (this.physics) {
      this.physics.step(deltaTime);
    }
    
    // Update world (chunk loading, etc.)
    if (this.world && this.renderer) {
      const camera = this.renderer.getCamera();
      if (camera) {
        this.world.updateChunkLoading(camera.position);
      }
    }

    // Now advance input state snapshot for next frame
    if (this.input) {
      this.input.update();
    }
  }

  render(): void {
    if (this.renderer) {
      const scene = this.renderer.getScene();
      const camera = this.renderer.getCamera();
      if (scene && camera) {
        this.renderer.render(scene, camera);
      }
    }
  }

  setMode(mode: 'editor' | 'play'): void {
    if (this.mode === mode) {
      return;
    }
    
    const previousMode = this.mode;
    this.mode = mode;
    
    this.eventSystem.emit(EngineEvents.MODE_CHANGED, { 
      previousMode, 
      currentMode: mode 
    });
    
    console.log(`Engine mode changed from ${previousMode} to ${mode}`);
  }

  getMode(): 'editor' | 'play' {
    return this.mode;
  }

  // System accessors
  getRenderer(): IRenderer {
    if (!this.renderer) {
      throw new Error('Renderer not initialized');
    }
    return this.renderer;
  }

  getPhysics(): IPhysicsSystem {
    if (!this.physics) {
      throw new Error('Physics system not initialized');
    }
    return this.physics;
  }

  getWorld(): IWorldManager {
    if (!this.world) {
      throw new Error('World manager not initialized');
    }
    return this.world;
  }

  getInput(): IInputSystem {
    if (!this.input) {
      throw new Error('Input system not initialized');
    }
    return this.input;
  }

  getAudio(): IAudioSystem {
    if (!this.audio) {
      throw new Error('Audio system not initialized');
    }
    return this.audio;
  }

  // State queries
  isInitialized(): boolean {
    return this.initialized;
  }

  isRunning(): boolean {
    return this.running;
  }

  isPaused(): boolean {
    return this.paused;
  }

  getCurrentFPS(): number {
    return this.currentFPS;
  }

  // Event system access
  getEventSystem(): IEventSystem {
    return this.eventSystem;
  }

  dispose(): void {
    console.log('Disposing Voxel Engine...');
    
    this.stop();
    
    // Dispose systems in reverse order
    if (this.audio) {
      this.audio.dispose();
      this.audio = null;
    }
    
    if (this.input) {
      this.input.dispose();
      this.input = null;
    }
    
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    
    if (this.physics) {
      this.physics.dispose();
      this.physics = null;
    }
    
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    
    this.eventSystem.clear();
    this.initialized = false;
    
    console.log('Voxel Engine disposed');
  }

  private async initializeBoatIfNeeded(): Promise<void> {
    if (!this.renderer || !this.world) return;
    const { BoatController } = await import('../vehicles/Boat');
    // Spawn near origin on water, avoiding islands handled by controller probe
    this.boatController = new BoatController(this.renderer as any, this.world as any);
  }

  private setupErrorHandling(): void {
    // Global error handling
    window.addEventListener('error', (event) => {
      this.eventSystem.emit(EngineEvents.ERROR, {
        error: event.error,
        context: 'global',
        message: event.message,
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno
      });
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.eventSystem.emit(EngineEvents.ERROR, {
        error: event.reason,
        context: 'unhandled_promise_rejection'
      });
    });
  }
}