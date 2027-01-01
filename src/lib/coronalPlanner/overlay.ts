import {
  add,
  mid,
  mul,
  norm,
  sub,
  unit,
  resectionRegion,
  resectionColors,
  anatomyColors,
  SHAFT_PAIRS,
  ALL_SHAFT_PAIRS,
  signedAngle,
  jointReference,
  measureBone,
  axis,
  dot,
  rotate,
  type Point,
  type Key,
  type Landmarks,
  type Bone,
} from "./geometry.ts";
import {
  keysFor,
  results,
  measurementLandmarks,
  type CoronalCase,
  type Target,
} from "./workspace.ts";
import { estimateVCA } from "../hka/alignmentBounds.ts";
export const colors = {
  axis: "#22d3ee",
  mechanical: "#facc15",
  joint: "#ef4444",
  cut: "#4ade80",
  cal: "#c4b5fd",
  cortex: "#D9B947",
};
export function landmarkColor(key: Key) {
  if (key.startsWith("cal")) return colors.cal;
  if (ALL_SHAFT_PAIRS.some((s) => s.medial === key || s.lateral === key)) return colors.cortex;
  if (key === "knee") return "#F8FAFC";
  if (key === "hip") return anatomyColors.femur.mechanical;
  if (key === "ankle") return anatomyColors.tibia.mechanical;
  const palette = key.startsWith("f") ? anatomyColors.femur : anatomyColors.tibia;
  return key.endsWith("Med") || key.endsWith("Lat") ? palette.joint : palette.axis;
}
export type BoneLayer = "reference" | "mechanical" | "actual" | "cut" | "hatch" | "thickness" | "cortex";
export type Visibility = {
  bones?: Partial<Record<Bone, Partial<Record<BoneLayer, boolean>>>>;
  reference: boolean;
  mechanical: boolean;
  actual: boolean;
  cut: boolean;
  hatch?: boolean;
  thickness?: boolean;
  hatchOpacity?: number;
  cortex?: boolean;
  /** Only the measured angles, sides and thickness; no target until a depth is chosen. */
  compact?: boolean;
};
export function boneLayerVisible(show: Partial<Visibility>, bone: Bone, layer: BoneLayer) {
  return (show.bones?.[bone]?.[layer] ?? show[layer]) !== false;
}
export function setBoneLayerVisible(show: Visibility, bone: Bone, layer: BoneLayer, visible: boolean): Visibility {
  return {
    ...show,
    bones: { ...show.bones, [bone]: { ...show.bones?.[bone], [layer]: visible } },
  };
}
export const cutIsPlaced = (h: { target: Target; mm: number | null }) => h.target.depth !== null && !!h.mm;
export type DisplayMode = "both" | "femur" | "tibia" | "split";
export type Project = (x: number, y: number) => Point;
export const displayKeys = (d: CoronalCase, display: DisplayMode) =>
  keysFor(d.mode, d.shaftMethod).filter(
    (k) =>
      display === "both" ||
      display === "split" ||
      k.startsWith("cal") ||
      k === "knee" ||
      (display === "femur"
        ? k.startsWith("f") || k === "hip"
        : k.startsWith("t") || k === "ankle"),
  );
export type CoronalLineCenter = {
  point: Point;
  color: string;
  points: Landmarks;
};

export function coronalLineCenters(d: CoronalCase, display: DisplayMode, show: Pick<Visibility, "reference" | "actual" | "bones">): CoronalLineCenter[] {
  const centers: CoronalLineCenter[] = [];
  const measured = measurementLandmarks(d);
  for (const bone of ["femur", "tibia"] as const) {
    if (display !== "both" && display !== "split" && display !== bone) continue;
    const prefix = bone === "femur" ? "f" : "t";
    const shaft: [Key, Key] = [`${prefix}Prox`, `${prefix}Dist`];
    const joint: [Key, Key] = [`${prefix}Med`, `${prefix}Lat`];
    for (const [keys, visible, color] of [
      [shaft, boneLayerVisible(show, bone, "reference"), anatomyColors[bone].axis],
      [joint, boneLayerVisible(show, bone, "actual"), anatomyColors[bone].joint],
    ] as const) {
      const a = measured[keys[0]], b = measured[keys[1]];
      if (!visible || !a || !b || norm(sub(a,b)) < 1e-6) continue;
      const points: Landmarks = { [keys[0]]: d.points[keys[0]] ?? a, [keys[1]]: d.points[keys[1]] ?? b };
      if (keys === shaft) {
        for (const pair of ALL_SHAFT_PAIRS.filter(pair => pair.bone === bone)) {
          for (const key of [pair.medial, pair.lateral, pair.mid]) {
            if (d.points[key]) points[key] = d.points[key];
          }
        }
      }
      centers.push({ point: mid(a,b), color, points });
    }
  }
  return centers;
}

export function coronalCortexCenters(d: CoronalCase, display: DisplayMode, show: Pick<Visibility,"reference" | "bones" | "cortex">): CoronalLineCenter[] {
  if (d.shaftMethod !== "cortex" && d.shaftMethod !== "cortex3") return [];
  const pairs = d.shaftMethod === "cortex3" ? ALL_SHAFT_PAIRS : SHAFT_PAIRS;
  return pairs.flatMap(pair => {
    if (display !== "both" && display !== "split" && display !== pair.bone) return [];
    if (!boneLayerVisible(show,pair.bone,"cortex")) return [];
    const med = d.points[pair.medial], lat = d.points[pair.lateral];
    if (!med || !lat) return [];
    const center = mid(med,lat);
    return [{point:center,color:anatomyColors[pair.bone].axis,points:{[pair.medial]:med,[pair.lateral]:lat,[pair.mid]:center}}];
  });
}

