import {
  Engine,
  Scene,
  Vector3,
  HemisphericLight,
  DirectionalLight,
  MeshBuilder,
  StandardMaterial,
  Color3,
  Color4,
  CascadedShadowGenerator,
  PostProcess,
  UniversalCamera,
  Mesh
} from '@babylonjs/core';
import '@babylonjs/core/Materials/standardMaterial';
import '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import '@babylonjs/core/PostProcesses/postProcess';
import '@babylonjs/core/Materials/Textures/dynamicTexture';
import '@babylonjs/core/Meshes/instancedMesh';
import { IRenderer, GraphicsQuality, LODLevel, AAType } from '../core/interfaces/IRenderer';


export class BabylonRenderer implements IRenderer {
  private engine!: Engine;
  private scene!: Scene;
  private camera!: UniversalCamera;
  private canvas: HTMLCanvasElement;
  
  // Lighting
  private ambientLight!: HemisphericLight;
  private directionalLight!: DirectionalLight;
  private shadowGenerator!: CascadedShadowGenerator;
  
  // Voxel rendering with instanced meshes (replacing ThinInstances for now)
  private voxelBaseMesh!: Mesh;
  private voxelMaterial!: StandardMaterial;
  private voxelInstances: Map<number, Mesh[]> = new Map();
  
  // Post-processing
  private bloomEffect?: PostProcess;
  private ssaoEffect?: PostProcess;
  
  // Camera controls
  private cameraSpeed: number = 10;
  private mouseSensitivity: number = 0.002;
  private yaw: number = 0;
  private pitch: number = 0;
  
  // Performance monitoring
  private lastFrameTime: number = 0;
  private frameCount: number = 0;
  private fps: number = 0;
  
  constructor(canvas: HTMLCanvasElement) {
    console.log('🎯 BabylonRenderer constructor called with canvas:', canvas);
    console.log('Canvas dimensions:', canvas.width, 'x', canvas.height);
    
    this.canvas = canvas;
    
    try {
      console.log('🔄 Step 1: Initializing Babylon.js renderer...');
      this.initializeEngine();
      console.log('✅ Engine initialized');
      
      this.initializeScene();
      console.log('✅ Scene initialized');
      
      this.initializeCamera();
      console.log('✅ Camera initialized');
      
      this.initializeLighting();
      console.log('✅ Lighting initialized');
      
      this.initializeVoxelSystem();
      console.log('✅ Voxel system initialized');
      
      this.initializePostProcessing();
      console.log('✅ Post-processing initialized');
      
      // Test cube removed - rendering confirmed working
      // console.log('🧊 Creating test cube...');
      // this.createTestCube();
      
      this.handleResize();
      window.addEventListener('resize', this.handleResize.bind(this));
      
      // Start render loop
      console.log('🎬 Starting render loop...');
      this.engine.runRenderLoop(() => {
        this.updatePerformanceStats();
        this.scene.render();
      });
      
      console.log('🎉 Babylon.js renderer initialized successfully!');
      console.log('Scene has', this.scene.meshes.length, 'meshes');
      console.log('Camera position:', this.camera.position);
      console.log('Camera target:', this.camera.getTarget());
    } catch (error) {
      console.error('❌ Failed to initialize Babylon.js renderer:', error);
      throw error;
    }
  }

  private initializeEngine(): void {
    this.engine = new Engine(this.canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      doNotHandleContextLost: true,
      doNotHandleTouchAction: true,
      audioEngine: false
    });
    
