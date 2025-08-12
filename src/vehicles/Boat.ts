import { Vector3, MeshBuilder, StandardMaterial, Color3, Mesh } from '@babylonjs/core';

// Minimal interfaces from renderer/world used by the boat
interface RendererLike {
  getScene(): any;
  getCamera(): any;
  setCameraTarget(x: number, y: number, z: number): void;
  getWaterLevelY(): number;
}

interface WorldLike {
  isSolidAtWorld(x: number, y: number, z: number): boolean;
  getVoxelWorldScale(): number;
}

export class BoatController {
  private renderer: RendererLike;
  private world: WorldLike;
  private mesh: Mesh;
  
  // Debug overlay
  private debugEl: HTMLDivElement | null = null;
  private lastCollides: boolean = false;

  // Collision debug rendering
  private debugCollisionEnabled: boolean = false;
  private collisionMarkers: Mesh[] = [];

  // Boat state
  private position: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  private heading: number = 0; // radians, 0 = +Z
  private velocity: number = 0;

  // Tunables
  private maxSpeed = 8;
  private accel = 12; // units/s^2
  private decel = 10; // natural drag
  private turnRate = Math.PI; // rad/s at full A/D
  private buoyancyOffset = 0.4; // sit with hull bottom at water plane (mesh height is 0.8)
  // Allow a bit more penetration into shoreline before considering it a blocking collision
  private collisionPenetrationAllowanceVoxels = 6;

  constructor(renderer: RendererLike, world: WorldLike) {
    this.renderer = renderer;
    this.world = world;
    this.mesh = this.createBoatMesh();
    this.spawnOnWaterNearOrigin();
    this.syncVisual();
    this.createDebugOverlay();
  }

  private createBoatMesh(): Mesh {
    const scene = this.renderer.getScene();
    // Simple rectangular hull
    const hull = MeshBuilder.CreateBox('cargo_boat', { width: 2.5, height: 0.8, depth: 6.0 }, scene);
    const mat = new StandardMaterial('cargo_boat_mat', scene);
    mat.diffuseColor = new Color3(0.85, 0.85, 0.9);
    hull.material = mat;
    hull.receiveShadows = true;
    return hull;
  }

  private spawnOnWaterNearOrigin() {
    const seaY = this.renderer.getWaterLevelY();
    const y = seaY + this.buoyancyOffset;

    // Place the boat horizontally aligned with the current camera position
    const cam = this.renderer.getCamera();
    const camPos = cam && cam.position ? cam.position : { x: 0, y: 0, z: 0 };

    this.position = { x: camPos.x, y, z: camPos.z };
  }

  // Check if boat would be intersecting solid island beyond allowed penetrationDepth voxels
  private isIslandCollisionAt(x: number, y: number, z: number, penetrationVoxelsAllowed: number): boolean {
    // Sample a small footprint under/around the hull
    const halfW = 1.25; // half width
    const halfD = 3.0;  // half depth
    const samples = 6;

    // Allow first N voxels of penetration into an island along forward direction only
    // We'll sample points and check how deep into solid they are along local forward
    for (let sx = -samples; sx <= samples; sx++) {
      for (let sz = -samples; sz <= samples; sz++) {
        const px = x + (sx / samples) * halfW * 2;
        const pz = z + (sz / samples) * halfD * 2;
        // Vertical sampling around waterline
        const py = y - 0.4; // bottom of hull approx

        // If solid at this footprint sample, determine forward-depth penetration
        const isLand = (this.world as any).isLandAtWorld ? (this.world as any).isLandAtWorld(px, py, pz) : this.world.isSolidAtWorld(px, py, pz);
        if (isLand) {
          // Project point into boat local space to measure forward penetration
          const dx = px - x;
          const dz = pz - z;
          const localFwd = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
          const forwardDepth = dx * localFwd.x + dz * localFwd.z; // positive into bow

          // Convert allowed depth from voxels to world units
          const allowed = penetrationVoxelsAllowed * this.world.getVoxelWorldScale();

          if (Math.abs(forwardDepth) > allowed) {
            return true; // too deep into island (bow or stern)
          }
        }
      }
    }

    return false;
  }

  update(dt: number, input: any) {
    // Toggle collision debug with 'K'
    if (input && input.isKeyJustPressed && input.isKeyJustPressed('KeyK')) {
      this.debugCollisionEnabled = !this.debugCollisionEnabled;
    }

    // Controls: W forward, S backward
    let targetAcc = 0;
    if (input.isMovingForward && input.isMovingForward()) targetAcc += this.accel;
    if (input.isMovingBackward && input.isMovingBackward()) targetAcc -= this.accel;

    // Integrate velocity with drag
    this.velocity += targetAcc * dt;
    // Apply water drag
    const drag = this.decel * dt;
    if (this.velocity > 0) this.velocity = Math.max(0, this.velocity - drag);
    if (this.velocity < 0) this.velocity = Math.min(0, this.velocity + drag);
    this.velocity = Math.max(-this.maxSpeed * 0.5, Math.min(this.maxSpeed, this.velocity));

    // Steering: A left, D right (positive heading turns left i.e. CCW when looking from top)
    let steer = 0;
    // Inverted rotation as requested: A turns right (CW), D turns left (CCW)
    if (input.isMovingLeft && input.isMovingLeft()) steer -= 1;
    if (input.isMovingRight && input.isMovingRight()) steer += 1;
    this.heading += steer * this.turnRate * dt * (1.0 - 0.6 * Math.exp(-Math.abs(this.velocity) / this.maxSpeed));

    // Proposed movement
    const dx = Math.sin(this.heading) * this.velocity * dt;
    const dz = Math.cos(this.heading) * this.velocity * dt;
    const next = { x: this.position.x + dx, z: this.position.z + dz };

    // Keep on water plane
    const seaY = this.renderer.getWaterLevelY();
    const nextY = seaY + this.buoyancyOffset;

    // Collision disabled: always advance position without blocking
    const collides = false;
    this.lastCollides = false;

    this.position.x = next.x;
    this.position.z = next.z;

    this.position.y = nextY;

    // Update debug overlay
    this.updateDebugOverlay();

    // Update collision debug visuals (uses what the collision system would see)
    this.updateCollisionDebugVisuals();

    this.syncVisual();
  }