/** Translate all measured points defining the line as one rigid segment. */
export function moveCoronalLineCenter(center: CoronalLineCenter, delta: Point, d: CoronalCase): Landmarks {
  const points = Object.values(center.points);
  const dx = Math.max(-Math.min(...points.map(p => p.x)), Math.min(delta.x, d.frame.width - Math.max(...points.map(p => p.x))));
  const dy = Math.max(-Math.min(...points.map(p => p.y)), Math.min(delta.y, d.frame.height - Math.max(...points.map(p => p.y))));
  const next = { ...d.points };
  for (const [key, p] of Object.entries(center.points) as [Key, Point][]) {
    next[key] = { x: p.x + dx, y: p.y + dy };
  }
  return next;
}

export function hitCoronalLineCenter(d: CoronalCase, project: Project, point: Point, touch: boolean, display: DisplayMode, show: Pick<Visibility, "reference" | "actual" | "bones" | "cortex">) {
  let best: CoronalLineCenter | undefined;
  let distance = touch ? 23 : 13;
  for (const center of [...coronalCortexCenters(d,display,show),...coronalLineCenters(d, display, show)]) {
    const screen = project(center.point.x, center.point.y);
    const n = norm(sub(screen, point));
    if (n < distance) {
      distance = n;
      best = center;
    }
  }
  return best;
}

