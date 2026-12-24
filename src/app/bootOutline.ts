// 背景图自动生成线稿：灰度 → 轻高斯 → Sobel 梯度 → 双线性非极大值抑制 → 双阈值滞后连接
// → 端点优先 + 小间隙桥接的 8 邻域追踪 → 去背景碎线。输出坐标落在 1536×1024 逻辑画布上。
// 旧版只取最尖的一小撮梯度，人物五官、发丝和衣服边缘容易断成零散短划；这里改为保留连续边缘并过滤孤立的背景碎点。

export interface ContourPath {
  pts: [number, number][];
}

export const ART_W = 1536;
export const ART_H = 1024;
const SAMPLE_W = 640;
const SAMPLE_H = 427;
const FX = ART_W / SAMPLE_W;
const FY = ART_H / SAMPLE_H;

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function bilinear(arr: Float32Array, w: number, h: number, x: number, y: number): number {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return 0;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const a = arr[y0 * w + x0];
  const b = arr[y0 * w + x1];
  const c = arr[y1 * w + x0];
  const d = arr[y1 * w + x1];
  return a * (1 - tx) * (1 - ty) + b * tx * (1 - ty) + c * (1 - tx) * ty + d * tx * ty;
}

/** 从图片生成轮廓路径；图片按 cover 方式对齐到 3:2 逻辑画布。 */
export function extractContours(img: HTMLImageElement): ContourPath[] {
  const w = SAMPLE_W;
  const h = SAMPLE_H;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return [];
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);

  const pixels = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  const sat = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const o = i * 4;
    const r = pixels[o];
    const g = pixels[o + 1];
    const b = pixels[o + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    sat[i] = mx > 0 ? (mx - mn) / mx : 0;
  }

  // 轻高斯模糊（[1,2,1] 可分离核）：比 3×3 均值更能保住眼睛、发丝这类细线。
  const blur = new Float32Array(w * h);
  const temp = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const l = x > 0 ? lum[i - 1] : lum[i];
      const r = x < w - 1 ? lum[i + 1] : lum[i];
      temp[i] = (l + 2 * lum[i] + r) / 4;
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const u = y > 0 ? temp[i - w] : temp[i];
      const d = y < h - 1 ? temp[i + w] : temp[i];
      blur[i] = (u + 2 * temp[i] + d) / 4;
    }
  }

  // 亮度梯度 + 饱和度梯度取较大者：人物肤色/黑发与绿色背景交界更稳。
  const mag = new Float32Array(w * h);
  const gxArr = new Float32Array(w * h);
  const gyArr = new Float32Array(w * h);
  const sobel = (arr: Float32Array, x: number, y: number): [number, number] => {
    const i = y * w + x;
    const gx =
      -arr[i - w - 1] -
      2 * arr[i - 1] -
      arr[i + w - 1] +
      arr[i - w + 1] +
      2 * arr[i + 1] +
      arr[i + w + 1];
    const gy =
      -arr[i - w - 1] -
      2 * arr[i - w] -
      arr[i - w + 1] +
      arr[i + w - 1] +
      2 * arr[i + w] +
      arr[i + w + 1];
    return [gx, gy];
  };
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const [lgx, lgy] = sobel(blur, x, y);
      const [sgx, sgy] = sobel(sat, x, y);
      const lm = Math.hypot(lgx, lgy);
      const sm = Math.hypot(sgx, sgy) * 90;
      if (sm > lm) {
        gxArr[i] = sgx;
        gyArr[i] = sgy;
        mag[i] = sm;
      } else {
        gxArr[i] = lgx;
        gyArr[i] = lgy;
        mag[i] = lm;
      }
    }
  }

  // 双线性插值非极大值抑制：边缘更细、更连续。
  const nms = new Float32Array(w * h);
  const candidates: number[] = [];
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = y * w + x;
      const m = mag[i];
      if (m <= 0) continue;
      const gx = gxArr[i];
      const gy = gyArr[i];
      const len = Math.hypot(gx, gy) || 1;
      const dx = gx / len;
      const dy = gy / len;
      const m1 = bilinear(mag, w, h, x + dx, y + dy);
      const m2 = bilinear(mag, w, h, x - dx, y - dy);
      if (m >= m1 && m >= m2) {
        nms[i] = m;
        candidates.push(m);
      }
    }
  }
  if (!candidates.length) return [];
  candidates.sort((a, b) => a - b);
  // 双阈值：保留主要轮廓，并把与强边缘相连的弱边缘接回来；避免只有零散尖点。
  const pick = (q: number): number => candidates[Math.floor((candidates.length - 1) * q)] ?? 0;
  const high = Math.max(18, pick(0.74));
  const low = Math.max(9, high * 0.3);

  const state = new Uint8Array(w * h); // 0 无，1 弱，2 强/已保留
  const queue = new Int32Array(w * h);
  let qh = 0;
  let qt = 0;
  for (let i = 0; i < w * h; i += 1) {
    if (nms[i] >= high) {
      state[i] = 2;
      queue[qt++] = i;
    } else if (nms[i] >= low) {
      state[i] = 1;
    }
  }
  const deltas = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  while (qh < qt) {
    const idx = queue[qh++];
    const x = idx % w;
    const y = (idx / w) | 0;
    for (const [ox, oy] of deltas) {
      const nx = x + ox;
      const ny = y + oy;
      if (nx < 1 || nx >= w - 1 || ny < 1 || ny >= h - 1) continue;
      const ni = ny * w + nx;
      if (state[ni] === 1) {
        state[ni] = 2;
        queue[qt++] = ni;
      }
    }
  }
  const edge = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) if (state[i] === 2) edge[i] = 1;
  if (!edge.some((v) => v)) return [];

  const neighborOffsets = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ] as const;
  const edgeAt = (x: number, y: number): boolean =>
    x >= 1 && x < w - 1 && y >= 1 && y < h - 1 && edge[y * w + x] === 1;
  const degree = (x: number, y: number): number => {
    let n = 0;
    for (const [ox, oy] of neighborOffsets) if (edgeAt(x + ox, y + oy)) n += 1;
    return n;
  };
  const visited = new Uint8Array(w * h);
  const rawPaths: [number, number][][] = [];

  const traceFrom = (sx: number, sy: number): void => {
    const startIdx = sy * w + sx;
    if (visited[startIdx] || !edge[startIdx]) return;
    const path: [number, number][] = [[sx, sy]];
    visited[startIdx] = 1;
    let cx = sx;
    let cy = sy;
    let dx = 0;
    let dy = 0;
    for (let step = 0; step < 420; step += 1) {
      let bestX = -1;
      let bestY = -1;
      let bestScore = -Infinity;
      for (const [ox, oy] of neighborOffsets) {
        const nx = cx + ox;
        const ny = cy + oy;
        const ni = ny * w + nx;
        if (!edgeAt(nx, ny) || visited[ni]) continue;
        const len = Math.hypot(ox, oy);
        const score = dx || dy ? (ox * dx + oy * dy) / len : 0.1 - len;
        if (score > bestScore) {
          bestScore = score;
          bestX = nx;
          bestY = ny;
        }
      }
      // 小间隙桥接：NMS 后偶尔断 1-3 像素，沿当前方向找最近端点接上，人物轮廓不会碎成短划。
      if (bestX < 0 && (dx || dy)) {
        let jumpBest = -Infinity;
        for (let jump = 2; jump <= 4; jump += 1) {
          for (let side = -1; side <= 1; side += 1) {
            const px = -dy;
            const py = dx;
            const nx = Math.round(cx + dx * jump + px * side);
            const ny = Math.round(cy + dy * jump + py * side);
            if (!edgeAt(nx, ny) || visited[ny * w + nx]) continue;
            const score = jump * -0.2 - Math.abs(side);
            if (score > jumpBest) {
              jumpBest = score;
              bestX = nx;
              bestY = ny;
            }
          }
          if (bestX >= 0) break;
        }
      }
      if (bestX < 0) break;
      dx = bestX - cx;
      dy = bestY - cy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      cx = bestX;
      cy = bestY;
      visited[cy * w + cx] = 1;
      path.push([cx, cy]);
    }
    if (path.length >= 2) rawPaths.push(path);
  };

  // 先从未端（度 = 1）开始，再扫闭环与交叉点剩余的边缘。
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      if (edge[y * w + x] && !visited[y * w + x] && degree(x, y) <= 1) traceFrom(x, y);
    }
  }
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      if (edge[y * w + x] && !visited[y * w + x]) traceFrom(x, y);
    }
  }
  if (!rawPaths.length) return [];

  const pathLength = (path: [number, number][]): number => {
    let sum = 0;
    for (let i = 1; i < path.length; i += 1) {
      sum += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    }
    return sum;
  };

  // 局部线条密度：人物头发、五官和衣饰处线条密，远处落叶/花瓣多是孤立的一小圈；
  // 只在低密度格子里出现的路径按背景噪点去掉，贴在人物附近或脸上的细节不受影响。
  const densW = 64;
  const densH = 43;
  const dens = new Float32Array(densW * densH);
  for (const path of rawPaths) {
    for (let i = 0; i < path.length; i += 1) {
      const gx = Math.max(0, Math.min(densW - 1, Math.floor((path[i][0] / w) * densW)));
      const gy = Math.max(0, Math.min(densH - 1, Math.floor((path[i][1] / h) * densH)));
      dens[gy * densW + gx] += 1;
    }
  }
  const blurredDens = new Float32Array(densW * densH);
  let maxDens = 0;
  for (let y = 0; y < densH; y += 1) {
    for (let x = 0; x < densW; x += 1) {
      let sum = 0;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const nx = x + ox;
          const ny = y + oy;
          if (nx >= 0 && nx < densW && ny >= 0 && ny < densH) sum += dens[ny * densW + nx];
        }
      }
      blurredDens[y * densW + x] = sum;
      if (sum > maxDens) maxDens = sum;
    }
  }
  const densThreshold = Math.max(10, maxDens * 0.22);
  const densePaths = rawPaths.filter((path) => {
    if (path.length >= 120) return true;
    for (let i = 0; i < path.length; i += 2) {
      const gx = Math.max(0, Math.min(densW - 1, Math.floor((path[i][0] / w) * densW)));
      const gy = Math.max(0, Math.min(densH - 1, Math.floor((path[i][1] / h) * densH)));
      if (blurredDens[gy * densW + gx] >= densThreshold) return true;
    }
    return false;
  });

  // 再按空间连通性聚类，只保留占画面主体的那团轮廓；远处落叶、花瓣和光斑单独成团，会被剔除。
  // 相邻 32 采样像素内（网格 40×27 的 2 格）的路径视为同一主体，保证五官、发丝和衣饰细节都跟着人物保留。
  const clusterW = 40;
  const clusterH = 27;
  const parent = densePaths.map((_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) {
      parent[r] = parent[parent[r]];
      r = parent[r];
    }
    return r;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const cellOwners = new Map<number, number[]>();
  densePaths.forEach((path, idx) => {
    const ownCells = new Set<number>();
    for (let i = 0; i < path.length; i += 2) {
      const gx = Math.max(0, Math.min(clusterW - 1, Math.floor((path[i][0] / w) * clusterW)));
      const gy = Math.max(0, Math.min(clusterH - 1, Math.floor((path[i][1] / h) * clusterH)));
      ownCells.add(gy * clusterW + gx);
    }
    for (const key of ownCells) {
      const gx = key % clusterW;
      const gy = (key / clusterW) | 0;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          const nx = gx + ox;
          const ny = gy + oy;
          if (nx < 0 || nx >= clusterW || ny < 0 || ny >= clusterH) continue;
          const nk = ny * clusterW + nx;
          const owners = cellOwners.get(nk);
          if (owners) owners.push(idx);
          else cellOwners.set(nk, [idx]);
        }
      }
    }
  });
  for (const owners of cellOwners.values()) {
    for (let i = 1; i < owners.length; i += 1) union(owners[0], owners[i]);
  }
  const compWeight = new Map<number, number>();
  densePaths.forEach((path, idx) => {
    const root = find(idx);
    compWeight.set(root, (compWeight.get(root) ?? 0) + pathLength(path));
  });
  let dominantRoot = -1;
  let dominantWeight = 0;
  for (const [root, weight] of compWeight) {
    if (weight > dominantWeight) {
      dominantWeight = weight;
      dominantRoot = root;
    }
  }
  const clusteredPaths =
    dominantRoot >= 0
      ? densePaths.filter((_, idx) => find(idx) === dominantRoot)
      : densePaths;

  // 过滤背景碎点：离主要长轮廓太远、自身又不够长的路径（落叶、花瓣、光斑）不进入线稿；
  // 五官、发饰等细节因为贴近人物的大轮廓，仍会被保留。
  const anchors = clusteredPaths.filter((p) => pathLength(p) >= 58);
  const gridW = 40;
  const gridH = 27;
  const occupied = new Uint8Array(gridW * gridH);
  const cellOf = (x: number, y: number): [number, number] => [
    Math.max(0, Math.min(gridW - 1, Math.floor((x / w) * gridW))),
    Math.max(0, Math.min(gridH - 1, Math.floor((y / h) * gridH))),
  ];
  for (const path of anchors) {
    for (let i = 0; i < path.length; i += 3) {
      const [gx, gy] = cellOf(path[i][0], path[i][1]);
      for (let oy = -2; oy <= 2; oy += 1) {
        for (let ox = -2; ox <= 2; ox += 1) {
          const nx = gx + ox;
          const ny = gy + oy;
          if (nx >= 0 && nx < gridW && ny >= 0 && ny < gridH) occupied[ny * gridW + nx] = 1;
        }
      }
    }
  }
  const supported = (path: [number, number][]): boolean => {
    for (let i = 0; i < path.length; i += 2) {
      const [gx, gy] = cellOf(path[i][0], path[i][1]);
      if (occupied[gy * gridW + gx]) return true;
    }
    return false;
  };
  const kept = clusteredPaths.filter((path) => {
    const len = pathLength(path);
    if (len >= 78) return true;
    if (len < 4) return false;
    return anchors.length === 0 || supported(path);
  });

  // 轻度平滑（两次 [1,2,1]），避免折线锯齿，但不抹掉五官的小转折。
  const smooth = (path: [number, number][]): [number, number][] => {
    if (path.length < 3) return path;
    let cur = path;
    for (let pass = 0; pass < 2; pass += 1) {
      const out: [number, number][] = [cur[0]];
      for (let i = 1; i < cur.length - 1; i += 1) {
        const a = cur[i - 1];
        const b = cur[i];
        const c = cur[i + 1];
        out.push([(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]);
      }
      out.push(cur[cur.length - 1]);
      cur = out;
    }
    return cur;
  };
  const smoothed = kept.map(smooth);

  let total = smoothed.reduce((sum, p) => sum + p.length, 0);
  let step = 1;
  while (total > 30000 && step < 4) {
    step += 1;
    total = smoothed.reduce((sum, p) => sum + Math.ceil(p.length / step), 0);
  }

  const result: ContourPath[] = [];
  for (const path of smoothed) {
    const pts: [number, number][] = [];
    for (let i = 0; i < path.length; i += step) {
      pts.push([path[i][0] * FX, path[i][1] * FY]);
    }
    const last = path[path.length - 1];
    const lastPt = pts[pts.length - 1];
    if (!lastPt || lastPt[0] !== last[0] * FX || lastPt[1] !== last[1] * FY) {
      pts.push([last[0] * FX, last[1] * FY]);
    }
    if (pts.length >= 2) result.push({ pts });
  }
  return result;
}

/** 设置弹窗里的小预览：把轮廓画在深色画布上。 */
export function drawContourPreview(canvas: HTMLCanvasElement, paths: ContourPath[]): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#130b25');
  bg.addColorStop(1, '#06030e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(239, 228, 255, 0.95)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.scale(w / ART_W, h / ART_H);
  // 先铺一层紫色柔光，再画清晰主线，和启动动画里的线稿保持同一观感。
  ctx.shadowColor = 'rgba(160, 112, 255, 0.72)';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 7.2;
  ctx.beginPath();
  for (const path of paths) {
    path.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(243, 235, 255, 0.98)';
  ctx.stroke();
  ctx.restore();
}

/** 供启动动画与设置预览共用的平滑工具。 */
export function smooth01(n: number): number {
  const t = clamp01(n);
  return t * t * (3 - 2 * t);
}