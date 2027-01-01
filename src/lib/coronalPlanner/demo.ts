import type { Key, Landmarks, Mode, Point } from "./geometry";
export type Frame={width:number;height:number};
export const KEY_LABEL:Record<Key,string>={
 fMidM:"Femur — korteks medial, shaft tengah",fMidL:"Femur — korteks lateral, shaft tengah",
 tMidM:"Tibia — korteks medial, shaft tengah",tMidL:"Tibia — korteks lateral, shaft tengah",
 fMid:"Femur — center shaft tengah",tMid:"Tibia — center shaft tengah",
 fProxM:"Femur — korteks medial, shaft proksimal",fProxL:"Femur — korteks lateral, shaft proksimal",
 fDistM:"Femur — korteks medial, shaft distal",fDistL:"Femur — korteks lateral, shaft distal",
 tProxM:"Tibia — korteks medial, shaft proksimal",tProxL:"Tibia — korteks lateral, shaft proksimal",
 tDistM:"Tibia — korteks medial, shaft distal",tDistL:"Tibia — korteks lateral, shaft distal",
 fProx:"Femur — pusat shaft proksimal",fDist:"Femur — pusat shaft distal",
 tProx:"Tibia — pusat shaft proksimal",tDist:"Tibia — pusat shaft distal",
 fMed:"Femur — titik distal kondilus medial",fLat:"Femur — titik distal kondilus lateral",
 tMed:"Tibia — plateau medial",tLat:"Tibia — plateau lateral",
 hip:"Pusat femoral head",knee:"Pusat lutut (referensi bersama)",ankle:"Pusat ankle",
 calA:"Kalibrasi — titik A",calB:"Kalibrasi — titik B"
};
export const ANATOMY_KEYS:Key[]=["fProx","fDist","tProx","tDist","fMed","fLat","tMed","tLat"];
/** Four cortex points and two joint points per bone, in guided order. */
export const CORTEX_KEYS:Key[]=["fProxM","fProxL","fDistM","fDistL","fMed","fLat","tProxM","tProxL","tDistM","tDistL","tMed","tLat"];
export const CORTEX3_KEYS:Key[]=["fProxM","fProxL","fMidM","fMidL","fDistM","fDistL","fMed","fLat","tProxM","tProxL","tMidM","tMidL","tDistM","tDistL","tMed","tLat"];
export const KEY_HINT:Partial<Record<Key,string>>={
 fMidM:"Klik tepi korteks medial di level antara shaft proksimal dan distal.",
 fMidL:"Klik korteks lateral setinggi titik medial tengah.",
 tMidM:"Klik tepi korteks medial di level tengah shaft tibia.",
 tMidL:"Klik korteks lateral tibia setinggi titik medial tengah, bukan fibula.",
 fMid:"Center otomatis dari korteks medial dan lateral.",
 tMid:"Center otomatis dari korteks medial dan lateral.",
 fProxM:"Klik tepi luar korteks medial pada shaft femur proksimal.",
 fProxL:"Klik korteks lateral setinggi titik medial.",
 fDistM:"Klik korteks medial shaft distal, di atas pelebaran metafisis.",
 fDistL:"Klik korteks lateral setinggi titik medial.",
 fMed:"Klik titik paling distal kondilus medial, bukan osteofit.",
 fLat:"Klik titik paling distal kondilus lateral, bukan osteofit.",
 tProxM:"Klik korteks medial shaft tibia, di bawah pelebaran metafisis.",
 tProxL:"Klik korteks lateral tibia setinggi titik medial, bukan fibula.",
 tDistM:"Klik korteks medial tibia sejauh mungkin ke distal pada foto.",
 tDistL:"Klik korteks lateral tibia setinggi titik medial, bukan fibula.",
 tMed:"Klik permukaan subkondral plateau medial, bukan osteofit.",
 tLat:"Klik permukaan subkondral plateau lateral, bukan tibial spine.",
 fProx:"Klik tengah shaft femur proksimal.",fDist:"Klik tengah shaft femur distal.",
 tProx:"Klik tengah shaft tibia proksimal.",tDist:"Klik tengah shaft tibia distal.",
 hip:"Klik pusat caput femur.",knee:"Klik pusat lutut.",ankle:"Klik pusat ankle.",
 calA:"Klik ujung pertama benda kalibrasi.",calB:"Klik ujung kedua benda kalibrasi."
};
export const LONG_KEYS:Key[]=["hip","knee","ankle"];
export const CAL_KEYS:Key[]=["calA","calB"];
export function demo(mode:Mode,medialLeft=true):{frame:Frame;points:Landmarks;knownMm:number}{
 const long=mode==="long";
 const frame={width:420,height:long?940:540};
 const cy=long?485:270;
 const x=210,w=116;
 const fTilt=6.1*Math.PI/180,tTilt=6.8*Math.PI/180;
 const points:Landmarks={
  fProx:{x,y:cy-185},fDist:{x,y:cy-65},
  tProx:{x,y:cy+70},tDist:{x,y:cy+205},
  fMed:{x:x-w/2,y:cy+w/2*Math.tan(fTilt)},
  fLat:{x:x+w/2,y:cy-w/2*Math.tan(fTilt)},
  tMed:{x:x-w/2,y:cy+30+w/2*Math.tan(tTilt)},
  tLat:{x:x+w/2,y:cy+30-w/2*Math.tan(tTilt)},
  calA:{x:35,y:cy+120},calB:{x:35,y:cy+200}
 };
 if(long){
  points.hip={x:x-(cy+15-65)*Math.tan(7*Math.PI/180),y:65};
  points.knee={x,y:cy+15};
  // Reference center differs slightly from native tibial shaft (example only).
  points.ankle={x:x-18,y:880};
 }
 if(!medialLeft)for(const k of Object.keys(points) as Key[]){
  const p=points[k] as Point; points[k]={x:frame.width-p.x,y:p.y};
 }
 return {frame,points,knownMm:50};
}

