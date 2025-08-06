import { VoxelEngine, EngineOptions, EngineEvents } from './core';

// Global engine instance for UI access
let engineInstance: VoxelEngine | null = null;

// UI update interface
interface EngineUI {
  updateStatus: (status: string) => void;
  updateFPS: (fps: number) => void;
  updateMode: (mode: string) => void;
}

declare global {
  interface Window {
    engineUI?: EngineUI;
  }
}

// Example usage of the Voxel Engine
async function initializeEngine() {
  // Create canvas element
  const canvas = document.createElement('canvas');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.style.display = 'block';
  document.body.appendChild(canvas);

  // Create engine instance
  const engine = new VoxelEngine();
  engineInstance = engine;

  // Set up event listeners
  const eventSystem = engine.getEventSystem();
  
  eventSystem.on(EngineEvents.ENGINE_INITIALIZED, () => {
    console.log('Engine initialized successfully!');
    window.engineUI?.updateStatus('Initialized');
    updateUIButtons();
  });

  eventSystem.on(EngineEvents.ENGINE_STARTED, () => {
    console.log('Engine started!');
    window.engineUI?.updateStatus('Running');
    updateUIButtons();
  });

  eventSystem.on(EngineEvents.ENGINE_STOPPED, () => {
    console.log('Engine stopped!');
    window.engineUI?.updateStatus('Stopped');
    updateUIButtons();
  });

  eventSystem.on(EngineEvents.ENGINE_PAUSED, () => {
    console.log('Engine paused!');
    window.engineUI?.updateStatus('Paused');
    updateUIButtons();
  });

  eventSystem.on(EngineEvents.ENGINE_RESUMED, () => {
    console.log('Engine resumed!');
    window.engineUI?.updateStatus('Running');
    updateUIButtons();
  });

  eventSystem.on(EngineEvents.MODE_CHANGED, (data) => {
    console.log(`Mode changed from ${data.previousMode} to ${data.currentMode}`);
    window.engineUI?.updateMode(data.currentMode);
    updateUIButtons();
  });

  eventSystem.on(EngineEvents.FRAME_END, (data) => {
    // Update FPS display every few frames to avoid too frequent updates
    if (Math.random() < 0.1) { // Update ~10% of frames
      window.engineUI?.updateFPS(Math.round(data.fps));
    }
  });

  eventSystem.on(EngineEvents.ERROR, (data) => {
    console.error('Engine error:', data);
    window.engineUI?.updateStatus(`Error: ${data.error?.message || 'Unknown error'}`);
  });

  // Configure engine options
  const options: EngineOptions = {
    canvas,
    enablePhysics: true,
    enableAudio: true,
    renderDistance: 100,
    chunkSize: 16,
    debugMode: true
  };

  try {
    window.engineUI?.updateStatus('Initializing...');
    
    // Initialize the engine
    await engine.initialize(options);
    
    // Set initial mode
    window.engineUI?.updateMode(engine.getMode());
    
    // Handle window resize
    window.addEventListener('resize', () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      
      try {
        const renderer = engine.getRenderer();
        renderer.resize(window.innerWidth, window.innerHeight);
      } catch (error) {
        console.warn('Renderer not available for resize:', error);
      }
    });

    // Handle page unload
    window.addEventListener('beforeunload', () => {
      engine.dispose();
    });

  } catch (error) {
    console.error('Failed to initialize engine:', error);
    window.engineUI?.updateStatus(`Failed to initialize: ${error}`);
  }
}

// UI button management
function updateUIButtons() {
  if (!engineInstance) return;

  const startBtn = document.getElementById('startBtn') as HTMLButtonElement;
  const stopBtn = document.getElementById('stopBtn') as HTMLButtonElement;
  const pauseBtn = document.getElementById('pauseBtn') as HTMLButtonElement;
  const resumeBtn = document.getElementById('resumeBtn') as HTMLButtonElement;
  const editorModeBtn = document.getElementById('editorModeBtn') as HTMLButtonElement;
  const playModeBtn = document.getElementById('playModeBtn') as HTMLButtonElement;

  if (!startBtn || !stopBtn || !pauseBtn || !resumeBtn || !editorModeBtn || !playModeBtn) {
    return;
  }

  const isInitialized = engineInstance.isInitialized();
  const isRunning = engineInstance.isRunning();
  const isPaused = engineInstance.isPaused();
  const currentMode = engineInstance.getMode();

  // Engine control buttons
  startBtn.disabled = !isInitialized || isRunning;
  stopBtn.disabled = !isInitialized || !isRunning;
  pauseBtn.disabled = !isInitialized || !isRunning || isPaused;
  resumeBtn.disabled = !isInitialized || !isRunning || !isPaused;

  // Mode buttons
  editorModeBtn.disabled = !isInitialized || currentMode === 'editor';
  playModeBtn.disabled = !isInitialized || currentMode === 'play';
}

// Set up keyboard shortcuts
function setupKeyboardShortcuts() {
  // Listen for Ctrl+C or Escape to stop engine
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
      event.preventDefault();
      if (engineInstance && engineInstance.isRunning()) {
        console.log('Stopping engine via keyboard shortcut (Ctrl+C)');
        engineInstance.stop();
      }
    }
    
    if (event.key === 'Escape') {
      event.preventDefault();
      // Exit pointer lock
      document.exitPointerLock();
      if (engineInstance && engineInstance.isRunning()) {
        console.log('Stopping engine via Escape key');
        engineInstance.stop();
      }
    }
  });

  // Listen for custom stop engine event
  document.addEventListener('stopEngine', () => {
    if (engineInstance && engineInstance.isRunning()) {
      console.log('Stopping engine via custom event');
      engineInstance.stop();
    }
  });
}

// Set up UI event handlers
function setupUIHandlers() {
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const editorModeBtn = document.getElementById('editorModeBtn');
  const playModeBtn = document.getElementById('playModeBtn');

  startBtn?.addEventListener('click', () => {
    if (engineInstance) {
      engineInstance.start();
    }
  });

  stopBtn?.addEventListener('click', () => {
    if (engineInstance) {
      engineInstance.stop();
    }
  });

  pauseBtn?.addEventListener('click', () => {
    if (engineInstance) {
      engineInstance.pause();
    }
  });

  resumeBtn?.addEventListener('click', () => {
    if (engineInstance) {
      engineInstance.resume();
    }
  });

  editorModeBtn?.addEventListener('click', () => {
    if (engineInstance) {
      engineInstance.setMode('editor');
    }
  });

  playModeBtn?.addEventListener('click', () => {
    if (engineInstance) {
      engineInstance.setMode('play');
    }
  });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    setupKeyboardShortcuts();
    setupUIHandlers();
    initializeEngine();
  });
} else {
  setupKeyboardShortcuts();
  setupUIHandlers();
  initializeEngine();
}