/** A transverse cortical diameter with two round edge markers and its automatic midpoint. */
export function drawCortexDiameter(
  ctx: CanvasRenderingContext2D, project: Project, medial: Point, lateral: Point,
  axisColor: string, lineWidth: number, markers = true, activeEdge?: "medial" | "lateral",
) {
  const a = project(medial.x,medial.y), b = project(lateral.x,lateral.y);
  const center = mid(a,b);
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(a.x,a.y);
  ctx.lineTo(b.x,b.y);
  ctx.strokeStyle = "rgba(15,23,42,0.65)";
  ctx.lineWidth = lineWidth + 2;
  ctx.stroke();
  ctx.strokeStyle = colors.cortex;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  if (markers) {
    for (const [point, color, radius, active] of [
      [a,colors.cortex,5,activeEdge === "medial"],
      [b,colors.cortex,5,activeEdge === "lateral"],
      [center,axisColor,4,false],
    ] as const) {
      ctx.beginPath();
      ctx.fillStyle = "#263238";
      ctx.strokeStyle = active ? "#FFFFFF" : color;
      ctx.lineWidth = active ? 2.5 : 1.8;
      ctx.arc(point.x,point.y,radius,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
      if (point === center) {
        ctx.beginPath();
        ctx.fillStyle = color;
        ctx.arc(point.x,point.y,1.7,0,Math.PI*2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export function drawLineCenterHandle(ctx: CanvasRenderingContext2D, project: Project, point: Point, color: string) {
  const q = project(point.x, point.y);
  ctx.save();
  ctx.setLineDash([]);
  ctx.fillStyle = "#0f172a";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(q.x, q.y, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(q.x, q.y, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function splitProject(
  project: Project,
  bone: Bone,
  width: number,
  height: number,
): Project {
  return (x, y) => {
    const p = project(x, y);
    return {
      x: p.x * 0.5 + (bone === "tibia" ? width / 2 : 0),
      y: p.y * 0.5 + height / 4,
    };
  };
}
export function splitUnproject(
  unproject: Project,
  bone: Bone,
  width: number,
  height: number,
): Project {
  return (x, y) =>
    unproject(
      (x - (bone === "tibia" ? width / 2 : 0)) * 2,
      (y - height / 4) * 2,
    );
}
type OverlayLabel = {
  x: number;
  y: number;
  text: string;
  color: string;
  align: CanvasTextAlign;
  font: string;
  priority: number;
};
type LabelWriter = (label: OverlayLabel) => void;
type LabelBounds = { left: number; right: number; top: number; bottom: number };

function paintLabels(
  ctx: CanvasRenderingContext2D,
  labels: OverlayLabel[],
  bounds?: LabelBounds,
  handlePoints: Point[] = [],
) {
  const width = ctx.canvas?.clientWidth || ctx.canvas?.width || Infinity;
  const height = ctx.canvas?.clientHeight || ctx.canvas?.height || Infinity;
  const { left, right, top, bottom } = bounds ?? {
    left: 0,
    right: width,
    top: 0,
    bottom: height,
  };
  const placed: { x: number; y: number; width: number }[] = handlePoints.map(
    (p) => ({ x: p.x - 11, y: p.y, width: 22 }),
  );
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#020617";
  ctx.shadowBlur = 3;
  // Reserve the thickness captions first, then move other captions away
  // from them while keeping their anatomical anchors.
  for (const label of [...labels].sort((a, b) => b.priority - a.priority)) {
    ctx.font = label.font;
    const w = ctx.measureText(label.text).width;
    const offset =
      label.align === "right" ? w : label.align === "center" ? w / 2 : 0;
    const x = Math.max(left + 4, Math.min(right - w - 4, label.x - offset));
    const yBase = Math.max(top + 9, Math.min(bottom - 9, label.y));
    let y = yBase;
    for (const dy of [
      0, -15, 15, -30, 30, -45, 45, -60, 60, -75, 75, -90, 90,
    ]) {
      const candidate = yBase + dy;
      if (candidate < top + 9 || candidate > bottom - 9) continue;
      if (
        !placed.some(
          (p) =>
            Math.abs(p.y - candidate) < 16 &&
            p.x < x + w + 4 &&
            x < p.x + p.width + 4,
        )
      ) {
        y = candidate;
        break;
      }
    }
    placed.push({ x, y, width: w });
    ctx.fillStyle = label.color;
    ctx.fillText(label.text, x, y);
  }
  ctx.restore();
}

/** Translucent, diagonally hatched projection of the resected region. */
export function drawResectionBand(
  ctx: CanvasRenderingContext2D,
  project: Project,
  med: Point,
  lat: Point,
  through: Point,
  normal: Point,
  color: string,
  opacity = 0.65,
) {
  const points = resectionRegion(med, lat, through, normal).map((p) =>
    project(p.x, p.y),
  );
  if (
    points.length < 3 ||
    !points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
  )
    return;
  const x0 = Math.min(...points.map((p) => p.x)),
    x1 = Math.max(...points.map((p) => p.x));
  const y0 = Math.min(...points.map((p) => p.y)),
    y1 = Math.max(...points.map((p) => p.y));
  const height = y1 - y0,
    step = Math.max(7, (x1 - x0 + height) / 180);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.globalAlpha = Math.max(
    0.15,
    Math.min(0.8, Number.isFinite(opacity) ? opacity : 0.65),
  );
  ctx.fill();
  ctx.clip();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let x = x0 - height; x <= x1; x += step) {
    ctx.moveTo(x, y1);
    ctx.lineTo(x + height, y0);
  }
  // A dark under-stroke separates each diagonal from bright cortical bone;
  // the coloured inner stroke matches the selected resection line.
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = "#052e16";
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.restore();
}

export type ResectionBandSpec = {
  bone: Bone;
  med: Point;
  lat: Point;
  through: Point;
  normal: Point;
  color: string;
  opacity?: number;
  lineWidth?: number;
  span?: number;
  medialMm?: number | null;
  lateralMm?: number | null;
};

export function hasResectionBand(band: ResectionBandSpec) {
  return resectionRegion(band.med, band.lat, band.through, band.normal).length >= 3;
}

type SavedHatch = {
  resectionArtifact?: string | null;
  resectionScope?: string | null;
  resectionBandKeys?: string[] | null;
  resectionBone?: string | null;
  name?: string;
  hidden?: boolean;
};
export function isSavedResectionHatch(layer: SavedHatch | null | undefined) {
  return Boolean(layer?.resectionArtifact === "hatch" || layer?.resectionArtifact === "auto-hatch" || layer?.name?.startsWith("Arsiran reseksi ·"));
}

/** Visibility controls apply only to the current side and image mode. */
export function setResectionHatchVisibility<T extends SavedHatch>(layers:T[],scope:string,visible:boolean,bone?:Bone,otherVisible=true) {
  const matching=(layer:T)=>isSavedResectionHatch(layer)&&layer.resectionScope===scope;
  const boneOf=(layer:T)=>layer.resectionBone??(layer.resectionBandKeys?.length===1
    ? (layer.resectionBandKeys[0].startsWith('["femur",')?"femur":layer.resectionBandKeys[0].startsWith('["tibia",')?"tibia":null)
    : layer.resectionBandKeys?.length===2?"combined":null);
  const combinedWasVisible=!!bone&&layers.some(layer=>matching(layer)&&boneOf(layer)==="combined"&&!layer.hidden);
  const next=layers.map(layer=>{
    if(!matching(layer))return layer;
    const layerBone=boneOf(layer);
    const hidden=!bone||layerBone===bone ? !visible : layerBone==="combined" ? true : combinedWasVisible ? !otherVisible : layer.hidden;
    return layer.hidden===hidden?layer:{...layer,hidden};
  });
  return next.every((layer,index)=>layer===layers[index])?layers:next;
}
export function setResectionCutVisibility<T extends {resectionGuide?:string|null;hidden?:boolean}>(lines:T[],scope:string,visible:boolean,bone?:Bone) {
  const next=lines.map(line=>{
    if(!line.resectionGuide?.startsWith(scope+":")||!line.resectionGuide.endsWith(":cut")||
      (bone&&!line.resectionGuide.startsWith(scope+":"+bone+":")))return line;
    return line.hidden===!visible?line:{...line,hidden:!visible};
  });
  return next.every((line,index)=>line===lines[index])?lines:next;
}

/** Preserve manual snapshots, replace combined/stale automatic snapshots, and fill missing individual bands. */
export function planIndividualHatchLayers<T extends SavedHatch>(layers: T[], scope: string, keys: string[]) {
  const wanted = new Set(keys);
  const retained = layers.filter(layer => layer.resectionArtifact !== "auto-hatch" || layer.resectionScope !== scope ||
    (layer.resectionBandKeys?.length === 1 && layer.resectionBandKeys.every(key => wanted.has(key))));
  const covered = new Set(retained.filter(layer => isSavedResectionHatch(layer) && layer.resectionScope === scope &&
    layer.resectionBandKeys?.length === 1).flatMap(layer => layer.resectionBandKeys ?? []));
  const missing = keys.filter(key => !covered.has(key));
  return {retained: missing.length ? retained.map(layer => isSavedResectionHatch(layer) && layer.resectionScope === scope &&
    (layer.resectionBandKeys?.length ?? 0) > 1 && layer.resectionBandKeys?.every(key => wanted.has(key)) ? {...layer, hidden: true} : layer) : retained, missing};
}

/** Tight crop-local bounds, including the outline and antialiasing margin. */
export function resectionSnapshotBounds(bands: ResectionBandSpec[], imageWidth: number, imageHeight: number) {
  if (![imageWidth, imageHeight].every(value => Number.isFinite(value) && value > 0)) return null;
  const extents = bands.flatMap(band => {
    const polygon = resectionRegion(band.med, band.lat, band.through, band.normal);
    if (polygon.length < 3) return [];
    const padding = Math.max(2, band.lineWidth ?? 2) / 2 + 1;
    return [{
      left: Math.min(...polygon.map(point => point.x)) - padding,
      top: Math.min(...polygon.map(point => point.y)) - padding,
      right: Math.max(...polygon.map(point => point.x)) + padding,
      bottom: Math.max(...polygon.map(point => point.y)) + padding,
    }];
  });
  if (!extents.length) return null;
  const x = Math.max(0, Math.floor(Math.min(...extents.map(bounds => bounds.left))));
  const y = Math.max(0, Math.floor(Math.min(...extents.map(bounds => bounds.top))));
  const right = Math.min(imageWidth, Math.ceil(Math.max(...extents.map(bounds => bounds.right))));
  const bottom = Math.min(imageHeight, Math.ceil(Math.max(...extents.map(bounds => bounds.bottom))));
  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}

/** Paint just the planned resection into a transparent, image-aligned layer. */
export function drawResectionSnapshot(ctx: CanvasRenderingContext2D, project: Project, band: ResectionBandSpec, outline = true) {
  const polygon = resectionRegion(band.med, band.lat, band.through, band.normal);
  if (polygon.length < 3) return false;
  drawResectionBand(ctx, project, band.med, band.lat, band.through, band.normal, band.color, band.opacity);
  if (!outline) return true;
  const points = polygon.map(p => project(p.x,p.y));
  ctx.save();
  ctx.strokeStyle=band.color;
  ctx.globalAlpha=1;
  ctx.lineWidth=band.lineWidth??2;
  ctx.lineJoin="round";
  ctx.lineCap="round";
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(points[0].x,points[0].y);
  for(const p of points.slice(1))ctx.lineTo(p.x,p.y);
  ctx.closePath();
  ctx.stroke();
  const a=points[2],b=points[3];
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  ctx.lineWidth=Math.max(2,band.lineWidth??2);ctx.stroke();
  ctx.restore();
  return true;
}

export function coronalResectionBands(d: CoronalCase, show: Visibility, lineWidth=2, includeEmpty=false): ResectionBandSpec[] {
  const r=results(d), bands:ResectionBandSpec[]=[];
  for(const bone of ["femur","tibia"] as const){
    const m=bone==="femur"?r.f:r.t,cut=bone==="femur"?r.fp:r.tp;
    if(m&&cut?.through)bands.push({bone,med:m.med,lat:m.lat,through:cut.through,normal:cut.normal,color:resectionColors[bone],opacity:show.hatchOpacity,lineWidth,span:norm(sub(m.lat,m.med))*.8,medialMm:cut.medialMm,lateralMm:cut.lateralMm});
  }
  return includeEmpty ? bands : bands.filter(hasResectionBand);
}

type ResectionRaster = {
  bounds: {x: number; y: number; width: number; height: number};
  bands: ResectionBandSpec[];
};

/** Render the original snapshot independently of any later layer transforms. */
export function rasterizeResectionHatch(raster: ResectionRaster, width?: number, height?: number) {
  const {bounds,bands}=raster;
  if (!bounds || !Array.isArray(bands) || !bands.length) return null;
  width=width??Math.ceil(bounds.width);
  height=height??Math.ceil(bounds.height);
  if (![bounds.x,bounds.y,bounds.width,bounds.height,width,height].every(Number.isFinite) ||
    !(bounds.width>0 && bounds.height>0 && width>0 && height>0)) return null;
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(width);
  canvas.height=Math.ceil(height);
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  ctx.scale(canvas.width/bounds.width,canvas.height/bounds.height);
  let painted=false;
  for(const band of bands) painted=drawResectionSnapshot(ctx,(x,y)=>({x:x-bounds.x,y:y-bounds.y}),band,false)||painted;
  return painted ? {image:canvas,imageSrc:canvas.toDataURL("image/png")} : null;
}

export function resectionBandKey(band: ResectionBandSpec) {
  return JSON.stringify([band.bone,band.med,band.lat,band.through,band.normal,band.color,band.opacity??.65]);
}

/** Recover snapshots saved before their compact raster recipe was included. */
function resectionBandsFromKeys(keys: string[] | null | undefined): ResectionBandSpec[] {
  return (keys??[]).flatMap(key=>{
    try {
      const [bone,med,lat,through,normal,color,opacity]=JSON.parse(key);
      if((bone!=="femur"&&bone!=="tibia") || ![med,lat,through,normal].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)) ||
        typeof color!=="string" || (opacity!=null&&!Number.isFinite(opacity)))return [];
      const band={bone,med,lat,through,normal,color,opacity} as ResectionBandSpec;
      return hasResectionBand(band)?[band]:[];
    } catch { return []; }
  });
}

export function createResectionHatchLayer({bands,id,auto=false,hidden=false,scope,imageWidth,imageHeight}: {
  bands: ResectionBandSpec[]; id: number; auto?: boolean; hidden?: boolean; scope: string; imageWidth: number; imageHeight: number;
}) {
  const bounds=resectionSnapshotBounds(bands,imageWidth,imageHeight);
  if(!bounds)return null;
  const resectionRaster={bounds,bands};
  const raster=rasterizeResectionHatch(resectionRaster);
  if(!raster)return null;
  return {
    id,kind:"upload",...raster,
    name:"Arsiran reseksi · "+(bands.length===2?"Femur + Tibia":bands[0].bone==="femur"?"Femur":"Tibia"),
    sourceX:0,sourceY:0,sourceWidth:raster.image.width,sourceHeight:raster.image.height,
    displayWidth:bounds.width,displayHeight:bounds.height,
    centerX:bounds.x+bounds.width/2,centerY:bounds.y+bounds.height/2,
    rotation:0,flipX:false,flipY:false,opacity:1,contrast:100,level:100,
    lockScale:true,lockRotation:false,hidden,groupId:null,
    resectionArtifact:auto?"auto-hatch":"hatch",resectionBandKeys:bands.map(resectionBandKey),
    resectionScope:scope,resectionBone:bands.length===2?"combined":bands[0].bone,resectionRaster,
  };
}

export function restoreResectionHatchLayer<T extends SavedHatch & {
  resectionRaster?: ResectionRaster | null; sourceWidth: number; sourceHeight: number;
}>(layer:T,imageWidth:number,imageHeight:number) {
  if(!isSavedResectionHatch(layer))return null;
  let recipe=layer.resectionRaster;
  if(!recipe) {
    const bands=resectionBandsFromKeys(layer.resectionBandKeys);
    const bounds=resectionSnapshotBounds(bands,imageWidth,imageHeight);
    if(!bounds)return null;
    recipe={bounds,bands};
  }
  const raster=rasterizeResectionHatch(recipe,layer.sourceWidth,layer.sourceHeight);
  return raster ? {...layer,...raster,resectionRaster:recipe} : null;
}

/** Native measurement segments retained when the planner is closed. */
export function resectionGuideSpecs(
  band: ResectionBandSpec,
  anatomy: {prox?:Point;dist?:Point},
  palette: {axis:string;joint:string;reference:string},
  visible: {axis:boolean;joint:boolean;reference:boolean;cut:boolean},
) {
  const { bone,med,lat,through } = band;
  const normal = unit(band.normal);
  const direction = normal && rotate(normal,90);
  const g = jointReference(anatomy.prox,anatomy.dist,med,lat);
  const name = bone === "femur" ? "Femur" : "Tibia";
  const guides = [];
  const append = (role: keyof typeof visible, title: string, a: Point, b: Point, color: string, type="normal") => {
    guides.push({resectionGuide:bone+":"+role,name:title+" · "+name,type,
      x1:a.x,y1:a.y,x2:b.x,y2:b.y,color,strokeWidth:band.lineWidth??2,
      hidden:!visible[role],showLabel:false});
  };
  if (anatomy.prox && anatomy.dist) append("axis","Anatomical Axis",g?.shaftStart??anatomy.prox,g?.shaftEnd??anatomy.dist,palette.axis);
  append("joint","Actual Joint Line",med,lat,palette.joint);
  if (g) append("reference","Reference 90°",g.referenceStart,g.referenceEnd,palette.reference,"perpendicularGuide");
  if (normal && direction) {
    const center = add(mid(med,lat),mul(normal,dot(sub(through,mid(med,lat)),normal)));
    const span = band.span ?? norm(sub(lat,med))*.8;
    append("cut","Garis potong",add(center,mul(direction,-span)),add(center,mul(direction,span)),band.color);
  }
  return guides;
}

/** Draw calibrated, signed perpendicular distances with end ticks and direct labels. */
export function drawResectionThickness(
  ctx: CanvasRenderingContext2D,
  project: Project,
  med: Point,
  lat: Point,
  through: Point,
  normal: Point,
  medialMm: number,
  lateralMm: number,
  color: string,
  lineWidth = 2,
  writeLabel?: LabelWriter,
  unitLabel: "mm" | "px" = "mm",
) {
  const points = [
    [med, lat, medialMm, "M"],
    [lat, med, lateralMm, "LAT"],
  ] as const;
  const n = unit(normal);
  if (!n) return;
  for (const [point, other, value, side] of points) {
    if (!Number.isFinite(value)) continue;
    const end = add(point, mul(n, dot(sub(through, point), n)));
    const a = project(point.x, point.y),
      b = project(end.x, end.y),
      otherScreen = project(other.x, other.y);
    const outward = unit(sub(a, otherScreen));
    if (
      !outward ||
      ![a, b].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    )
      continue;
    const projectedNormal = unit(sub(project(point.x + n.x, point.y + n.y), a));
    if (!projectedNormal) continue;
    const tick = rotate(projectedNormal, 90),
      paint = value < 0 ? "#fb7185" : color;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = paint;
    ctx.lineWidth = Math.max(0.8, lineWidth * 0.65);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();
    for (const p of [a, b]) {
      const u = add(p, mul(tick, -3.5)),
        v = add(p, mul(tick, 3.5));
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(v.x, v.y);
    }
    ctx.stroke();
    const pos = add(mid(a, b), mul(outward, 9));
    ctx.font = "700 12px system-ui";
    ctx.textBaseline = "middle";
    ctx.textAlign =
      outward.x < -0.25 ? "right" : outward.x > 0.25 ? "left" : "center";
    ctx.shadowColor = "#020617";
    ctx.shadowBlur = 3;
    ctx.fillStyle = paint;
    const text = side + " " + value.toFixed(1) + " " + unitLabel;
    if (writeLabel)
      writeLabel({
        x: pos.x,
        y: pos.y,
        text,
        color: paint,
        align: ctx.textAlign,
        font: ctx.font,
        priority: 2,
      });
    else ctx.fillText(text, pos.x, pos.y);
    ctx.restore();
  }
}

export function drawCutHandle(
  ctx: CanvasRenderingContext2D,
  project: Project,
  point: Point,
  normal: Point,
  kind: "depth" | "angle",
  color: string,
) {
  const p = project(point.x, point.y);
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  if (kind === "angle") {
    ctx.font = "700 15px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f0fdf4";
    ctx.fillText("↻", p.x, p.y);
  } else {
    const n = unit(sub(project(point.x + normal.x, point.y + normal.y), p));
    if (n) {
      const t = rotate(n, 90),
        a = add(p, mul(n, -5)),
        b = add(p, mul(n, 5));
      ctx.strokeStyle = "#f0fdf4";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      for (const [end, sign] of [
        [a, 1],
        [b, -1],
      ] as const) {
        const base = add(end, mul(n, sign * 3));
        const u = add(base, mul(t, -3)),
          v = add(base, mul(t, 3));
        ctx.moveTo(u.x, u.y);
        ctx.lineTo(end.x, end.y);
        ctx.lineTo(v.x, v.y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export type CoronalCutHandle = {
  bone: Bone;
  kind: "depth" | "angle";
  point: Point;
  pivot: Point;
  normal: Point;
  target: Target;
  targetAnatomical: number;
  mm: number | null;
  medialLeft: boolean;
};
export function coronalCutHandles(
  d: CoronalCase,
  display: DisplayMode = "both",
): CoronalCutHandle[] {
  const r = results(d),
    handles: CoronalCutHandle[] = [];
  for (const bone of ["femur", "tibia"] as const) {
    if (
      (display === "femur" && bone === "tibia") ||
      (display === "tibia" && bone === "femur")
    )
      continue;
    const m = bone === "femur" ? r.f : r.t,
      cut = bone === "femur" ? r.fp : r.tp;
    if (!m || !cut) continue;
    const p = measurementLandmarks(d);
    const reference =
      bone === "femur"
        ? jointReference(p.fProx, p.fDist, m.med, m.lat)
        : jointReference(p.tProx, p.tDist, m.med, m.lat);
    const pivot =
      cut.through && cut.medProjection && cut.latProjection
        ? mid(cut.medProjection, cut.latProjection)
        : (reference?.pivot ?? mid(m.med, m.lat));
    const span = norm(sub(m.lat, m.med)) * 0.8;
    const common = {
      bone,
      pivot,
      normal: cut.normal,
      target: bone === "femur" ? d.fTarget : d.tTarget,
      targetAnatomical: cut.targetAnatomical,
      mm: r.mm,
      medialLeft: d.medialLeft,
    };
    if (cut.through) handles.push({ ...common, kind: "depth", point: pivot });
    for (const direction of [-1, 1]) {
      handles.push({
        ...common,
        kind: "angle",
        point: add(pivot, mul(cut.direction, direction * span)),
      });
    }
  }
  return handles;
}
export function hitCoronalCutHandle(
  d: CoronalCase,
  project: Project,
  point: Point,
  touch: boolean,
  display: DisplayMode = "both",
  show?: Visibility,
) {
  let best: CoronalCutHandle | undefined,
    distance = touch ? 23 : 13;
  for (const handle of coronalCutHandles(d, display)) {
    if (show && (!boneLayerVisible(show, handle.bone, "cut") || (show.compact && !cutIsPlaced(handle)))) continue;
    const p = project(handle.point.x, handle.point.y),
      n = norm(sub(p, point));
    if (n < distance) {
      best = handle;
      distance = n;
    }
  }
  return best;
}
export function moveCoronalCutTarget(
  handle: CoronalCutHandle,
  delta: Point,
): Target {
  const { target } = handle;
  if (handle.kind === "depth") {
    if (target.depth == null || !handle.mm || handle.mm <= 0) return target;
    return {
      ...target,
      depth: Math.max(0, target.depth + dot(delta, handle.normal) * handle.mm),
    };
  }
  const ray = sub(handle.point, handle.pivot),
    rotation = signedAngle(ray, add(ray, delta));
  if (rotation == null) return target;
  const change = rotation * (handle.medialLeft ? 1 : -1);
  const lower = Math.max(45 - target.angle, 45 - handle.targetAnatomical);
  const upper = Math.min(135 - target.angle, 135 - handle.targetAnatomical);
  return {
    ...target,
    angle: target.angle + Math.max(lower, Math.min(upper, change)),
  };
}

function drawing(
  ctx: CanvasRenderingContext2D,
  project: Project,
  lineWidth = 2,
  writeLabel?: LabelWriter,
) {
  const line = (a: Point, b: Point, color: string, dash = false) => {
    const u = project(a.x, a.y),
      v = project(b.x, b.y);
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.lineTo(v.x, v.y);
    ctx.setLineDash(dash ? [6, 5] : []);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const label = (a: Point, text: string, color: string, dx = 7, dy = -16) => {
    const q = project(a.x, a.y);
    if (writeLabel) {
      writeLabel({
        x: q.x + dx + 5,
        y: q.y + dy + 10,
        text,
        color,
        align: "left",
        font: ctx.font,
        priority: 0,
      });
      return;
    }
    ctx.save();
    ctx.shadowColor = "#020617";
    ctx.shadowBlur = 3;
    ctx.fillStyle = color;
    ctx.fillText(text, q.x + dx + 5, q.y + dy + 10);
    ctx.restore();
  };
  return { line, label };
}
// Keep the angle caption attached to the outside corner of the square.
export function drawRightAngleLabel(
  ctx: CanvasRenderingContext2D,
  project: Project,
  reference: NonNullable<ReturnType<typeof jointReference>>,
  color: string,
) {
  const pivot = project(reference.pivot.x, reference.pivot.y);
  const corner = project(reference.marker[1].x, reference.marker[1].y);
  const outward = unit(sub(corner, pivot));
  if (!outward) return;
  const position = add(corner, mul(outward, 12));
  ctx.save();
  ctx.font = "600 11px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "#020617";
  ctx.shadowBlur = 3;
  ctx.fillStyle = color;
  ctx.fillText("90°", position.x, position.y);
  ctx.restore();
}

export function drawAnatomyReference(
  ctx: CanvasRenderingContext2D,
  p: Landmarks,
  project: Project,
  bone: Bone,
  show: { reference: boolean; actual: boolean },
  labels = true,
  drawJoint = true,
  lineWidth = 2,
  writeLabel?: LabelWriter,
) {
  const palette = anatomyColors[bone];
  const f = bone === "femur",
    prox = f ? p.fProx : p.tProx,
    dist = f ? p.fDist : p.tDist,
    med = f ? p.fMed : p.tMed,
    lat = f ? p.fLat : p.tLat;
  const g = jointReference(prox, dist, med, lat),
    { line, label } = drawing(ctx, project, lineWidth, writeLabel);
  if (show.reference && prox && dist) {
    const diameterLevels = ALL_SHAFT_PAIRS.filter(pair => pair.bone === bone && p[pair.medial] && p[pair.lateral]);
    const extension = diameterLevels.length >= 2 ? mul(sub(dist,prox),0.08) : {x:0,y:0};
    line(f ? sub(g?.shaftStart ?? prox,extension) : g?.shaftStart ?? prox,
      f ? g?.shaftEnd ?? dist : add(g?.shaftEnd ?? dist,extension),palette.axis);
    if (labels) label(mid(prox, dist), "Anatomical Axis", palette.axis);
  }
  if (show.actual && med && lat) {
    if (drawJoint) line(med, lat, palette.joint);
    if (labels) {
      label(med, "M", palette.joint, -18, -22);
      label(lat, "LAT", palette.joint, 8, -22);
      label(mid(med, lat), f ? "F · Actual Joint Line" : "T · Actual Joint Line", palette.joint, 7, 8);
    }
  }
  if (show.reference && g) {
    line(g.referenceStart, g.referenceEnd, palette.reference, true);
    line(g.marker[0], g.marker[1], palette.reference);
    line(g.marker[1], g.marker[2], palette.reference);
    if (labels) drawRightAngleLabel(ctx, project, g, palette.reference);
  }
  return g;
}
// Native AP / long-leg HKA rendering uses the same intersection engine.
// The landmark labels are original image coordinates, independent of view transforms.
export function drawNativeAnatomy(
  ctx: CanvasRenderingContext2D,
  p: Landmarks,
  project: Project,
  bone: Bone,
  drawJoint = true,
  lineWidth = 2,
  showEstimate = false,
) {
  ctx.save();
  ctx.font = "600 11px system-ui";
  ctx.textBaseline = "middle";
  const g = drawAnatomyReference(
    ctx,
    p,
    project,
    bone,
    { reference: true, actual: true },
    true,
    drawJoint,
    lineWidth,
  );
  const f = bone === "femur",
    a = f ? p.fProx : p.tProx,
    b = f ? p.fDist : p.tDist,
    m = f ? p.fMed : p.tMed,
    l = f ? p.fLat : p.tLat;
  const shaft = axis(a, b);
  if (g && shaft && m && l) {
    const medialLeft = dot(sub(l, m), rotate(shaft, -90)) > 0;
    const measure = measureBone(p, "ap", bone, medialLeft);
    if (measure) {
      const { label } = drawing(ctx, project);
      label(
        g.pivot,
        (f ? "aLDFA " : "aMPTA ") +
          measure.anatomicalAngle.toFixed(1) +
          "° · JLI " +
          measure.inclination.toFixed(1) +
          "°",
        anatomyColors[bone].joint,
        8,
        20,
      );
      const estimate =
        f && showEstimate ? estimateVCA(measure.anatomicalAngle) : null;
      if (estimate) {
        ctx.font = "700 13px system-ui";
        label(
          g.pivot,
          "VCA ≈ " + estimate.deg.toFixed(1) + "° · asumsi",
          colors.mechanical,
          8,
          38,
        );
      }
    }
  }
  ctx.restore();
}
/** `quiet` drops the landmark dots and floating measurement labels while the
 *  cutting line is being dragged, so the cut can be judged against the bone.
 *  Every line stays: the joint line is what the resection is read against. */
export function drawCoronalOverlay(
  ctx: CanvasRenderingContext2D,
  d: CoronalCase,
  project: Project,
  show: Visibility,
  active: Key,
  display: DisplayMode = "both",
  lineWidth = 2,
  labelBounds?: LabelBounds,
  interactive = true,
  quiet = false,
) {
  const r = results(d),
    p = d.points, measured = measurementLandmarks(d);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.font = "600 12px system-ui";
  ctx.textBaseline = "middle";
  const pendingLabels: OverlayLabel[] = [];
  const writeLabel: LabelWriter = (entry) => pendingLabels.push(entry);
  const { line, label } = drawing(ctx, project, lineWidth, writeLabel);
  const femur = display !== "tibia",
    tibia = display !== "femur";
  if (d.mode === "long") {
    if (femur && boneLayerVisible(show, "femur", "mechanical") && p.hip && p.knee) line(p.hip, p.knee, anatomyColors.femur.mechanical);
    if (tibia && boneLayerVisible(show, "tibia", "mechanical") && p.knee && p.ankle) line(p.knee, p.ankle, anatomyColors.tibia.mechanical);
  }
  for (const [m, cut, bone, enabled] of [
    [r.f, r.fp, "femur", femur],
    [r.t, r.tp, "tibia", tibia],
  ] as const) {
    if (!enabled) continue;
    const cutColor = resectionColors[bone];
    const actual = boneLayerVisible(show, bone, "actual");
    const reference = boneLayerVisible(show, bone, "reference");
    const cutVisible = boneLayerVisible(show, bone, "cut");
    if (boneLayerVisible(show, bone, "hatch") && m && cut?.through)
      drawResectionBand(
        ctx,
        project,
        m.med,
        m.lat,
        cut.through,
        cut.normal,
        cutColor,
        show.hatchOpacity,
      );
    const g = drawAnatomyReference(
      ctx,
      measured,
      project,
      bone,
      { reference, actual },
      !quiet && !show.compact,
      true,
      lineWidth,
      writeLabel,
    );
    if (show.compact && actual && bone === (r.t && tibia && boneLayerVisible(show, "tibia", "actual") ? "tibia" : "femur") && m)
      for (const [at, away, text] of [[m.med, m.lat, "M"], [m.lat, m.med, "LAT"]] as const) {
        const q = project(at.x, at.y), v = sub(q, project(away.x, away.y)), out = unit(v);
        // Leave room for thickness captions only once a cut is placed.
        const gap = cutVisible && (r.fp?.through || r.tp?.through) ? 78 : Math.max(24, Math.min(60, norm(v) * 0.4));
        if (out) writeLabel({ x: q.x + out.x * gap, y: q.y + out.y * gap, text, color: "#f8fafc", align: "center", font: "700 13px system-ui", priority: 1 });
      }
    if (!m) continue;
    const center = mid(m.med, m.lat),
      span = norm(sub(m.lat, m.med)) * 0.8;
    if (g && actual)
      label(
        g.pivot,
        (bone === "femur" ? "aLDFA " : "aMPTA ") +
          m.anatomicalAngle.toFixed(1) +
          (show.compact ? "°" : "° · JLI " + m.inclination.toFixed(1) + "°"),
        show.compact ? "#f8fafc" : anatomyColors[bone].joint,
        show.compact ? 14 : 8,
        show.compact ? (bone === "femur" ? -70 : 60) : 20,
      );
    if (!show.compact && g && actual && bone === "femur" && d.mode === "ap") {
      const estimate = estimateVCA(m.anatomicalAngle);
      if (estimate) {
        ctx.save();
        ctx.font = "700 14px system-ui";
        label(
          g.pivot,
          "VCA ≈ " + estimate.deg.toFixed(1) + "° · asumsi",
          colors.mechanical,
          8,
          39,
        );
        ctx.restore();
      }
    }
    if (cutVisible && cut && (!show.compact || cut.through)) {
      const through =
        cut.through && cut.medProjection && cut.latProjection
          ? mid(cut.medProjection, cut.latProjection)
          : (g?.pivot ?? center);
      const start = add(through, mul(cut.direction, -span)),
        end = add(through, mul(cut.direction, span));
      line(start, end, cutColor, !cut.through);
      if (!show.compact) label(
        through,
        "Target Resection " +
          cut.targetAnatomical.toFixed(1) +
          "°" +
          (!cut.through ? " · arah saja" : ""),
        cutColor,
        8,
        -30,
      );
      if (
        boneLayerVisible(show, bone, "thickness") &&
        cut.through &&
        cut.medialMm != null &&
        cut.lateralMm != null
      )
        drawResectionThickness(
          ctx,
          project,
          m.med,
          m.lat,
          cut.through,
          cut.normal,
          cut.medialMm,
          cut.lateralMm,
          cutColor,
          lineWidth,
          writeLabel,
        );
    }
  }
  const cortexMarkers = new Set<Key>();
  const pairedBones = new Set<Bone>();
  if (d.shaftMethod === "cortex" || d.shaftMethod === "cortex3")
    for (const pair of d.shaftMethod === "cortex3" ? ALL_SHAFT_PAIRS : SHAFT_PAIRS) {
      if (!(pair.bone === "femur" ? femur : tibia) || !boneLayerVisible(show,pair.bone,"cortex")) continue;
      const a = p[pair.medial], b = p[pair.lateral];
      if (!a || !b) continue;
      drawCortexDiameter(ctx,project,a,b,anatomyColors[pair.bone].axis,lineWidth,!quiet,
        active === pair.medial ? "medial" : active === pair.lateral ? "lateral" : undefined);
      cortexMarkers.add(pair.medial);
      cortexMarkers.add(pair.lateral);
      pairedBones.add(pair.bone);
    }
  if (p.calA && p.calB) line(p.calA, p.calB, colors.cal, true);
  if (!quiet)
    for (const key of displayKeys(d, display)) {
      const point = p[key];
      if (!point || cortexMarkers.has(key)) continue;
      const q = project(point.x, point.y),
        color = landmarkColor(key);
      ctx.strokeStyle = key === active ? "#fff" : color;
      ctx.lineWidth = key === active ? 2.8 : 1.8;
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(q.x, q.y, key === active ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  const centers = interactive && !quiet ? coronalLineCenters(d, display, show).filter(center =>
    !(pairedBones.has("femur") && center.points.fProx) && !(pairedBones.has("tibia") && center.points.tProx)) : [];
  for (const center of centers) drawLineCenterHandle(ctx, project, center.point, center.color);
  const cutHandles =
    interactive ? coronalCutHandles(d, display).filter((h) => boneLayerVisible(show, h.bone, "cut") && (!show.compact || cutIsPlaced(h))) : [];
  if (!quiet)
    paintLabels(
      ctx,
      pendingLabels,
      labelBounds,
      [...cutHandles, ...centers].map((h) => project(h.point.x, h.point.y)),
    );
  for (const handle of cutHandles)
    drawCutHandle(
      ctx,
      project,
      handle.point,
      handle.normal,
      handle.kind,
      resectionColors[handle.bone],
    );
  ctx.restore();
}
export function hitCoronalPoint(
  d: CoronalCase,
  project: Project,
  point: Point,
  touch: boolean,
  display: DisplayMode = "both",
): Key | undefined {
  let best: Key | undefined,
    dist = touch ? 26 : 14;
  for (const k of displayKeys(d, display)) {
    const p = d.points[k];
    if (!p) continue;
    const q = project(p.x, p.y),
      n = Math.hypot(q.x - point.x, q.y - point.y);
    if (n < dist) {
      best = k;
      dist = n;
    }
  }
  return best;
}
