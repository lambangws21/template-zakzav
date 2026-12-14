// Local orthographic mesh renderer for the supplied Zakzav GLBs (not a general glTF loader).
export const sizes = [46, 48, 50, 52, 54, 56, 58, 60, 62] as const;
export type CupSize = (typeof sizes)[number];
export type Lip = 0 | 10 | 15 | 20;
export type CupConfig = {
 id:string; mode:'2D'|'Hybrid'|'3D'; size:CupSize; coating:'ha'|'porous'; liner:Lip;
 inclination:number; anteversion:number; lipRotation:number; opacity:number; screwLengthsMm?:number[]; screwPosition?:"original"|"superior";
 position:{x:number;y:number}; side:'right'|'left'; showLiner:boolean; explodedMm:number;
};
export const lips = [0,10,15,20] as const;
export const initialCup: CupConfig = {id:'cup-01',mode:'3D',size:50,coating:'porous',liner:20,inclination:0,anteversion:1,lipRotation:81,opacity:.65,position:{x:400,y:300},side:'right',showLiner:true,explodedMm:0};
export type HipSide = CupConfig['side'];
export type HipCups = Record<HipSide,CupConfig|null>;
export function makeHipCup(side:HipSide,w=800,h=600):CupConfig {
 return {...initialCup,id:`cup-${side}`,side,size:46,coating:'ha',liner:20,inclination:70,anteversion:-12,lipRotation:227,opacity:.78,position:{x:w*(side==='right'?243/800:557/800),y:h*350/600}};
}
// 0 = medial rim point in AP reference; mirror lip phase across patient midline.
export function localLipRotation(c:CupConfig){return c.side==='right'?c.lipRotation:180-c.lipRotation;}
export const headSize = (size:CupSize) => size<=48?28:size<=52?32:36;
function modelSize(size: CupSize) {
  return Math.min(size, 60);
}

