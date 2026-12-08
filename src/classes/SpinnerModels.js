import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute,
  SphereGeometry, TorusGeometry
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function merge(parts) {
  const triangles = parts.map(part => part.index ? part.toNonIndexed() : part);
  const result = mergeGeometries(triangles, false);
  for (const part of new Set([...parts, ...triangles])) part.dispose();
  return result;
}

function box(x, y, z, width, height, length) {
  return new BoxGeometry(width, height, length).translate(x, y, z);
}

// Cross sections run from tail to nose. Each has a keel, two chines and a crown.
function hull(sections, xOffset = 0) {
  const rings = sections.map(([z, width, bottom, top]) => {
    const shoulder = bottom + (top - bottom) * 0.61;
    return [[-0.74*width,bottom],[0.74*width,bottom],[width,shoulder],
      [0.72*width,top],[-0.72*width,top],[-width,shoulder]]
      .map(([x,y]) => [x+xOffset,y,z]);
  });
  const positions = [];
  function face(a,b,c) { positions.push(...a,...b,...c); }
  for (let row=1; row<rings.length; row++) {
    const a=rings[row-1], b=rings[row];
    for (let i=0;i<a.length;i++) {
      const j=(i+1)%a.length;
      face(a[i],a[j],b[j]);
      face(a[i],b[j],b[i]);
    }
  }
  const first=rings[0], last=rings[rings.length-1];
  for(let i=1;i<first.length-1;i++) {
    face(first[0],first[i+1],first[i]);
    face(last[0],last[i],last[i+1]);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(new Float32Array(positions.length/3*2),2));
  geometry.computeVertexNormals();
  return geometry;
}

function bubble(x,y,z,width,height,length) {
  return new SphereGeometry(1,24,12).scale(width,height,length).translate(x,y,z);
}

function tube(x,y,z,radius,length) {
  return new CylinderGeometry(radius,radius,length,16).rotateX(Math.PI/2).translate(x,y,z);
}

function lamp(geometry, hex) {
  const color = new Color(hex);
  const rgb = new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<rgb.length;i+=3) color.toArray(rgb,i);
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3));
  return geometry;
}

function interceptor(dark, paint, lights) {
  // A pursuit coupe: long hood, raised fenders, cut-off tail and roof light bar.
  paint.push(hull([[-2.94,1.34,-0.63,0.09],[-2.15,1.70,-0.73,0.27],
    [0.75,1.56,-0.68,0.12],[2.78,1.43,-0.50,-0.04],[3.18,1.04,-0.38,-0.16]]));
  const glass=hull([[-1.98,0.91,0.04,0.17],[-1.18,1.07,0.07,0.87],
    [-0.35,1.05,0.08,0.91],[0.98,0.91,0.06,0.15]]);
  paint.push(box(0,0.91,-0.77,1.56,0.09,0.88));
  dark.push(box(0,1.01,-0.76,1.35,0.12,0.22),box(0,0.43,-2.67,3.35,0.11,0.42));
  for(const s of [-1,1]){
    for(let i=0;i<5;i++) {
      dark.push(box(s*0.84,0.132-i*0.014,1.12+i*0.19,0.38,0.035,0.065));
    }
    paint.push(box(s*1.14,0.45,-0.35,0.20,0.15,0.37));
    dark.push(tube(s*1.17,-0.29,-2.91,0.31,0.38),box(s*1.15,0.26,-2.67,0.12,0.35,0.28));
    paint.push(hull([[-2.88,0.20,-0.40,0.23],[-1.95,0.34,-0.51,0.45],
      [1.63,0.25,-0.41,0.22],[2.99,0.15,-0.32,-0.04]],s*1.35));
    lights.push(lamp(box(s*0.44,1.05,-0.76,0.45,0.09,0.23),s<0?0x61dcff:0xff637c),
      lamp(box(s*0.95,-0.17,3.105,0.37,0.07,0.13),0xe0fcff),
      lamp(box(s*0.95,-0.05,-2.96,0.54,0.065,0.05),0xff444e));
  }
  return {glass,engine:[1.17,-0.29,-3.13],trim:0x343d50};
}