  private syncVisual() {
    this.mesh.position.set(this.position.x, this.position.y, this.position.z);
    this.mesh.rotation.y = this.heading;
  }

  private createDebugOverlay() {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.style.position = 'fixed';
    el.style.top = '8px';
    el.style.left = '8px';
    el.style.padding = '6px 8px';
    el.style.background = 'rgba(0,0,0,0.55)';
    el.style.color = '#fff';
    el.style.fontFamily = 'monospace';
    el.style.fontSize = '12px';
    el.style.borderRadius = '4px';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '9999';
    el.textContent = 'Boat: speed=0.0, collide=false';
    document.body.appendChild(el);
    this.debugEl = el;
  }

  private updateDebugOverlay() {
    if (!this.debugEl) return;
    const speed = Math.abs(this.velocity);
    const knots = speed; // units are arbitrary world units/sec; keep raw for now
    const collide = this.lastCollides;
    const deg = (this.heading * 180 / Math.PI + 360) % 360;
    const dbg = this.debugCollisionEnabled ? 'ON(K)' : 'off(K)';
    this.debugEl.textContent = `Boat: speed=${knots.toFixed(1)}, collide=${collide}, heading=${deg.toFixed(0)}°, colDbg=${dbg}`;
  }

  private updateCollisionDebugVisuals() {
    if (!this.debugCollisionEnabled) {
      // Hide markers if any
      for (const m of this.collisionMarkers) m.setEnabled(false);
      return;
    }

    const scene = this.renderer.getScene();
    const y = this.renderer.getWaterLevelY() + this.buoyancyOffset - 0.4; // sampling height used in collision

    // Sample grid (same as isIslandCollisionAt, aligned to world axes)
    const halfW = 1.25;
    const halfD = 3.0;
    const samples = 6;

    type Marker = { x: number; y: number; z: number; color: Color3 };
    const markers: Marker[] = [];

    const scale = this.world.getVoxelWorldScale();
    const allowed = this.collisionPenetrationAllowanceVoxels * scale;

    for (let sx = -samples; sx <= samples; sx++) {
      for (let sz = -samples; sz <= samples; sz++) {
        // Local (boat space) offsets across width (x) and depth (z)
        const lx = (sx / samples) * halfW * 2;
        const lz = (sz / samples) * halfD * 2;
        // Rotate local offsets by heading into world space
        const cosH = Math.cos(this.heading);
        const sinH = Math.sin(this.heading);
        const px = this.position.x + (lx * cosH + lz * sinH);
        const pz = this.position.z + (-lx * sinH + lz * cosH);

        const isLand = (this.world as any).isLandAtWorld ? (this.world as any).isLandAtWorld(px, y, pz) : this.world.isSolidAtWorld(px, y, pz);
        if (!isLand) continue;
        // Compute forward penetration depth similar to isIslandCollisionAt
        const dx = px - this.position.x;
        const dz = pz - this.position.z;
        const localFwd = { x: Math.sin(this.heading), z: Math.cos(this.heading) };
        const forwardDepth = dx * localFwd.x + dz * localFwd.z;
        const color = Math.abs(forwardDepth) > allowed ? new Color3(1, 0.2, 0.2) : new Color3(1, 0.9, 0.2);
        markers.push({ x: px, y, z: pz, color });
      }
    }

    // Ensure marker pool size
    const needed = markers.length;
    while (this.collisionMarkers.length < needed) {
      const s = MeshBuilder.CreateSphere('col_marker', { diameter: 0.15 }, scene);
      const mat = new StandardMaterial('col_marker_mat', scene);
      s.material = mat;
      s.isPickable = false;
      this.collisionMarkers.push(s);
    }

    // Update markers
    for (let i = 0; i < this.collisionMarkers.length; i++) {
      const m = this.collisionMarkers[i];
      if (i < needed) {
        const info = markers[i];
        m.setEnabled(true);
        m.position.set(info.x, info.y, info.z);
        ((m.material as StandardMaterial).diffuseColor) = info.color;
      } else {
        m.setEnabled(false);
      }
    }
  }

  getPosition() {
    return { ...this.position };
  }

  getHeading() {
    return this.heading;
  }
}

