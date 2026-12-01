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
