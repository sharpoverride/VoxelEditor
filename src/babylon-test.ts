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
  UniversalCamera,
  CascadedShadowGenerator
} from '@babylonjs/core';

// Create a simple test scene to verify Babylon.js is working
export function createBabylonTest() {
  // Create canvas element
  const canvas = document.createElement('canvas');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.style.display = 'block';
  document.body.appendChild(canvas);

  console.log('Creating Babylon.js test scene...');

  try {
    // Initialize engine
    const engine = new Engine(canvas, true, {
      antialias: true,
      powerPreference: 'high-performance'
    });

    // Create scene
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.53, 0.81, 0.92, 1.0); // Sky blue

    // Create camera
    const camera = new UniversalCamera('camera', new Vector3(0, 5, -10), scene);
    camera.setTarget(Vector3.Zero());
    camera.fov = 75 * Math.PI / 180;

    // Create lighting
    const ambientLight = new HemisphericLight('ambientLight', new Vector3(0, 1, 0), scene);
    ambientLight.intensity = 0.3;

    const directionalLight = new DirectionalLight('directionalLight', new Vector3(-1, -1, -1), scene);
    directionalLight.intensity = 1.0;

    // Create shadow generator
    const shadowGenerator = new CascadedShadowGenerator(1024, directionalLight);
    shadowGenerator.bias = 0.001;

    // Create test objects
    const ground = MeshBuilder.CreateGround('ground', { width: 20, height: 20 }, scene);
    const groundMaterial = new StandardMaterial('groundMaterial', scene);
    groundMaterial.diffuseColor = new Color3(0.4, 0.6, 0.4);
    ground.material = groundMaterial;
    ground.receiveShadows = true;

    // Create test cubes
    for (let i = 0; i < 5; i++) {
      const cube = MeshBuilder.CreateBox(`cube${i}`, { size: 1 }, scene);
      cube.position = new Vector3(i * 2 - 4, 0.5, 0);
      
      const material = new StandardMaterial(`material${i}`, scene);
      material.diffuseColor = new Color3(Math.random(), Math.random(), Math.random());
      cube.material = material;
      
      cube.receiveShadows = true;
      shadowGenerator.addShadowCaster(cube);
    }

    // Simple camera controls
    let isPointerLocked = false;
    
    canvas.addEventListener('click', () => {
      canvas.requestPointerLock();
    });

    document.addEventListener('pointerlockchange', () => {
      isPointerLocked = document.pointerLockElement === (canvas as unknown as Element);
    });

    // Basic WASD movement
    const keys: { [key: string]: boolean } = {};
    
    document.addEventListener('keydown', (event) => {
      keys[event.key.toLowerCase()] = true;
    });
    
    document.addEventListener('keyup', (event) => {
      keys[event.key.toLowerCase()] = false;
    });

    document.addEventListener('mousemove', (event) => {
      if (isPointerLocked) {
        camera.rotation.y += event.movementX * 0.002;  // Fixed: + instead of - for intuitive horizontal look
        camera.rotation.x -= event.movementY * 0.002;
        camera.rotation.x = Math.max(-Math.PI/2, Math.min(Math.PI/2, camera.rotation.x));
      }
    });

    // Update loop
    scene.registerBeforeRender(() => {
      const speed = 0.1;
      const forward = camera.getDirection(Vector3.Forward());
      const right = camera.getDirection(Vector3.Right());

      if (keys['w']) camera.position.addInPlace(forward.scale(speed));
      if (keys['s']) camera.position.addInPlace(forward.scale(-speed));
      if (keys['a']) camera.position.addInPlace(right.scale(-speed));
      if (keys['d']) camera.position.addInPlace(right.scale(speed));
      if (keys[' ']) camera.position.y += speed;
      if (keys['shift']) camera.position.y -= speed;
    });

    // Handle resize
    window.addEventListener('resize', () => {
      engine.resize();
    });

    // Start render loop
    engine.runRenderLoop(() => {
      scene.render();
    });

    console.log('Babylon.js test scene created successfully!');
    
    // Add UI info
    const info = document.createElement('div');
    info.style.position = 'absolute';
    info.style.top = '10px';
    info.style.left = '10px';
    info.style.color = 'white';
    info.style.fontFamily = 'Arial';
    info.style.backgroundColor = 'rgba(0,0,0,0.7)';
    info.style.padding = '10px';
    info.style.borderRadius = '5px';
    info.innerHTML = `
      <div>🧪 Babylon.js Test Scene</div>
      <div>Click canvas to lock pointer</div>
      <div>WASD - Move, Mouse - Look</div>
      <div>Space/Shift - Up/Down</div>
    `;
    document.body.appendChild(info);

  } catch (error) {
    console.error('Failed to create Babylon.js test scene:', error);
    
    // Show error message
    const errorDiv = document.createElement('div');
    errorDiv.style.position = 'absolute';
    errorDiv.style.top = '50%';
    errorDiv.style.left = '50%';
    errorDiv.style.transform = 'translate(-50%, -50%)';
    errorDiv.style.color = 'red';
    errorDiv.style.fontFamily = 'Arial';
    errorDiv.style.fontSize = '18px';
    errorDiv.style.backgroundColor = 'rgba(0,0,0,0.8)';
    errorDiv.style.padding = '20px';
    errorDiv.style.borderRadius = '10px';
    errorDiv.textContent = `Babylon.js Error: ${(error as Error).message}`;
    document.body.appendChild(errorDiv);
  }
}
