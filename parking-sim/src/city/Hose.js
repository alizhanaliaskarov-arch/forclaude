// The petrol hose from a pump to the car's fuel door.
import * as THREE from 'three';

export class Hose {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'hose';
    this.group.visible = false;
    this.tube = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 }));
    this.nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.24), new THREE.MeshStandardMaterial({ color: 0x0f5c3a, roughness: 0.4 }));
    this.tube.castShadow = this.nozzle.castShadow = true;
    this.group.add(this.tube, this.nozzle);
  }

  /** @param pump {x, z} @param flap where the tank is filled, with `out`: the way it looks @param over does the hose have to go over the car? */
  connect(pump, flap, out, over) {
    const from = new THREE.Vector3(pump.x, 1.35, pump.z).addScaledVector(new THREE.Vector3(flap.x - pump.x, 0, flap.z - pump.z).normalize(), 0.32);
    const end = flap.clone().addScaledVector(out, 0.2);
    const mid = from.clone().lerp(end, 0.5).setY(over ? 1.95 : 0.35);
    const pts = over ? [from, from.clone().setY(1.95), mid, end.clone().addScaledVector(out, 0.35).setY(1.5), end] : [from, mid, end];
    this.tube.geometry.dispose();
    this.tube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.024, 7);
    this.nozzle.position.copy(flap).addScaledVector(out, 0.1);
    this.nozzle.lookAt(flap);
    this.group.visible = true;
  }

  away() {
    this.group.visible = false;
  }
}
