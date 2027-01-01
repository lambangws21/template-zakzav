export const sizes = [46, 48, 50, 52, 54, 56, 58, 60];
export const lips = [0, 10, 15, 20];
export const initialCup = { id: 'cup-01', mode: '3D', size: 50, coating: 'porous', liner: 20, inclination: 0, anteversion: 1, lipRotation: 81, opacity: .65, position: { x: 400, y: 300 }, side: 'right', showLiner: true, explodedMm: 0 };
export function makeHipCup(side, w = 800, h = 600) {
    return { ...initialCup, id: `cup-${side}`, side, size: 46, coating: 'ha', liner: 20, inclination: 70, anteversion: -12, lipRotation: 227, opacity: .78, position: { x: w * (side === 'right' ? 243 / 800 : 557 / 800), y: h * 350 / 600 } };
}
// 0 = medial rim point in AP reference; mirror lip phase across patient midline.
export function localLipRotation(c) { return c.side === 'right' ? c.lipRotation : 180 - c.lipRotation; }
export const headSize = (size) => size <= 48 ? 28 : size <= 52 ? 32 : 36;
export const paths = (c, base) => [`${base}/cup-${c.coating}-${c.size}.glb`, `${base}/liner-${c.size}-${c.liner}deg.glb`];
export function parseGLB(raw, url) {
    const dv = new DataView(raw);
    if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2)
        throw Error('Unsupported GLB');
    const n = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 20, n))), start = 28 + n;
    if (j.nodes.some(a => a.matrix || a.translation || a.rotation || a.scale))
        throw Error('Transformed GLB nodes unsupported');
    function acc(i) {
        const a = j.accessors[i], v = j.bufferViews[a.bufferView], len = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
        if (v.byteStride)
            throw Error('Interleaved GLB unsupported');
        const p = start + (v.byteOffset || 0) + (a.byteOffset || 0), count = a.count * len;
        switch (a.componentType) {
            case 5126: return new Float32Array(raw, p, count);
            case 5125: return new Uint32Array(raw, p, count);
            case 5123: return new Uint16Array(raw, p, count);
            case 5121: return new Uint8Array(raw, p, count);
            default: throw Error('Unsupported GLB accessor');
        }
    }
    return j.meshes.flatMap(m => m.primitives.map(p => { const mat = j.materials[p.material]?.pbrMetallicRoughness || {}, coated = !!mat.baseColorTexture; const pos = acc(p.attributes.POSITION), norm = acc(p.attributes.NORMAL), idx = acc(p.indices); if (!(pos instanceof Float32Array) || !(norm instanceof Float32Array) || idx instanceof Float32Array)
        throw Error('Invalid mesh'); const base = coated ? (url.includes('cup-ha-') ? [.83, .79, .70] : [.52, .57, .62]) : (mat.baseColorFactor?.slice(0, 3) || [.95, .93, .86]); const colors = p.attributes.COLOR_0 !== undefined ? acc(p.attributes.COLOR_0) : undefined; return { pos, norm, idx, coated, base, colors }; }));
}
const cache = new Map();
export function loadModel(url) {
    const cached = cache.get(url);
    if (cached) {
        // Keep recently used implant sizes resident while browsing other sizes.
        cache.delete(url);
        cache.set(url, cached);
        return cached;
    }
    const pending = fetch(url).then(response => {
        if (!response.ok)
            throw Error(`GLB ${response.status}: ${url}`);
        return response.arrayBuffer();
    }).then(buffer => parseGLB(buffer, url)).catch(error => {
        if (cache.get(url) === pending)
            cache.delete(url);
        throw error;
    });
    cache.set(url, pending);
    if (cache.size > 12)
        cache.delete(cache.keys().next().value);
    return pending;
}
const rad = (n) => n * Math.PI / 180;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => a.map((_, i) => a[i % 3] * b[Math.floor(i / 3) * 3] + a[i % 3 + 3] * b[Math.floor(i / 3) * 3 + 1] + a[i % 3 + 6] * b[Math.floor(i / 3) * 3 + 2]);
const ry = (t) => [Math.cos(t), 0, -Math.sin(t), 0, 1, 0, Math.sin(t), 0, Math.cos(t)];
// Visual AP convention only: 0° rim horizontal, +anteversion tips opening toward viewer; positive lip is local +Y rotation.
export function orientation(c) { const i = rad(c.inclination), a = rad(c.anteversion), sign = c.side === 'right' ? -1 : 1; const x = [Math.cos(i), sign * Math.sin(i), 0], y = [sign * Math.sin(i) * Math.cos(a), -Math.cos(i) * Math.cos(a), Math.sin(a)]; return [...x, ...y, ...cross(x, y)]; }
export function fitImage(w, h, iw, ih) { const ratio = Math.min(w / iw, h / ih); return { x: (w - iw * ratio) / 2, y: (h - ih * ratio) / 2, width: iw * ratio, height: ih * ratio, ratio }; }
// The inner spheres of the supplied liner GLBs are centered at +0.65 mm
// on the local opening axis. Lip rotation is around this same axis.
const linerSocketCenterMm = 0.65;
const cupMeshScale = (size) => size === 62 ? 62 / 60 : 1;
export const screwLengths = [20, 25, 30, 35, 40];
let screwManifest;