    // Enable WebGL2 features
    this.engine.getCaps().instancedArrays = true;
    this.engine.getCaps().textureFloat = true;
    this.engine.getCaps().textureHalfFloat = true;
  }

  private initializeScene(): void {
    this.scene = new Scene(this.engine);
    
    // Soft sky and light fog for depth
    this.scene.clearColor = new Color4(0.52, 0.75, 0.95, 1.0);
    (this.scene as any).fogMode = (Scene as any).FOGMODE_EXP2 ?? undefined;
    (this.scene as any).fogDensity = 0.0006;
    (this.scene as any).fogColor = new Color3(0.52, 0.75, 0.95) as any;
    
    // Performance optimizations
    this.scene.skipPointerMovePicking = true;
  }

  private initializeCamera(): void {
    this.camera = new UniversalCamera(
      'camera',
      new Vector3(0, 18, -35),  // Start back and above waterline
      this.scene
    );
    
    this.camera.setTarget(new Vector3(0, 8, 0));  // Look towards center
    this.camera.fov = 75 * Math.PI / 180; // Convert degrees to radians
    this.camera.minZ = 0.1;
    this.camera.maxZ = 20000; // Longer view distance
    
    // Lock pointer on canvas click
    this.canvas.addEventListener('click', () => {
      this.canvas.requestPointerLock();
    });
    
    // Initial camera orientation based on position and target
    const direction = this.camera.getTarget().subtract(this.camera.position).normalize();
    this.yaw = Math.atan2(direction.x, direction.z);
    this.pitch = Math.asin(-direction.y);
    console.log('📷 Camera positioned at:', this.camera.position, 'looking at:', this.camera.getTarget());
  }

  private initializeLighting(): void {
    // Ambient hemisphere light
    this.ambientLight = new HemisphericLight(
      'ambientLight',
      new Vector3(0, 1, 0),
      this.scene
    );
    this.ambientLight.intensity = 0.3;
    this.ambientLight.diffuse = new Color3(0.8, 0.8, 1.0);
    this.ambientLight.specular = new Color3(0.2, 0.2, 0.3);
    this.ambientLight.groundColor = new Color3(0.3, 0.3, 0.4);
    
    // Directional sun light
    this.directionalLight = new DirectionalLight(
      'directionalLight',
      new Vector3(-0.5, -1, -0.5),
      this.scene
    );
    this.directionalLight.intensity = 1.0;
    this.directionalLight.diffuse = new Color3(1.0, 0.95, 0.8);
    this.directionalLight.specular = new Color3(1.0, 1.0, 1.0);
    
    // Enhanced shadow system with cascaded shadow maps
    this.shadowGenerator = new CascadedShadowGenerator(2048, this.directionalLight);
    this.shadowGenerator.bias = 0.001;
    this.shadowGenerator.normalBias = 0.02;
    this.shadowGenerator.darkness = 0.3;
    this.shadowGenerator.filteringQuality = CascadedShadowGenerator.QUALITY_HIGH;
    this.shadowGenerator.stabilizeCascades = true;
    this.shadowGenerator.lambda = 0.6;
    this.shadowGenerator.cascadeBlendPercentage = 0.1;
    
    // Configure cascade distances (using available properties)
    this.shadowGenerator.lambda = 0.8;
    this.shadowGenerator.autoCalcDepthBounds = true;
    
    // Enable soft shadows
    this.shadowGenerator.useContactHardeningShadow = true;
    this.shadowGenerator.contactHardeningLightSizeUVRatio = 0.05;
  }

  private initializeVoxelSystem(): void {
    // Voxel template
    this.voxelBaseMesh = MeshBuilder.CreateBox('voxelBase', { size: 1.0, updatable: false }, this.scene);
    this.voxelMaterial = new StandardMaterial('voxelMaterial', this.scene);
    this.voxelMaterial.diffuseColor = new Color3(0.8, 0.8, 0.8);
    this.voxelMaterial.specularColor = new Color3(0.1, 0.1, 0.1);

    this.voxelBaseMesh.receiveShadows = true;
    this.shadowGenerator.addShadowCaster(this.voxelBaseMesh);
    this.voxelBaseMesh.setEnabled(false);

    // Create a large water plane at sea level
    const water = MeshBuilder.CreateGround('water', { width: 4096, height: 4096, subdivisions: 1 }, this.scene);
    water.position.y = 8; // sea level
    const waterMat = new StandardMaterial('waterMat', this.scene);
    waterMat.diffuseColor = new Color3(0.06, 0.28, 0.55);
    waterMat.specularColor = new Color3(0.7, 0.8, 1.0);
    waterMat.alpha = 0.85;
    water.material = waterMat;
    water.receiveShadows = false;

    console.log('Voxel system and water initialized');
  }

  private initializePostProcessing(): void {
    // Skip complex post-processing for now to avoid shader compilation issues
    // These can be added later once the basic ThinInstance rendering is working
    console.log('Post-processing disabled for initial implementation');
  }

  private createTestCube(): void {
    // Create a simple test cube to verify rendering works
    const testCube = MeshBuilder.CreateBox('testCube', { size: 2 }, this.scene);
    testCube.position = new Vector3(0, 1, 0);
    
    const testMaterial = new StandardMaterial('testMaterial', this.scene);
    testMaterial.diffuseColor = new Color3(1, 0.5, 0); // Orange color
    testCube.material = testMaterial;
    
    testCube.receiveShadows = true;
    this.shadowGenerator.addShadowCaster(testCube);
    
    console.log('Test cube created successfully!');
  }

  private updatePerformanceStats(): void {
    const now = performance.now();
    this.frameCount++;
    
    if (now - this.lastFrameTime >= 1000) {
      this.fps = Math.round((this.frameCount * 1000) / (now - this.lastFrameTime));
      this.frameCount = 0;
      this.lastFrameTime = now;
    }
  }

  // Method to create voxel instances efficiently
  createVoxelInstances(voxelData: { position: Vector3; voxelType: number; color: Color3 }[]): void {
    console.log(`Creating ${voxelData.length} voxel instances...`);
    
    // Clear existing instances
    this.clearVoxelInstances();
    
    // Process all voxel data with higher limit for larger worlds
    const limitedData = voxelData.slice(0, 10000); // Much higher limit for water and landmasses
    
    const voxelMeshes: Mesh[] = [];
    
    limitedData.forEach((voxel, index) => {
      try {
        // Create individual voxel mesh
        const voxelMesh = this.voxelBaseMesh.clone(`voxel_${index}`);
        voxelMesh.position = voxel.position;
        
        // Apply material with color and special properties for water
        const material = this.voxelMaterial.clone(`voxelMaterial_${index}`);
        material.diffuseColor = voxel.color;
        
        // Special properties for different voxel types
        if (voxel.voxelType === 5 || voxel.voxelType === 6) {
          // Water blocks - shiny and reflective
          material.specularColor = new Color3(0.8, 0.8, 1.0);
          material.specularPower = 64;
          material.alpha = 0.9;
        } else if (voxel.voxelType === 4) {
          // Wood blocks - slightly shiny
          material.specularColor = new Color3(0.3, 0.2, 0.1);
          material.specularPower = 16;
        } else if (voxel.voxelType === 1) {
          // Stone blocks - matte finish
          material.specularColor = new Color3(0.2, 0.2, 0.2);
          material.specularPower = 8;
        } else {
          // Default material properties
          material.specularColor = new Color3(0.1, 0.1, 0.1);
          material.specularPower = 4;
        }
        
        voxelMesh.material = material;
        
        // Enable rendering
        voxelMesh.setEnabled(true);
        voxelMesh.receiveShadows = true;
        
        voxelMeshes.push(voxelMesh);
        
        // Add to shadow caster with throttling
        if (index < 20) { // Only first 20 cast shadows to avoid performance issues
          this.shadowGenerator.addShadowCaster(voxelMesh);
        }
      } catch (error) {
        console.error(`Failed to create voxel ${index}:`, error);
      }
    });
    
    this.voxelInstances.set(0, voxelMeshes);
    
    console.log(`Successfully created ${voxelMeshes.length} voxel instances`);
  }

  // Clean up instances for specific voxel types
  clearVoxelInstances(voxelTypes?: number[]): void {
    if (voxelTypes) {
      voxelTypes.forEach(type => {
        const meshes = this.voxelInstances.get(type);
        if (meshes) {
          meshes.forEach(mesh => {
            mesh.material?.dispose();
            mesh.dispose();
          });
          this.voxelInstances.delete(type);
        }
      });
    } else {
      // Clear all instances
      this.voxelInstances.forEach(meshes => {
        meshes.forEach(mesh => {
          mesh.material?.dispose();
          mesh.dispose();
        });
      });
      this.voxelInstances.clear();
    }
  }

  private handleResize(): void {
    this.engine.resize();
  }

  // IRenderer interface implementation
  render(): void {
    // Babylon.js handles rendering automatically in the render loop
    // This method is kept for interface compatibility
  }

  getScene(): any {
    return this.scene;
  }

  getCamera(): any {
    return this.camera;
  }

  resize(width: number, height: number): void {
    this.canvas.width = width;
    this.canvas.height = height;
    this.engine.resize();
  }

  dispose(): void {
    // Clear all voxel instances
    this.clearVoxelInstances();
    
    // Dispose materials and meshes
    this.voxelMaterial?.dispose();
    this.voxelBaseMesh?.dispose();
    
    // Dispose post-processing effects
    this.ssaoEffect?.dispose();
    this.bloomEffect?.dispose();
    
    // Dispose shadow generator
    this.shadowGenerator?.dispose();
    
    // Dispose scene and engine
    this.scene?.dispose();
    this.engine?.dispose();
    
    // Remove event listeners
    window.removeEventListener('resize', this.handleResize.bind(this));
  }

  // Additional utility methods
  setCameraPosition(x: number, y: number, z: number): void {
    this.camera.position.set(x, y, z);
  }

  setCameraTarget(x: number, y: number, z: number): void {
    this.camera.setTarget(new Vector3(x, y, z));
  }

  getRenderer(): any {
    return this.engine;
  }

  getDeltaTime(): number {
    return this.engine.getDeltaTime() / 1000;
  }

  getElapsedTime(): number {
    return this.engine.getTimeStep() * this.frameCount;
  }

  getCurrentFPS(): number {
    return this.fps;
  }

  // Enhanced camera movement with smooth controls
  updateCamera(input: any, deltaTime: number): void {
    if (!input) return;
    
    const moveSpeed = this.cameraSpeed * deltaTime;
    
    // Calculate movement vectors
    const forward = this.camera.getDirection(Vector3.Forward());
    const right = this.camera.getDirection(Vector3.Right());
    const up = Vector3.Up();
    
    // Movement
    if (input.isMovingForward && input.isMovingForward()) {
      this.camera.position.addInPlace(forward.scale(moveSpeed));
    }
    if (input.isMovingBackward && input.isMovingBackward()) {
      this.camera.position.addInPlace(forward.scale(-moveSpeed));
    }
    if (input.isMovingLeft && input.isMovingLeft()) {
      this.camera.position.addInPlace(right.scale(-moveSpeed));
    }
    if (input.isMovingRight && input.isMovingRight()) {
      this.camera.position.addInPlace(right.scale(moveSpeed));
    }
    if (input.isJumping && input.isJumping()) {
      this.camera.position.addInPlace(up.scale(moveSpeed));
    }
    if (input.isCrouching && input.isCrouching()) {
      this.camera.position.addInPlace(up.scale(-moveSpeed));
    }
    
    // Mouse look with smooth rotation
    if (input.isPointerLocked && input.isPointerLocked()) {
      const mouseDelta = input.getMouseDelta();
      if (mouseDelta && (mouseDelta.x !== 0 || mouseDelta.y !== 0)) {
        this.yaw += mouseDelta.x * this.mouseSensitivity;  // Fixed: reversed camera left/right
        this.pitch -= mouseDelta.y * this.mouseSensitivity;
        
        // Clamp pitch to prevent camera flipping
        this.pitch = Math.max(-Math.PI / 2 + 0.01, Math.min(Math.PI / 2 - 0.01, this.pitch));
        
        // Apply rotation
        this.camera.rotation.x = this.pitch;
        this.camera.rotation.y = this.yaw;
      }
    }
    
    // Reset mouse deltas after processing
    if (input.resetMouseDeltas) {
      input.resetMouseDeltas();
    }
  }

  // IRenderer interface methods for scene management
  addToScene(object: any): void {
    if (object && typeof object.parent !== 'undefined') {
      object.parent = null; // Add to root
    }
  }

  removeFromScene(object: any): void {
    if (object && object.dispose) {
      object.dispose();
    }
  }

  setCamera(camera: any): void {
    this.camera = camera;
  }

  setRenderDistance(distance: number): void {
    this.camera.maxZ = distance;
  }

  setLODLevels(levels: LODLevel[]): void {
    // Implement LOD logic if needed
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    // Apply graphics quality settings
    this.shadowGenerator.mapSize = quality.shadowMapSize;
    
    if (!quality.enableSSAO) {
      this.ssaoEffect?.dispose();
    }
  }

  enableShadows(enabled: boolean): void {
    // Enable/disable shadow generation
    this.shadowGenerator.getShadowMap()!.renderList = enabled ? null : [];
  }

  setAntiAliasing(type: AAType): void {
    // Babylon.js handles this through engine settings
    switch (type) {
      case AAType.NONE:
        this.engine.setHardwareScalingLevel(1);
        break;
      case AAType.FXAA:
        // Enable FXAA post-processing
        break;
      case AAType.MSAA:
        // MSAA is set during engine creation
        break;
    }
  }
}
