// Orbit camera: mouse (rotate / pan / zoom) on desktop, one- and two-finger gestures on touch screens.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const HOME = {
  position: new THREE.Vector3(-38, 26, 58),
  target: new THREE.Vector3(0, 0, 4),
};

export class CameraController {
  constructor(camera, domElement) {
    this.camera = camera;
    this.controls = new OrbitControls(camera, domElement);
    const c = this.controls;
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.minDistance = 4;
    c.maxDistance = 190;
    c.minPolarAngle = 0.05;
    c.maxPolarAngle = THREE.MathUtils.degToRad(86); // never look from below the ground
    c.screenSpacePanning = false; // pan along the ground, not the screen plane
    c.zoomToCursor = true;
    c.rotateSpeed = 0.7;
    c.panSpeed = 0.9;
    c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    c.keys = { LEFT: 'KeyA', UP: 'KeyW', RIGHT: 'KeyD', BOTTOM: 'KeyS' };
    c.listenToKeyEvents(window);
    c.keyPanSpeed = 14;

    this.bounds = 260; // the target stays within this square (m), so the camera cannot wander off
    this.reset();
  }

  reset() {
    // flush any rotation still being damped, then jump to the home view
    this.controls.enableDamping = false;
    this.controls.update();
    this.camera.position.copy(HOME.position);
    this.controls.target.copy(HOME.target);
    this.controls.update();
    this.controls.enableDamping = true;
  }

  update() {
    const t = this.controls.target;
    const before = t.clone();
    t.x = THREE.MathUtils.clamp(t.x, -this.bounds, this.bounds);
    t.z = THREE.MathUtils.clamp(t.z, -this.bounds, this.bounds);
    t.y = THREE.MathUtils.clamp(t.y, 0, 20);
    this.camera.position.add(t.clone().sub(before)); // move the camera with a clamped target
    this.controls.update();
    // keep the eye above the ground even while zooming to the cursor
    if (this.camera.position.y < 1.2) this.camera.position.y = 1.2;
  }

  dispose() {
    this.controls.dispose();
  }
}