export async function loadCupScrews(cup) {
    const lengths = (cup.screwLengthsMm ?? []).slice(0, 3);
    if (!lengths.some((length) => screwLengths.includes(length))) return [];
    screwManifest ??= fetch("/models/screws/manifest.json")
        .then((response) => {
            if (!response.ok) throw new Error("Gagal memuat posisi lubang screw Cup");
            return response.json();
        })
        .catch((error) => { screwManifest = undefined; throw error; });
    const { holes } = await screwManifest;
    const seats = holes[`cup-${cup.coating}-${Math.min(cup.size, 60)}`];
    if (!seats) throw new Error("Posisi lubang screw Cup tidak tersedia");
    return Promise.all(lengths.flatMap((length, index) => {
        if (!screwLengths.includes(length)) return [];
        const { seatMm, axis } = seats[index];
        return [loadModel(`/models/screws/bone-screw-${length}.glb`).then((model) =>
            ({ model, seatMm, axis, length }))];
    }));
}

const rx = (t) => [1, 0, 0, 0, Math.cos(t), Math.sin(t), 0, -Math.sin(t), Math.cos(t)];
export const transformPoint = (matrix, point) => [0, 1, 2].map((i) =>
    matrix[i] * point[0] + matrix[i + 3] * point[1] + matrix[i + 6] * point[2]);
const rz = (t) => [Math.cos(t), Math.sin(t), 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 1];

function cupShellOrientation(cup, rotation, screws) {
    if (cup.screwPosition !== "superior" || !screws.length) return rotation;
    let best = rotation;
    let bestAbove = -1;
    let bestLowest = -Infinity;
    for (let degrees = 0; degrees < 360; degrees++) {
        const candidate = mul(rotation, ry(rad(degrees)));
        const heights = screws.map(({ seatMm: [x, y, z] }) =>
            candidate[1] * x + candidate[4] * y + candidate[7] * z);
        const above = heights.filter((height) => height >= 0).length;
        const lowest = Math.min(...heights);
        if (above > bestAbove || (above === bestAbove && lowest > bestLowest)) {
            best = candidate;
            bestAbove = above;
            bestLowest = lowest;
        }
    }
    return best;
}

export function getFemoralPose(cup, femoral) {
    const side = cup.side === 'right' ? 1 : -1;
    let rotation = mul(mul([side, 0, 0, 0, 1, 0, 0, 0, 1], rz(rad(femoral.angle))), ry(rad(femoral.version)));
    if (femoral.motion) {
        const { flexion, abduction, rotation: axial } = femoral.motion;
        const movement = mul(rx(rad(-flexion)), mul(rz(rad(-side * abduction)), ry(rad(side * axial))));
        rotation = mul(movement, rotation);
    }
    const neck = [0, 1, 2].map((index) =>
        (rotation[index] + rotation[index + 3]) * femoral.neckMm / Math.SQRT2);
    let stemCenter = [femoral.offset[0], femoral.offset[1], femoral.offset[2] ?? 0];
    let headCenter = stemCenter.map((component, index) => component + neck[index]);

    if (femoral.seated) {
        const cupRotation = orientation(cup);
        const socketDepth = linerSocketCenterMm * cupMeshScale(cup.size) + cup.explodedMm;
        headCenter = cupRotation.slice(3, 6).map((axis) => axis * socketDepth);
        stemCenter = headCenter.map((component, index) => component - neck[index]);
    }

    return { rotation, stemCenter, headCenter };
}

