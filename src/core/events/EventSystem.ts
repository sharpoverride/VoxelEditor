export type EventCallback<T = any> = (data: T) => void;

export interface IEventSystem {
  on<T>(event: string, callback: EventCallback<T>): void;
  off<T>(event: string, callback: EventCallback<T>): void;
  emit<T>(event: string, data?: T): void;
  once<T>(event: string, callback: EventCallback<T>): void;
  clear(): void;
}

export class EventSystem implements IEventSystem {
  private listeners: Map<string, Set<EventCallback>> = new Map();

  on<T>(event: string, callback: EventCallback<T>): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  off<T>(event: string, callback: EventCallback<T>): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(callback);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  emit<T>(event: string, data?: T): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event listener for "${event}":`, error);
        }
      });
    }
  }

  once<T>(event: string, callback: EventCallback<T>): void {
    const onceCallback = (data: T) => {
      callback(data);
      this.off(event, onceCallback);
    };
    this.on(event, onceCallback);
  }

  clear(): void {
    this.listeners.clear();
  }

  // Utility method to get listener count for debugging
  getListenerCount(event?: string): number {
    if (event) {
      return this.listeners.get(event)?.size || 0;
    }
    let total = 0;
    this.listeners.forEach(listeners => {
      total += listeners.size;
    });
    return total;
  }
}

// Common engine events
export const EngineEvents = {
  // Engine lifecycle
  ENGINE_INITIALIZED: 'engine:initialized',
  ENGINE_STARTED: 'engine:started',
  ENGINE_STOPPED: 'engine:stopped',
  ENGINE_PAUSED: 'engine:paused',
  ENGINE_RESUMED: 'engine:resumed',
  
  // Mode changes
  MODE_CHANGED: 'engine:mode_changed',
  
  // Frame events
  FRAME_START: 'engine:frame_start',
  FRAME_END: 'engine:frame_end',
  
  // System events
  RENDERER_INITIALIZED: 'renderer:initialized',
  PHYSICS_INITIALIZED: 'physics:initialized',
  WORLD_INITIALIZED: 'world:initialized',
  INPUT_INITIALIZED: 'input:initialized',
  AUDIO_INITIALIZED: 'audio:initialized',
  
  // Error events
  ERROR: 'engine:error',
  WARNING: 'engine:warning'
} as const;