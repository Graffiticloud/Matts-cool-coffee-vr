/* Splat demo scene: a house-style slab and one kit figure, so splats and meshes are tested together (sorting, shadows, pins). */
export function build(kit, THREE){
  const C = kit.C;
  const base = new THREE.Group();
  kit.box(10.4, 1.0, 10.4, C.slabSide, { r:0.45, y:-0.5, parent:base });
  kit.addBase(base);
  const p = kit.person(C.teal); p.position.set(1.4, kit.G, 1.6); p.rotation.y = -0.6; kit.addStatic(p);
  return {};
}