function kestrel(dark,paint,lights) {
  // Single-seat racing monocoque with a dorsal fin and short, lifting delta wings.
  paint.push(hull([[-2.82,0.51,-0.45,0.22],[-1.36,0.87,-0.65,0.45],
    [0.68,0.68,-0.52,0.21],[2.72,0.31,-0.27,0.04],[3.96,0.035,-0.13,-0.05]]));
  const glass=bubble(0,0.22,-0.13,0.56,0.56,1.38);
  paint.push(hull([[-2.83,0.04,0.08,1.09],[-2.43,0.10,0.06,1.34],[-1.08,0.09,0.12,0.35]]));
  for(const s of [-1,1]){
    const wing=hull([[-2.47,1.03,-0.23,-0.08],[-1.91,1.19,-0.26,-0.04],[1.03,0.10,-0.21,-0.03]]);
    wing.rotateY(-s*0.34).translate(s*0.64,0,0);
    paint.push(wing);
    for(let i=0;i<3;i++) {
      dark.push(box(s*(1.08+i*0.17),-0.024,-1.69,0.065,0.048,0.81-i*0.16).rotateY(-s*0.16));
    }
    dark.push(tube(s*0.49,-0.23,-2.46,0.29,0.93));
    lights.push(lamp(tube(s*0.49,-0.23,-2.94,0.21,0.04),0x73ffc6));
  }
  return {glass,engine:[0.49,-0.23,-3],trim:0x263f42};
}

function aegis(dark,paint,lights) {
  // Armored cab-over: high bridge, low slit windshield and replaceable side armor.
  dark.push(hull([[-2.67,1.56,-0.88,0.41],[1.78,1.77,-0.88,0.48],[2.76,1.46,-0.69,0.27]]));
  paint.push(hull([[-2.49,1.36,0.17,0.70],[-0.52,1.42,0.23,0.76],
    [0.14,1.33,0.27,1.13],[1.29,1.33,0.25,1.16],[2.38,1.23,0.14,0.44]]));
  for(let i=0;i<7;i++) dark.push(box(0,0.758,-2.10+i*0.22,1.75,0.078,0.09));
  dark.push(box(0,0.09,2.72,2.22,0.16,0.23));
  const glass=hull([[0.23,1.35,0.68,1.01],[1.35,1.36,0.67,1.04],[2.17,1.20,0.48,0.64]]);
  for(const s of [-1,1]){
    for(let i=0;i<4;i++){
      const z=-2.05+i*1.11;
      paint.push(hull([[z-0.50,0.34,-0.54,0.38],[z-0.30,0.45,-0.71,0.62],
        [z+0.29,0.44,-0.68,0.61],[z+0.49,0.33,-0.49,0.32]],s*1.68));
      dark.push(box(s*2.07,0.0,z,0.08,0.11,0.51));
    }
    dark.push(box(s*1.15,-0.18,-2.65,0.81,0.63,0.46));
    for(let i=0;i<3;i++) lights.push(lamp(box(s*1.15,-0.34+i*0.16,-2.895,0.58,0.048,0.05),0xffa448));
    lights.push(lamp(box(s*1.22,0.21,2.68,0.34,0.13,0.11),0xffe8ad));
  }
  return {glass,engine:[1.15,-0.18,-2.96],trim:0x504944};
}

