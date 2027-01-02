// Canvas keys are namespaced because each object type has its own ID counter.
export const planningObjectKey = (kind, id) => `${kind}:${id}`;
export const isGroupablePlanningKey = (key) =>
  /^(line|angle|circle|guide|layer):/.test(key);

export function resolvePlanningGroup(collections, objectKeys) {
  const keys = new Set(objectKeys);
  const selected = Object.entries(collections).flatMap(([kind, items]) =>
    items.filter((item) => keys.has(planningObjectKey(kind, item.id))),
  );
  return {
    count: selected.length,
    groupIds: new Set(selected.map((item) => item.groupId).filter(Boolean)),
  };
}

const coordinates = {
  line: (item) => [
    { x: item.x1, y: item.y1 },
    { x: item.x2, y: item.y2 },
  ],
  angle: (item) => [item.p1, item.p2, item.p3],
  circle: (item) => [{ x: item.cx, y: item.cy }],
  guide: (item) => [item.anchorStart, item.anchorEnd],
};

export function capturePlanningGroup(collections, groupIds, lockedLineIds) {
  return Object.fromEntries(
    Object.entries(collections).map(([kind, items]) => [
      kind,
      new Map(
        items
          .filter(
            (item) =>
              groupIds.has(item.groupId) &&
              (kind !== "line" || !lockedLineIds.has(item.id)) &&
              (kind !== "guide" || !item.locked) &&
              (kind !== "layer" || !item.rotationPivot?.enabled),
          )
          .map((item) => [item.id, item]),
      ),
    ]),
  );
}

export function boundPlanningGroupDelta(origins, dx, dy, width, height) {
  for (const [kind, readPoints] of Object.entries(coordinates)) {
    for (const item of origins[kind].values()) {
      // Saved resection lines are moveable overlays, including when grouped with a cut fragment.
      if (kind === "line" && item.resectionGuide) continue;
      for (const { x, y } of readPoints(item)) {
        // Geometry restored outside the image may move inward without jumping.
        dx = Math.max(Math.min(dx, Math.max(0, width - x)), Math.min(0, -x));
        dy = Math.max(Math.min(dy, Math.max(0, height - y)), Math.min(0, -y));
      }
    }
  }
  return { dx, dy };
}

export function translatePlanningGroupItem(kind, item, origin, dx, dy) {
  if (!origin) return item;
  const shift = (point) => ({ ...point, x: point.x + dx, y: point.y + dy });
  switch (kind) {
    case "line":
      return {
        ...item,
        x1: origin.x1 + dx,
        y1: origin.y1 + dy,
        x2: origin.x2 + dx,
        y2: origin.y2 + dy,
      };
    case "angle":
      return {
        ...item,
        p1: shift(origin.p1),
        p2: shift(origin.p2),
        p3: shift(origin.p3),
      };
    case "circle":
      return { ...item, cx: origin.cx + dx, cy: origin.cy + dy };
    case "guide":
      return {
        ...item,
        anchorStart: shift(origin.anchorStart),
        anchorEnd: shift(origin.anchorEnd),
      };
    case "layer":
      return {
        ...item,
        centerX: Number(origin.centerX || 0) + dx,
        centerY: Number(origin.centerY || 0) + dy,
      };
    default:
      return item;
  }
}

export const MAX_PLANNING_GROUP_NAME_LENGTH = 80;

export function normalizePlanningGroupNames(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, name]) => {
      if (typeof name !== "string") return [];
      const normalized = name.trim().slice(0, MAX_PLANNING_GROUP_NAME_LENGTH);
      return normalized ? [[id, normalized]] : [];
    }),
  );
}

export function nextPlanningGroupName(existingNames) {
  const names = new Set(existingNames);
  let index = 1;
  while (names.has(`Grup ${index}`)) index++;
  return `Grup ${index}`;
}

export function listPlanningGroups(collections, names = {}) {
  const groups = new Map();
  for (const [kind, items] of Object.entries(collections)) {
    for (const item of items) {
      if (!item.groupId) continue;
      const id = item.groupId;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push({
        id: item.id,
        key: planningObjectKey(kind, item.id),
        kind,
        name: item.name,
        hidden: Boolean(item.hidden),
      });
    }
  }

  const reservedNames = Array.from(groups.keys(), (id) =>
    Object.hasOwn(names, id) ? names[id] : null,
  );
  return Array.from(groups, ([id, members]) => {
    const name = Object.hasOwn(names, id)
      ? names[id]
      : nextPlanningGroupName(reservedNames);
    reservedNames.push(name);
    return {
      id,
      name,
      members,
      visibleCount: members.filter((member) => !member.hidden).length,
    };
  });
}

/** Capture every member for a rigid rotation, rejecting groups whose explicit locks forbid it. */
export function capturePlanningGroupRotation(collections, groupId, lockedLineIds) {
  if (!groupId) return null;
  const entries = Object.entries(collections).flatMap(([kind, items]) =>
    items.filter(item => item.groupId === groupId).map(item => ({kind,item})));
  if (entries.length < 2) return null;
  const blocked = entries.some(({kind,item}) =>
    (kind === "layer" && (item.lockRotation || item.rotationPivot?.enabled)) ||
    (kind === "line" && lockedLineIds.has(item.id)) ||
    (kind === "guide" && item.locked));
  if (blocked) return {blocked:true};
  const points = entries.flatMap(({kind,item}) => kind === "layer"
    ? [{x:item.centerX,y:item.centerY}]
    : (coordinates[kind]?.(item) || [])).filter(point=>point && Number.isFinite(point.x)&&Number.isFinite(point.y));
  if (!points.length) return null;
  // A centroid remains invariant after rotating the same group, including repeated degree-step adjustments.
  const pivot={
    x:points.reduce((sum,point)=>sum+point.x,0)/points.length,
    y:points.reduce((sum,point)=>sum+point.y,0)/points.length,
  };
  return {pivot,origins:capturePlanningGroup(collections,new Set([groupId]),lockedLineIds)};
}

export function rotatePlanningGroupItem(kind, item, origin, pivot, angleDeg) {
  if (!origin) return item;
  const theta=angleDeg*Math.PI/180;
  const cos=Math.cos(theta), sin=Math.sin(theta);
  const turn=point=>{
    const dx=point.x-pivot.x, dy=point.y-pivot.y;
    return {...point,x:pivot.x+dx*cos-dy*sin,y:pivot.y+dx*sin+dy*cos};
  };
  switch(kind) {
    case "layer": {
      const center=turn({x:origin.centerX,y:origin.centerY});
      return {...item,centerX:center.x,centerY:center.y,rotation:((Number(origin.rotation||0)+angleDeg)%360+360)%360};
    }
    case "line": {
      const a=turn({x:origin.x1,y:origin.y1}), b=turn({x:origin.x2,y:origin.y2});
      return {...item,x1:a.x,y1:a.y,x2:b.x,y2:b.y};
    }
    case "angle": return {...item,p1:turn(origin.p1),p2:turn(origin.p2),p3:turn(origin.p3)};
    case "circle": {
      const center=turn({x:origin.cx,y:origin.cy});
      return {...item,cx:center.x,cy:center.y,...(Array.isArray(origin.points)?{points:origin.points.map(turn)}:{})};
    }
    case "guide": return origin.anchorStart&&origin.anchorEnd ? {...item,anchorStart:turn(origin.anchorStart),anchorEnd:turn(origin.anchorEnd)} : item;
    default: return item;
  }
}