export function paths(config: CupConfig, base: string) {
  const size = modelSize(config.size);
  return [
    `${base}/cup-${config.coating}-${size}.glb`,
    `${base}/liner-${size}-${config.liner}deg.glb`,
  ] as const;
}
type V=[number,number,number];
type Mat=[number,number,number,number,number,number,number,number,number];
export type Part={pos:Float32Array;norm:Float32Array;idx:Uint8Array|Uint16Array|Uint32Array;base:V;coated:boolean};
export type Model=Part[];
type Accessor={bufferView:number;byteOffset?:number;count:number;type:'SCALAR'|'VEC2'|'VEC3'|'VEC4';componentType:number};
type Gltf={accessors:Accessor[];bufferViews:{byteOffset?:number;byteStride?:number}[];meshes:{primitives:{attributes:{POSITION:number;NORMAL:number};indices:number;material:number}[]}[];materials:{pbrMetallicRoughness?:{baseColorFactor?:number[];baseColorTexture?:unknown}}[];nodes:{matrix?:number[];translation?:number[];rotation?:number[];scale?:number[]}[]};
export function parseGLB(raw:ArrayBuffer,url:string):Model {
 const dv=new DataView(raw); if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2)throw Error('Unsupported GLB');
 const n=dv.getUint32(12,true), j=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,n))) as Gltf, start=28+n;
 if(j.nodes.some(a=>a.matrix||a.translation||a.rotation||a.scale))throw Error('Transformed GLB nodes unsupported');
 function acc(i:number){const a=j.accessors[i],v=j.bufferViews[a.bufferView],len={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]; if(v.byteStride)throw Error('Interleaved GLB unsupported'); const p=start+(v.byteOffset||0)+(a.byteOffset||0),count=a.count*len;
 switch(a.componentType){case 5126:return new Float32Array(raw,p,count);case 5125:return new Uint32Array(raw,p,count);case 5123:return new Uint16Array(raw,p,count);case 5121:return new Uint8Array(raw,p,count);default:throw Error('Unsupported GLB accessor');}}
 return j.meshes.flatMap(m=>m.primitives.map(p=>{const mat=j.materials[p.material]?.pbrMetallicRoughness||{},coated=!!mat.baseColorTexture;const pos=acc(p.attributes.POSITION),norm=acc(p.attributes.NORMAL),idx=acc(p.indices);if(!(pos instanceof Float32Array)||!(norm instanceof Float32Array)||idx instanceof Float32Array)throw Error('Invalid mesh'); const base:V=coated?(url.includes('cup-ha-')?[.83,.79,.70]:[.52,.57,.62]):(mat.baseColorFactor?.slice(0,3) as V||[.95,.93,.86]);return {pos,norm,idx,coated,base};}));
}
const cache=new Map<string,Promise<Model>>();
export function loadModel(url:string){let p=cache.get(url);if(!p){p=fetch(url).then(r=>{if(!r.ok)throw Error(`GLB ${r.status}: ${url}`);return r.arrayBuffer()}).then(b=>parseGLB(b,url)).catch(e=>{cache.delete(url);throw e});cache.set(url,p);if(cache.size>12)cache.delete(cache.keys().next().value!);}return p;}
const rad=(n:number)=>n*Math.PI/180;
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mul=(a:Mat,b:Mat):Mat=>a.map((_,i)=>a[i%3]*b[Math.floor(i/3)*3]+a[i%3+3]*b[Math.floor(i/3)*3+1]+a[i%3+6]*b[Math.floor(i/3)*3+2]) as Mat;
const ry=(t:number):Mat=>[Math.cos(t),0,-Math.sin(t),0,1,0,Math.sin(t),0,Math.cos(t)];
// Visual AP convention only: 0° rim horizontal, +anteversion tips opening toward viewer; positive lip is local +Y rotation.
export function orientation(c:CupConfig):Mat{const i=rad(c.inclination),a=rad(c.anteversion),sign=c.side==='right'?-1:1;const x:V=[Math.cos(i),sign*Math.sin(i),0],y:V=[sign*Math.sin(i)*Math.cos(a),-Math.cos(i)*Math.cos(a),Math.sin(a)];return [...x,...y,...cross(x,y)];}
export type Viewport={x:number;y:number;width:number;height:number;ratio:number};
export function fitImage(w:number,h:number,iw:number,ih:number):Viewport{const ratio=Math.min(w/iw,h/ih);return {x:(w-iw*ratio)/2,y:(h-ih*ratio)/2,width:iw*ratio,height:ih*ratio,ratio};}
export function renderCup(canvas:HTMLCanvasElement, models:[Model,Model],c:CupConfig,center:{x:number;y:number},pxPerMm:number,w:number,h:number){
 const ctx=canvas.getContext('2d');if(!ctx||w<1||h<1)return;
 // Crop rendering to a square around cup, not the full viewport. Composite one alpha layer after depth testing.
 const extent=(c.size+Math.abs(c.explodedMm)+8)*pxPerMm;
 const left=Math.max(0,Math.floor(center.x-extent)), top=Math.max(0,Math.floor(center.y-extent)),right=Math.min(w,Math.ceil(center.x+extent)),bottom=Math.min(h,Math.ceil(center.y+extent));
 const d=Math.min(1,1100/w,850/h);const W=Math.max(1,Math.round(w*d)),H=Math.max(1,Math.round(h*d));
 if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}ctx.clearRect(0,0,W,H);if(right<=left||bottom<=top)return;
 const ox=Math.floor(left*d),oy=Math.floor(top*d),cw=Math.min(W-ox,Math.max(1,Math.ceil(right*d)-ox)),ch=Math.min(H-oy,Math.max(1,Math.ceil(bottom*d)-oy));
 const im=ctx.createImageData(cw,ch),pix=im.data,depth=new Float32Array(cw*ch);depth.fill(-Infinity);
 const m=orientation(c),sc=pxPerMm*d;
 const modelMillimeters = 1000 * c.size / modelSize(c.size);
 function draw(parts:Model,r:Mat,off:V){for(const p of parts){const count=p.pos.length/3,v=new Float32Array(count*4);for(let i=0;i<count;i++){const k=i*3,x=p.pos[k]*modelMillimeters,y=p.pos[k+1]*modelMillimeters,z=p.pos[k+2]*modelMillimeters,nx=p.norm[k],ny=p.norm[k+1],nz=p.norm[k+2];const a=r[0]*nx+r[3]*ny+r[6]*nz,b=r[1]*nx+r[4]*ny+r[7]*nz,f=r[2]*nx+r[5]*ny+r[8]*nz;v[i*4]=center.x*d-ox+(r[0]*x+r[3]*y+r[6]*z+off[0])*sc;v[i*4+1]=center.y*d-oy-(r[1]*x+r[4]*y+r[7]*z+off[1])*sc;v[i*4+2]=r[2]*x+r[5]*y+r[8]*z+off[2];v[i*4+3]=.42+.54*Math.max(0,-.3*a+.6*b+.74*f)+.15*Math.max(0,.82*a-.1*b+.55*f)+.16*Math.pow(Math.max(0,-.2*a+.35*b+.91*f),22);}
 const base=c.mode==='2D'?[.31,.96,.62]:p.base;for(let t=0;t<p.idx.length;t+=3){const a=p.idx[t]*4,b=p.idx[t+1]*4,g=p.idx[t+2]*4,ax=v[a],ay=v[a+1],bx=v[b],by=v[b+1],cx=v[g],cy=v[g+1],den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(den)<.00001)continue;const l=Math.max(0,Math.floor(Math.min(ax,bx,cx))),rr=Math.min(cw-1,Math.ceil(Math.max(ax,bx,cx))),t0=Math.max(0,Math.floor(Math.min(ay,by,cy))),b0=Math.min(ch-1,Math.ceil(Math.max(ay,by,cy)));for(let y=t0;y<=b0;y++)for(let x=l;x<=rr;x++){const u=((by-cy)*(x+.5-cx)+(cx-bx)*(y+.5-cy))/den,q=((cy-ay)*(x+.5-cx)+(ax-cx)*(y+.5-cy))/den,j=1-u-q;if(u<-.0001||q<-.0001||j<-.0001)continue;const z=u*v[a+2]+q*v[b+2]+j*v[g+2],i=y*cw+x;if(z<=depth[i])continue;depth[i]=z;let light=u*v[a+3]+q*v[b+3]+j*v[g+3];if(p.coated&&c.mode!=='2D'){const hash=((Math.imul(x+17,374761393)^Math.imul(y+11,668265263))>>>0)%97;light*=.85+.30*hash/96;}const k=i*4;pix[k]=base[0]*light*255;pix[k+1]=base[1]*light*255;pix[k+2]=base[2]*light*255;pix[k+3]=255;}}}}
 draw(models[0],m,[0,0,0]);if(c.showLiner)draw(models[1],mul(m,ry(rad(localLipRotation(c)))),[m[3]*c.explodedMm,m[4]*c.explodedMm,m[5]*c.explodedMm]);
 if(c.mode!=='3D'){const copy=pix.slice();for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){const i=(y*cw+x)*4;if(!copy[i+3])continue;const edge=x===0||x===cw-1||y===0||y===ch-1||!copy[i-1]||!copy[i+7]||!copy[i-4*cw+3]||!copy[i+4*cw+3];if(edge){pix[i]=85;pix[i+1]=238;pix[i+2]=170;pix[i+3]=Math.round(255*c.opacity);}else pix[i+3]=Math.round((c.mode==='2D'?70:255)*c.opacity);}}else for(let i=3;i<pix.length;i+=4)if(pix[i])pix[i]=Math.round(255*c.opacity);
 ctx.putImageData(im,ox,oy);
}