function specter(dark,paint,lights) {
  // An offset flight cell between two independent, forward-reaching engine booms.
  paint.push(hull([[-2.32,0.24,-0.36,0.08],[-0.86,0.96,-0.60,0.33],
    [0.94,0.61,-0.42,0.13],[2.81,0.07,-0.20,-0.05]]));
  const glass=hull([[-1.49,0.19,0.13,0.33],[-0.73,0.52,0.17,0.69],
    [0.18,0.45,0.12,0.59],[1.23,0.12,0.05,0.14]],-0.21);
  for(const s of [-1,1]){
    const spar=box(s*1.12,-0.22,-0.64,2.35,0.19,0.49);
    spar.rotateY(s*0.41);
    dark.push(spar);
    const brace=box(0,0,0,1.78,0.11,0.25).rotateY(-s*0.53).translate(s*1.19,-0.20,0.22);
    dark.push(brace);
    for(let i=0;i<4;i++) dark.push(box(s*1.95,0.413-i*0.017,-1.7+i*0.16,0.47,0.045,0.066));
    paint.push(hull([[-2.88,0.32,-0.32,0.28],[-1.73,0.47,-0.53,0.42],
      [0.69,0.33,-0.37,0.13],[2.08,0.035,-0.16,-0.02]],s*1.95));
    dark.push(hull([[-2.83,0.08,0.03,0.83],[-2.32,0.12,0,0.69],[-1.52,0.08,0.02,0.23]],s*1.96));
    lights.push(lamp(box(s*1.95,-0.05,-2.9,0.49,0.085,0.07),0xbd82ff));
  }
  return {glass,engine:[1.95,-0.05,-2.98],trim:0x38344a};
}

function zenith(dark,paint,lights) {
  // Panoramic touring capsule, floating twin prow and exposed annular lift fans.
  paint.push(bubble(0,-0.22,-0.53,1.42,0.55,2.71));
  const glass=bubble(0,0.09,-0.33,1.14,0.82,1.91);
  for(const s of [-1,1]){
    paint.push(hull([[-2.82,0.27,-0.44,0.16],[-1.71,0.41,-0.55,0.26],
      [1.29,0.42,-0.44,0.29],[3.08,0.25,-0.23,0.18],[3.87,0.06,-0.10,0.02]],s*1.07));
    const inlay=box(s*1.07,0.255,1.87,0.065,0.035,2.04);
    inlay.rotateX(0.043);
    lights.push(lamp(inlay,0xbce9fc));
    const x=s*1.72;
    dark.push(new TorusGeometry(0.64,0.16,8,32).rotateX(Math.PI/2).translate(x,-0.07,-1.79));
    lights.push(lamp(new TorusGeometry(0.64,0.033,6,32).rotateX(Math.PI/2).translate(x,0.094,-1.79),0xa6eaff));
    for(let i=0;i<8;i++){
      const blade=box(0.29,0,0,0.59,0.055,0.16).rotateX(0.24).rotateY(i*Math.PI/4);
      paint.push(blade.translate(x,-0.07,-1.79));
    }
    dark.push(tube(s*0.77,-0.22,-2.88,0.23,0.56));
    lights.push(lamp(tube(s*0.77,-0.22,-3.17,0.17,0.045),0xa6eaff));
  }
  return {glass,engine:[0.77,-0.22,-3.22],trim:0x586073};
}

// Cargo modules sit on the rear of the original textured delivery vehicle.
export function buildCourierRack() {
  const pieces=[];
  for(const x of [-1.15,-0.14]){
    pieces.push(box(x,0.06,-2.16,0.91,0.65,1.14));
    for(const z of [-2.53,-1.78]) pieces.push(box(x,0.07,z,0.96,0.71,0.085));
    pieces.push(box(x,0.43,-2.15,0.50,0.07,0.12));
  }
  return merge(pieces);
}

const builders={interceptor,kestrel,aegis,specter,zenith};
export function buildSpinnerModel(id) {
  const dark=[], paint=[], lights=[];
  const {glass,engine,trim}=builders[id](dark,paint,lights);
  const batches=[merge(dark),merge(paint)];
  const body=mergeGeometries(batches,true);
  batches.forEach(batch=>batch.dispose());
  const [x,y,z]=engine;
  return {body,canopy:glass,lamps:merge(lights),trim,thrusters:[[-x,y,z],[x,y,z]]};
}