export function renderCup(canvas, models, c, center, pxPerMm, w, h, femoral = null, screws = [], scene = null) {
    const ctx = canvas.getContext('2d');
    if (!ctx || w < 1 || h < 1)
        return;
    // Crop rendering to a square around cup, not the full viewport. Composite one alpha layer after depth testing.
    const screwExtent = Math.max(0, ...screws.map(({ seatMm, length }) =>
        Math.hypot(...seatMm) * cupMeshScale(c.size) + length + 4));
    const extent = scene ? Math.max(w, h) : Math.max(screwExtent, (femoral ? Math.max(c.size + Math.abs(c.explodedMm) + 8, 240 * femoral.scale + Math.hypot(...femoral.offset)) : c.size + Math.abs(c.explodedMm) + 8)) * pxPerMm;
    const left = Math.max(0, Math.floor(center.x - extent)), top = Math.max(0, Math.floor(center.y - extent)), right = Math.min(w, Math.ceil(center.x + extent)), bottom = Math.min(h, Math.ceil(center.y + extent));
    const d = Math.min(1, 1100 / w, 850 / h);
    const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
    if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
    }
    ctx.clearRect(0, 0, W, H);
    if (right <= left || bottom <= top)
        return;
    const ox = Math.floor(left * d), oy = Math.floor(top * d), cw = Math.min(W - ox, Math.max(1, Math.ceil(right * d) - ox)), ch = Math.min(H - oy, Math.max(1, Math.ceil(bottom * d) - oy));
    const im = ctx.createImageData(cw, ch), pix = im.data, depth = new Float32Array(cw * ch);
    depth.fill(-Infinity);
    const m = orientation(c), sc = pxPerMm * d;
    function draw(parts, r, off, scale = 1) {
        for (const p of parts) {
            const count = p.pos.length / 3, v = new Float32Array(count * 4);
            for (let i = 0; i < count; i++) {
                const k = i * 3, x = p.pos[k] * 1000 * scale, y = p.pos[k + 1] * 1000 * scale, z = p.pos[k + 2] * 1000 * scale, nx = p.norm[k], ny = p.norm[k + 1], nz = p.norm[k + 2];
                const a = r[0] * nx + r[3] * ny + r[6] * nz, b = r[1] * nx + r[4] * ny + r[7] * nz, f = r[2] * nx + r[5] * ny + r[8] * nz;
                v[i * 4] = center.x * d - ox + (r[0] * x + r[3] * y + r[6] * z + off[0]) * sc;
                v[i * 4 + 1] = center.y * d - oy - (r[1] * x + r[4] * y + r[7] * z + off[1]) * sc;
                v[i * 4 + 2] = r[2] * x + r[5] * y + r[8] * z + off[2];
                v[i * 4 + 3] = .42 + .54 * Math.max(0, -.3 * a + .6 * b + .74 * f) + .15 * Math.max(0, .82 * a - .1 * b + .55 * f) + .16 * Math.pow(Math.max(0, -.2 * a + .35 * b + .91 * f), 22);
            }
            const base = c.mode === '2D' ? [.31, .96, .62] : p.base;
            for (let t = 0; t < p.idx.length; t += 3) {
                const a = p.idx[t] * 4, b = p.idx[t + 1] * 4, g = p.idx[t + 2] * 4, ax = v[a], ay = v[a + 1], bx = v[b], by = v[b + 1], cx = v[g], cy = v[g + 1], den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
                if (Math.abs(den) < .00001)
                    continue;
                const l = Math.max(0, Math.floor(Math.min(ax, bx, cx))), rr = Math.min(cw - 1, Math.ceil(Math.max(ax, bx, cx))), t0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), b0 = Math.min(ch - 1, Math.ceil(Math.max(ay, by, cy)));
                for (let y = t0; y <= b0; y++)
                    for (let x = l; x <= rr; x++) {
                        const u = ((by - cy) * (x + .5 - cx) + (cx - bx) * (y + .5 - cy)) / den, q = ((cy - ay) * (x + .5 - cx) + (ax - cx) * (y + .5 - cy)) / den, j = 1 - u - q;
                        if (u < -.0001 || q < -.0001 || j < -.0001)
                            continue;
                        const z = u * v[a + 2] + q * v[b + 2] + j * v[g + 2], i = y * cw + x;
                        if (z <= depth[i])
                            continue;
                        depth[i] = z;
                        let light = u * v[a + 3] + q * v[b + 3] + j * v[g + 3];
                        if (p.coated && c.mode !== '2D') {
                            const hash = ((Math.imul(x + 17, 374761393) ^ Math.imul(y + 11, 668265263)) >>> 0) % 97;
                            light *= .85 + .30 * hash / 96;
                        }
                        const k = i * 4;
                        for (let ch = 0; ch < 3; ch++) {
                            const factor = p.colors && c.mode !== '2D' ? u*p.colors[p.idx[t]*3+ch]+q*p.colors[p.idx[t+1]*3+ch]+j*p.colors[p.idx[t+2]*3+ch] : 1;
                            pix[k+ch] = base[ch]*factor*light*255;
                        }
                        pix[k + 3] = 255;
                    }
            }
        }
    }
    if (scene) for (const part of scene) draw(part.model, part.rotation, part.offset);
    if (!scene && (!femoral || femoral.showCup)) {
        const shell = cupShellOrientation(c, m, screws);
        draw(models[0], shell, [0, 0, 0], cupMeshScale(c.size));
        for (const { model, axis, seatMm } of screws) {
            // The screw GLB advances along local +Y from its under-head origin.
            const tangent = cross(axis, [0, 0, 1]);
            const lateral = tangent.map((value) => value / Math.hypot(...tangent));
            const rotation = mul(shell, [...lateral, ...axis, ...cross(lateral, axis)]);
            const offset = [0, 1, 2].map((index) =>
                (shell[index] * seatMm[0] + shell[index + 3] * seatMm[1] + shell[index + 6] * seatMm[2]) * cupMeshScale(c.size));
            draw(model, rotation, offset);
        }
        if (c.showLiner)
            draw(models[1], mul(m, ry(rad(localLipRotation(c)))), [m[3] * c.explodedMm, m[4] * c.explodedMm, m[5] * c.explodedMm], cupMeshScale(c.size));
    }
    if (femoral) {
        const { rotation, stemCenter, headCenter } = getFemoralPose(c, femoral);
        if (femoral.showStem)
            draw(femoral.stem, rotation, stemCenter, femoral.scale);
        if (femoral.showHead)
            draw(femoral.head, mul(rotation, rz(-Math.PI / 4)), headCenter);
    }
    if (c.mode !== '3D') {
        const copy = pix.slice();
        for (let y = 0; y < ch; y++)
            for (let x = 0; x < cw; x++) {
                const i = (y * cw + x) * 4;
                if (!copy[i + 3])
                    continue;
                const edge = x === 0 || x === cw - 1 || y === 0 || y === ch - 1 || !copy[i - 1] || !copy[i + 7] || !copy[i - 4 * cw + 3] || !copy[i + 4 * cw + 3];
                if (edge) {
                    pix[i] = 85;
                    pix[i + 1] = 238;
                    pix[i + 2] = 170;
                    pix[i + 3] = Math.round(255 * c.opacity);
                }
                else
                    pix[i + 3] = Math.round((c.mode === '2D' ? 70 : 255) * c.opacity);
            }
    }
    else
        for (let i = 3; i < pix.length; i += 4)
            if (pix[i])
                pix[i] = Math.round(255 * c.opacity);
    ctx.putImageData(im, ox, oy);
}
