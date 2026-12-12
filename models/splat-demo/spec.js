/* Splat demo: the reference for Gaussian splat models (Spark renderer, engine kit.splat / spec.splats).
   demo.spz is a procedural test splat (100k splats, made in code, no third-party content). Swap in a real capture:
   Scaniverse/Polycam export → clean in SuperSplat → tools/splat-spz/transcode.py → models/<id>/<name>.spz.
   spec.open: no student number, no scores, no research, no tutor; this is a technical reference, not a teaching model. */
export const spec = {
  id:'splat-demo',
  title:'Splat demo',
  subtitle:'Gaussian splats in the diorama engine',
  module:'Technical reference · engine test model',
  moduleCode:'TEST',
  open:true,
  ground:0.16,
  target:[0, 1.3, 0],
  fit:11,
  shadowHalf:7,
  pinSize:0.55,
  splats:[ { src:'./demo.spz', pos:[0, 0.17, 0], rot:[0, 0, 0], scale:1 } ],
  views:[
    { name:'Tabletop', s:0.08, yaw:-Math.PI / 4, anchor:[0, 0, 0], at:[0, 0.82, -0.85] },
    { name:'Room scale', s:0.3, yaw:-Math.PI / 4, anchor:[0, 0, 0], at:[0, 0.3, -2.4] },
    { name:'Stand in it', s:1, yaw:0, anchor:[0, 0.16, 3.2], at:[0, 0, 0] }
  ],
  hotspots:[
    { id:'arch', n:1, title:'The arch', pos:[0, 2.9, -1.5], concept:'splat and mesh together',
      blurb:'The arch, tree and ground are Gaussian splats; the slab, the figure and this pin are ordinary three.js meshes from the kit.' }
  ],
  questions:[
    { id:'q1', hotspot:'arch', q:'What is a Gaussian splat scene made of?',
      options:['Millions of textured triangles', 'Many small 3D Gaussians, each with a position, shape, colour and opacity', 'A 360° photo wrapped on a sphere', 'Voxels in a regular grid'],
      answer:1, explain:'3D Gaussian splatting represents a scene as many anisotropic 3D Gaussians, rasterised in depth order, rather than as a mesh.',
      ref:'Kerbl, B., Kopanas, G., Leimkühler, T. and Drettakis, G. (2023) \'3D Gaussian splatting for real-time radiance field rendering\', ACM Transactions on Graphics, 42(4), article 139.' }
  ]
};
