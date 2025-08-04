import * as CANNON from 'cannon-es';
import { IPhysicsSystem } from '../core/interfaces/IPhysicsSystem';

export class PhysicsWorld implements IPhysicsSystem {
  private world: CANNON.World;
  private timeStep: number = 1 / 60; // 60 FPS
  private maxSubSteps: number = 3;
  
  // Ground plane
  private groundBody: CANNON.Body | null = null;
  
  // Material definitions
  private defaultMaterial: CANNON.Material;
  private groundMaterial: CANNON.Material;
  private voxelMaterial: CANNON.Material;
  
  constructor() {
    this.initializeWorld();
    this.initializeMaterials();
    this.createGround();
  }

  private initializeWorld(): void {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -9.82, 0), // Earth gravity
    });
    
    // Broad phase collision detection
    this.world.broadphase = new CANNON.NaiveBroadphase();
    
    // Allow bodies to sleep when they're not moving
    this.world.allowSleep = true;
    
    // Set solver iterations for better stability
    this.world.solver.iterations = 10;
    this.world.solver.tolerance = 0.001;
  }

  private initializeMaterials(): void {
    // Default material
    this.defaultMaterial = new CANNON.Material('default');
    
    // Ground material
    this.groundMaterial = new CANNON.Material('ground');
    
    // Voxel material
    this.voxelMaterial = new CANNON.Material('voxel');
    
    // Create contact materials (define interaction between materials)
    const defaultGroundContact = new CANNON.ContactMaterial(
      this.defaultMaterial,
      this.groundMaterial,
      {
        friction: 0.6,
        restitution: 0.3
      }
    );
    
    const voxelGroundContact = new CANNON.ContactMaterial(
      this.voxelMaterial,
      this.groundMaterial,
      {
        friction: 0.8,
        restitution: 0.2
      }
    );
    
    const voxelVoxelContact = new CANNON.ContactMaterial(
      this.voxelMaterial,
      this.voxelMaterial,
      {
        friction: 0.7,
        restitution: 0.3
      }
    );
    
    this.world.addContactMaterial(defaultGroundContact);
    this.world.addContactMaterial(voxelGroundContact);
    this.world.addContactMaterial(voxelVoxelContact);
  }

  private createGround(): void {
    const groundShape = new CANNON.Plane();
    this.groundBody = new CANNON.Body({
      mass: 0, // Static body
      material: this.groundMaterial
    });
    
    this.groundBody.addShape(groundShape);
    this.groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    
    this.world.addBody(this.groundBody);
  }

  // IPhysicsSystem interface implementation
  step(deltaTime: number): void {
    this.world.step(this.timeStep, deltaTime, this.maxSubSteps);
  }

  addBody(body: CANNON.Body): void {
    this.world.addBody(body);
  }

  removeBody(body: CANNON.Body): void {
    this.world.removeBody(body);
  }

  dispose(): void {
    // Remove all bodies
    while (this.world.bodies.length > 0) {
      this.world.removeBody(this.world.bodies[0]);
    }
    
    // Clear contact materials
    this.world.contactMaterials.length = 0;
    
    // Reset world
    this.world.gravity.set(0, 0, 0);
  }

  // Utility methods for voxel physics
  createVoxelBody(
    position: { x: number; y: number; z: number },
    size: number = 1
  ): CANNON.Body {
    const shape = new CANNON.Box(new CANNON.Vec3(size / 2, size / 2, size / 2));
    const body = new CANNON.Body({
      mass: 1,
      material: this.voxelMaterial
    });
    
    body.addShape(shape);
    body.position.set(position.x, position.y, position.z);
    
    return body;
  }

  createStaticVoxelBody(
    position: { x: number; y: number; z: number },
    size: number = 1
  ): CANNON.Body {
    const shape = new CANNON.Box(new CANNON.Vec3(size / 2, size / 2, size / 2));
    const body = new CANNON.Body({
      mass: 0, // Static
      material: this.voxelMaterial
    });
    
    body.addShape(shape);
    body.position.set(position.x, position.y, position.z);
    
    return body;
  }

  createPlayerBody(
    position: { x: number; y: number; z: number },
    radius: number = 0.5,
    height: number = 1.8
  ): CANNON.Body {
    const shape = new CANNON.Cylinder(radius, radius, height, 8);
    const body = new CANNON.Body({
      mass: 70, // Average human weight in kg
      material: this.defaultMaterial
    });
    
    body.addShape(shape);
    body.position.set(position.x, position.y, position.z);
    
    // Prevent the player from tipping over
    body.fixedRotation = true;
    body.updateMassProperties();
    
    return body;
  }

  // Raycast for interaction detection
  raycast(
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number }
  ): CANNON.RaycastResult | null {
    const rayFrom = new CANNON.Vec3(from.x, from.y, from.z);
    const rayTo = new CANNON.Vec3(to.x, to.y, to.z);
    const result = new CANNON.RaycastResult();
    
    const hasHit = this.world.raycastFirst(rayFrom, rayTo, {}, result);
    
    return hasHit ? result : null;
  }

  // Get world reference for advanced usage
  getWorld(): CANNON.World {
    return this.world;
  }

  // Material getters
  getDefaultMaterial(): CANNON.Material {
    return this.defaultMaterial;
  }

  getGroundMaterial(): CANNON.Material {
    return this.groundMaterial;
  }

  getVoxelMaterial(): CANNON.Material {
    return this.voxelMaterial;
  }

  // Debug helpers
  getBodyCount(): number {
    return this.world.bodies.length;
  }

  getContactCount(): number {
    return this.world.contacts.length;
  }
}
