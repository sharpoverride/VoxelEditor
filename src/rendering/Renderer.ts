import * as THREE from 'three';
import { IRenderer, GraphicsQuality, LODLevel, AAType } from '../core/interfaces/IRenderer';

export class Renderer implements IRenderer {
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private canvas: HTMLCanvasElement;
  
  // Lighting
  private ambientLight!: THREE.AmbientLight;
  private directionalLight!: THREE.DirectionalLight;
  
  // Post-processing and effects
  private clock: THREE.Clock;
  
  // Camera controls
  private cameraSpeed: number = 10;
  private mouseSensitivity: number = 0.002;
  
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    
    this.initializeRenderer();
    this.initializeScene();
    this.initializeCamera();
    this.initializeLighting();
    
    this.handleResize();
    window.addEventListener('resize', this.handleResize.bind(this));
  }

  private initializeRenderer(): void {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    
    // Enable shadows
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Set color space and tone mapping for better visuals
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    
    // Enable physically correct lighting
    this.renderer.useLegacyLights = false;
  }

  private initializeScene(): void {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87CEEB); // Sky blue for water world
    this.scene.fog = new THREE.Fog(0xA4D3E8, 50, 500); // Light blue fog for ocean atmosphere
  }

  private initializeCamera(): void {
    this.camera = new THREE.PerspectiveCamera(
      75, // FOV
      window.innerWidth / window.innerHeight, // Aspect ratio
      0.1, // Near plane
      1000 // Far plane
    );
    
    // Set initial camera position to view islands - positioned above sea level looking towards likely island locations
    this.camera.position.set(32, 18, 32);
    this.camera.lookAt(64, 10, 64);
  }

  private initializeLighting(): void {
    // Ambient light for general illumination
    this.ambientLight = new THREE.AmbientLight(0x404040, 0.3);
    this.scene.add(this.ambientLight);
    
    // Directional light (sun)
    this.directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    this.directionalLight.position.set(50, 100, 50);
    this.directionalLight.castShadow = true;
    
    // Configure shadow properties
    this.directionalLight.shadow.mapSize.width = 2048;
    this.directionalLight.shadow.mapSize.height = 2048;
    this.directionalLight.shadow.camera.near = 0.1;
    this.directionalLight.shadow.camera.far = 500;
    this.directionalLight.shadow.camera.left = -50;
    this.directionalLight.shadow.camera.right = 50;
    this.directionalLight.shadow.camera.top = 50;
    this.directionalLight.shadow.camera.bottom = -50;
    
    this.scene.add(this.directionalLight);
  }

  private handleResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  }

  // IRenderer interface implementation
  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderer.render(scene || this.scene, camera || this.camera);
  }

  getScene(): THREE.Scene {
    return this.scene;
  }

  getCamera(): THREE.Camera {
    return this.camera;
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  dispose(): void {
    // Remove event listeners
    window.removeEventListener('resize', this.handleResize.bind(this));
    
    // Dispose of Three.js resources
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        if (object.geometry) {
          object.geometry.dispose();
        }
        if (object.material) {
          if (Array.isArray(object.material)) {
            object.material.forEach(material => material.dispose());
          } else {
            object.material.dispose();
          }
        }
      }
    });
    
    this.renderer.dispose();
  }

  // Additional utility methods
  setCameraPosition(x: number, y: number, z: number): void {
    this.camera.position.set(x, y, z);
  }

  setCameraTarget(x: number, y: number, z: number): void {
    this.camera.lookAt(x, y, z);
  }

  getRenderer(): THREE.WebGLRenderer {
    return this.renderer;
  }

  getDeltaTime(): number {
    return this.clock.getDelta();
  }

  getElapsedTime(): number {
    return this.clock.getElapsedTime();
  }

  // Camera movement methods
  updateCamera(input: any, deltaTime: number): void {
    if (!input) return;
    
    const moveSpeed = this.cameraSpeed * deltaTime;
    const direction = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    
    // Get camera direction vectors
    this.camera.getWorldDirection(direction);
    right.crossVectors(direction, up).normalize();
    
    // Movement
    if (input.isMovingForward && input.isMovingForward()) {
      this.camera.position.addScaledVector(direction, moveSpeed);
    }
    if (input.isMovingBackward && input.isMovingBackward()) {
      this.camera.position.addScaledVector(direction, -moveSpeed);
    }
    if (input.isMovingLeft && input.isMovingLeft()) {
      this.camera.position.addScaledVector(right, -moveSpeed);
    }
    if (input.isMovingRight && input.isMovingRight()) {
      this.camera.position.addScaledVector(right, moveSpeed);
    }
    if (input.isJumping && input.isJumping()) {
      this.camera.position.y += moveSpeed;
    }
    if (input.isCrouching && input.isCrouching()) {
      this.camera.position.y -= moveSpeed;
    }
    
    // Mouse look - only when pointer is locked
    if (input.isPointerLocked && input.isPointerLocked()) {
      const mouseDelta = input.getMouseDelta();
      if (mouseDelta && (mouseDelta.x !== 0 || mouseDelta.y !== 0)) {
        // Horizontal rotation (yaw) - rotate around world Y axis
        this.camera.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), -mouseDelta.x * this.mouseSensitivity);
        
        // Vertical rotation (pitch) - rotate around local X axis with limits
        const euler = new THREE.Euler(0, 0, 0, 'YXZ');
        euler.setFromQuaternion(this.camera.quaternion);
        euler.x -= mouseDelta.y * this.mouseSensitivity;
        // Clamp pitch to prevent camera flipping
        euler.x = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, euler.x));
        this.camera.quaternion.setFromEuler(euler);
      }
    }
    
    // Reset mouse deltas after processing
    if (input.resetMouseDeltas) {
      input.resetMouseDeltas();
    }
  }

  // IRenderer interface methods for scene management
  addToScene(object: THREE.Object3D): void {
    this.scene.add(object);
  }

  removeFromScene(object: THREE.Object3D): void {
    this.scene.remove(object);
  }

  // Additional IRenderer interface methods
  setCamera(camera: THREE.Camera): void {
    this.camera = camera as THREE.PerspectiveCamera;
  }

  setRenderDistance(_distance: number): void {
    // Implement render distance logic if needed for voxel culling
  }

  setLODLevels(_levels: LODLevel[]): void {
    // Implement LOD logic if needed for voxel rendering
  }

  setGraphicsQuality(_quality: GraphicsQuality): void {
    // Implement graphics quality settings
  }

  enableShadows(enabled: boolean): void {
    this.renderer.shadowMap.enabled = enabled;
    this.directionalLight.castShadow = enabled;
  }

  setAntiAliasing(_type: AAType): void {
    // Anti-aliasing configuration - would require renderer recreation
    // for now, this is a stub
  }
}
