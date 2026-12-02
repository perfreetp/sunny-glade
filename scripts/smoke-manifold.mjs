// Smoke test for manifold-3d boolean pipeline used by the cake studio.
// Run: npm run smoke:manifold
import ModuleFactory from 'manifold-3d';

const mod = await ModuleFactory();
mod.setup();
const { Manifold } = mod;

const PROBE = 0.2; // cm, thin probe thickness at the contact plane

function cylinderProbe(radius, cx, cz, y0) {
  return Manifold.cylinder(PROBE, radius, radius, 72)
    .translate([cx, y0 + PROBE / 2, cz]);
}

function boxProbe(side, cx, cz, y0) {
  return Manifold.cube([side, PROBE, side], true)
    .translate([cx, y0 + PROBE / 2, cz]);
}

// Bottom cylinder R=12 at origin; upper cylinder R=8.5 offset by (6, 2.5)
const y0 = 10;
const lower = cylinderProbe(12, 0, 0, y0);
const upper = cylinderProbe(8.5, 6, 2.5, y0);
const contact = lower.intersect(upper);

const vol = contact.volume();
const bb = contact.boundingBox();
const mesh = contact.getMesh();
console.log('contact volume (cm^3):', vol.toFixed(4));
console.log('contact area (cm^2):', (vol / PROBE).toFixed(3));
console.log('bbox min:', bb.min.map((v) => +v.toFixed(3)), 'max:', bb.max.map((v) => +v.toFixed(3)));
console.log('mesh verts:', mesh.vertProperties.length / 3, 'tris:', mesh.triVerts.length / 3);

let sx = 0, sz = 0, n = mesh.vertProperties.length / 3;
for (let i = 0; i < n; i++) {
  sx += mesh.vertProperties[i * 3];
  sz += mesh.vertProperties[i * 3 + 2];
}
console.log('contact vertex centroid XZ:', (sx / n).toFixed(3), (sz / n).toFixed(3));

const box = boxProbe(20, 0, 0, y0);
const cyl = cylinderProbe(7, -3, 1, y0);
const mix = box.intersect(cyl);
console.log('box+cyl contact area:', (mix.volume() / PROBE).toFixed(3));

const far = cylinderProbe(5, 100, 100, y0);
const none = lower.intersect(far);
console.log('far intersection volume:', none.volume(), 'status:', none.status(), 'isEmpty:', none.isEmpty());

const u = Manifold.cylinder(1, 1).add(Manifold.cube([2, 1, 2], true).translate([1.5, 0.5, 0]));
console.log('union volume:', u.volume().toFixed(3));

// slice API check (horizontal slice of a cylinder -> polygon?)
const cake = Manifold.cylinder(10, 12, 12, 48);
const sliced = cake.slice(5);
console.log('slice type:', sliced && sliced.constructor.name, 'volume:', typeof sliced?.volume === 'function' ? sliced.volume().toFixed(2) : 'n/a');
console.log('SMOKE OK');
process.exit(0);