/** Educational points registered to the licensed radiographs, in source-image pixels. */
type GuideCoordinates = Partial<Record<Key, readonly [number, number]>>;
type GuideRadiograph = {
  src: string;
  width: number;
  height: number;
  sourceUrl: string;
  credit: string;
  licenseUrl: string;
  license: string;
  points: GuideCoordinates;
};

const AP_GUIDES: Record<"L" | "R", GuideRadiograph> = {
  L: {
    src: "/images/guides/coronal/knee-ap-left.jpg", width: 800, height: 1003,
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Knee_Front_X-ray.jpg",
    credit: "Stefan de Konink", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    points: {
      fProxM:[326,90], fProxL:[456,90], fMidM:[314,190], fMidL:[457,190], fDistM:[298,280], fDistL:[467,280],
      fMed:[284,542], fLat:[466,536], tMed:[278,555], tLat:[484,550],
      tProxM:[301,725], tProxL:[463,725], tMidM:[317,820], tMidL:[443,820], tDistM:[326,910], tDistL:[426,910],
    },
  },
  R: {
    src: "/images/guides/coronal/knee-ap-right.jpg", width: 1067, height: 1913,
    sourceUrl: "https://commons.wikimedia.org/wiki/File:X-ray_of_a_normal_knee_by_anteroposterior_projection.jpg",
    credit: "Mikael Häggström", license: "CC0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    points: {
      fProxM:[722,130], fProxL:[328,130], fMidM:[750,260], fMidL:[320,260], fDistM:[787,395], fDistL:[302,395],
      fMed:[720,954], fLat:[280,934], tMed:[728,1009], tLat:[270,989],
      tProxM:[711,1430], tProxL:[330,1430], tMidM:[678,1630], tMidL:[385,1630], tDistM:[665,1800], tDistL:[396,1800],
    },
  },
};

const LONG_GUIDE = {
  src: "/images/guides/coronal/long-leg.jpg", width: 548, height: 1542,
  sourceUrl: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8079331/",
  credit: "Bini et al. (2021), Fig. S1", license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
};
const LONG_POINTS: Record<"L" | "R", GuideCoordinates> = {
  L: {
    fProxM:[424,480], fProxL:[463,480], fMidM:[402,620], fMidL:[444,620], fDistM:[379,770], fDistL:[430,770],
    fMed:[356,909], fLat:[425,907], tMed:[353,921], tLat:[424,920],
    tProxM:[357,1050], tProxL:[403,1050], tMidM:[345,1200], tMidL:[391,1200], tDistM:[323,1350], tDistL:[366,1350],
    hip:[417,289], knee:[390,913], ankle:[333,1468],
  },
  R: {
    fProxM:[145,480], fProxL:[107,480], fMidM:[158,620], fMidL:[121,620], fDistM:[174,770], fDistL:[130,770],
    fMed:[193,912], fLat:[125,911], tMed:[190,923], tLat:[119,922],
    tProxM:[184,1050], tProxL:[135,1050], tMidM:[185,1200], tMidL:[144,1200], tDistM:[201,1350], tDistL:[159,1350],
    hip:[142,289], knee:[160,915], ankle:[200,1470],
  },
};

export function coronalGuideImage(mode: Mode, side: "L" | "R"): GuideRadiograph {
  return mode === "ap" ? AP_GUIDES[side] : { ...LONG_GUIDE, points: LONG_POINTS[side] };
}

export function coronalGuidePoint(key: Key, side: "L" | "R", medialLeft: boolean, mode: Mode = "long"): Point | undefined {
  const { points, width } = coronalGuideImage(mode, side);
  let coordinate = points[key];
  if (!coordinate && /^(f|t)(Prox|Mid|Dist)$/.test(key)) {
    const med = points[(key + "M") as Key], lat = points[(key + "L") as Key];
    if (med && lat) coordinate = [(med[0]+lat[0])/2, (med[1]+lat[1])/2];
  }
  if (!coordinate) return undefined;
  return { x: medialLeft === (side === "L") ? coordinate[0] : width-coordinate[0], y: coordinate[1] };
}
