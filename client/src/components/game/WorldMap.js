import React, { useEffect, useState, useMemo, useCallback, useRef, Fragment } from 'react';
import { ComposableMap, Geographies, Geography, ZoomableGroup } from 'react-simple-maps';
import { geoCentroid, geoArea, geoPath, geoMercator } from 'd3-geo';
import axios from 'axios';
import { useAuthStore, useApiBaseUrl } from '../../stores/authStore';
import { useGameStore } from '../../stores/gameStore';
import toast from 'react-hot-toast';

function hexToLuminance(hex) {
  if (!hex || typeof hex !== 'string') return 0;
  const m = hex.replace(/^#/, '').match(/.{2}/g);
  if (!m) return 0;
  const [r, g, b] = m.map(x => parseInt(x, 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

// Admin-1 sources: local 10m (full coverage, same-origin) or 10m CDN; 50m fallback has limited coverage (~4 countries)
const ADMIN1_LOCAL = "/ne_10m_admin_1_states_provinces.geojson";
const ADMIN1_10M_CDN = "https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_10m_admin_1_states_provinces.geojson";
const ADMIN1_50M_CDN = "https://cdn.jsdelivr.net/gh/martynafford/natural-earth-geojson@master/50m/cultural/ne_50m_admin_1_states_provinces.json";

// In-memory cache so reloads/hot-reload don't re-fetch the large GeoJSON
let cachedAdmin1Data = null;

// Must match server game.js COUNTRY_ALIASES for consistent claiming
const COUNTRY_ALIASES = {
  'United States of America': 'United States',
  'Russian Federation': 'Russia',
  "Democratic People's Republic of Korea": 'North Korea',
  "Lao People's Democratic Republic": 'Laos',
  "Democratic Republic of the Congo": 'Congo',
  "Republic of the Congo": 'Congo (Brazzaville)',
  "United Republic of Tanzania": 'Tanzania',
  "Côte d'Ivoire": "Cote d'Ivoire",
  "Côte D'Ivoire": "Cote d'Ivoire",
  'Syrian Arab Republic': 'Syria',
  "Iran (Islamic Republic of)": 'Iran',
  'Viet Nam': 'Vietnam',
  'Brunei Darussalam': 'Brunei',
  'Bolivia (Plurinational State of)': 'Bolivia',
  'Venezuela (Bolivarian Republic of)': 'Venezuela',
  'Republic of Korea': 'South Korea',
  "People's Republic of China": 'China',
  "Taiwan Province of China": 'Taiwan',
  'The Bahamas': 'Bahamas',
  'Republic of India': 'India',
  'Kingdom of Norway': 'Norway',
  'Czech Republic': 'Czechia',
  'The Gambia': 'Gambia',
  'Federated States of Micronesia': 'Micronesia',
  'Republic of Moldova': 'Moldova',
  'The former Yugoslav Republic of Macedonia': 'North Macedonia',
};

function normalizeCountryName(name) {
  if (!name || typeof name !== 'string') return name || '';
  const t = name.trim();
  return COUNTRY_ALIASES[t] || t;
}

/** Human label for server siege launch `via` field */
function siegeViaLabel(via) {
  if (via === 'same_country') return 'same map country as a province you hold';
  if (via === 'proximity') return 'near one of your provinces';
  if (via === 'dissent') return 'dissent (remote opening — costs dissent)';
  return via || '';
}

function getGeoCountry(geo) {
  const p = geo.properties || {};
  return normalizeCountryName(p.admin || p.adm0_name || p.name || '');
}

function getGeoProvince(geo) {
  const p = geo.properties || {};
  return (p.name || '').trim();
}

function getGeoAdm1Code(geo) {
  const p = geo.properties || {};
  return (p.adm1_code || '').trim() || null;
}

async function fetchWithTimeout(url, timeoutMs = 60000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  const res = await fetch(url, { signal: controller.signal });
  clearTimeout(id);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Paradox-style label path: point-in-polygon (ray casting)
function pointInRing(x, y, ring) {
  let inside = false;
  const n = ring.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

function pointInTerritory(lon, lat, polygons) {
  return polygons.some((ring) => pointInRing(lon, lat, ring));
}

// Least squares: y = kx + m (minimize vertical error)
function fitYx(points) {
  let sx = 0, sy = 0, sxx = 0, sxy = 0;
  const n = points.length;
  for (const [x, y] of points) {
    sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  if (Math.abs(denom) < 1e-12) return null;
  const k = (n * sxy - sx * sy) / denom;
  const m = (sy - k * sx) / n;
  return { k, m };
}

// Least squares: x = ky + m (minimize horizontal error)
function fitXy(points) {
  const fit = fitYx(points.map(([x, y]) => [y, x]));
  if (!fit) return null;
  return { k: 1 / fit.k, m: -fit.m / fit.k };
}

// Ray-trace line: longest contiguous segment inside territory. Line param: (lon, lat) = (x0 + t*dx, y0 + t*dy). Step along t.
function rayTraceSegment(x0, y0, dx, dy, polygons, tMin, tMax, step = 0.15) {
  let bestLen = 0, bestStart = 0, bestEnd = 0;
  let runStart = null;
  for (let t = tMin; t <= tMax; t += step) {
    const lon = x0 + t * dx;
    const lat = y0 + t * dy;
    const inside = pointInTerritory(lon, lat, polygons);
    if (inside) {
      if (runStart == null) runStart = t;
    } else {
      if (runStart != null) {
        const len = t - runStart;
        if (len > bestLen) {
          bestLen = len;
          bestStart = runStart;
          bestEnd = t;
        }
        runStart = null;
      }
    }
  }
  if (runStart != null) {
    const len = tMax - runStart;
    if (len > bestLen) {
      bestLen = len;
      bestStart = runStart;
      bestEnd = tMax;
    }
  }
  if (bestLen < 1e-6) return null;
  return {
    start: [x0 + bestStart * dx, y0 + bestStart * dy],
    end: [x0 + bestEnd * dx, y0 + bestEnd * dy],
    length: bestLen,
  };
}

// Total curvature in radians: sum of absolute angle changes along path (each segment direction).
function pathTotalCurvature(coords) {
  if (coords.length < 3) return 0;
  let total = 0;
  let prevAngle = Math.atan2(coords[1][1] - coords[0][1], coords[1][0] - coords[0][0]);
  for (let i = 2; i < coords.length; i++) {
    const angle = Math.atan2(coords[i][1] - coords[i - 1][1], coords[i][0] - coords[i - 1][0]);
    let delta = angle - prevAngle;
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    total += Math.abs(delta);
    prevAngle = angle;
  }
  return total;
}

// Cardinal spline through points (tension 0.5), output n segments
function cardinalSpline(points, nSegments = 20) {
  const t = 0.5;
  const out = [];
  const n = points.length;
  if (n < 2) return points;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(n - 1, i + 2)];
    const m1 = [(p2[0] - p0[0]) * t / 2, (p2[1] - p0[1]) * t / 2];
    const m2 = [(p3[0] - p1[0]) * t / 2, (p3[1] - p1[1]) * t / 2];
    const steps = Math.max(1, Math.floor(nSegments / (n - 1)));
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      const u2 = u * u, u3 = u2 * u;
      const h1 = 2 * u3 - 3 * u2 + 1, h2 = -2 * u3 + 3 * u2, h3 = u3 - 2 * u2 + u, h4 = u3 - u2;
      out.push([
        h1 * p1[0] + h2 * p2[0] + h3 * m1[0] + h4 * m2[0],
        h1 * p1[1] + h2 * p2[1] + h3 * m1[1] + h4 * m2[1],
      ]);
    }
  }
  out.push(points[n - 1]);
  return out;
}

// Paradox-style: fit lines, ray-trace, get longest segment, then 3 perpendicular midpoints, spline. Returns LineString coords or null.
function paradoxLabelPath(points, polygons, centroidLon, centroidLat) {
  if (points.length < 10 || polygons.length === 0) return null;
  const fit1 = fitYx(points);
  const fit2 = fitXy(points);
  if (!fit1 || !fit2) return null;
  const minLon = Math.min(...points.map((p) => p[0]));
  const maxLon = Math.max(...points.map((p) => p[0]));
  const minLat = Math.min(...points.map((p) => p[1]));
  const maxLat = Math.max(...points.map((p) => p[1]));
  const span = Math.max(maxLon - minLon, maxLat - minLat, 1) * 1.2;
  const tRange = span;

  let bestSeg = null;
  const offsets = [-0.3, 0, 0.3];
  for (const { k, m, isXy } of [
    { k: fit1.k, m: fit1.m, isXy: false },
    { k: fit2.k, m: fit2.m, isXy: true },
  ]) {
    for (const off of offsets) {
      let x0, y0, dx, dy;
      if (isXy) {
        y0 = centroidLat + off * 0.5;
        x0 = k * y0 + m;
        dx = k;
        dy = 1;
      } else {
        x0 = centroidLon + off * 0.5;
        y0 = k * x0 + m;
        dx = 1;
        dy = k;
      }
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < 1e-9) continue;
      dx /= len;
      dy /= len;
      const seg = rayTraceSegment(x0, y0, dx, dy, polygons, -tRange, tRange);
      if (seg && (!bestSeg || seg.length > bestSeg.length)) bestSeg = seg;
    }
  }
  if (!bestSeg) return null;

  let [sx, sy] = bestSeg.start;
  let [ex, ey] = bestSeg.end;
  let dx = ex - sx;
  let dy = ey - sy;
  // Extend spine so label isn't clipped at territory edge (don't hide chars in water/enemy)
  const extend = 0.18;
  sx -= dx * extend;
  sy -= dy * extend;
  ex += dx * extend;
  ey += dy * extend;
  dx = ex - sx;
  dy = ey - sy;
  // Straight label only (curved naming commented out)
  // const perpX = -dy;
  // const perpY = dx;
  // const midpoints = [];
  // for (const frac of [0.25, 0.5, 0.75]) {
  //   const mx = sx + frac * dx;
  //   const my = sy + frac * dy;
  //   const seg = rayTraceSegment(mx, my, perpX, perpY, polygons, -span, span, 0.08);
  //   if (seg) {
  //     midpoints.push([(seg.start[0] + seg.end[0]) / 2, (seg.start[1] + seg.end[1]) / 2]);
  //   } else {
  //     midpoints.push([mx, my]);
  //   }
  // }
  // if (midpoints.length < 2) return null;
  // const extrapolate = (p1, p2, extend) => [
  //   p1[0] + extend * (p1[0] - p2[0]),
  //   p1[1] + extend * (p1[1] - p2[1]),
  // ];
  // const p0 = extrapolate(midpoints[0], midpoints[1], 0.4);
  // const p4 = extrapolate(midpoints[2], midpoints[1], 0.4);
  // const splinePoints = cardinalSpline([p0, ...midpoints, p4], 24);
  // return splinePoints.length >= 2 ? splinePoints : null;
  return [[sx, sy], [ex, ey]];
}

const WorldMap = ({ onOpenManageTerritory, onViewOtherTerritory }) => {
  const apiBaseUrl = useApiBaseUrl();
  const token = useAuthStore((s) => s.token);
  const { user, claimCountry, claimProvince, updateUser } = useAuthStore();
  const invalidateProvinces = useGameStore((s) => s.invalidateProvinces);
  const [provincesByKey, setProvincesByKey] = useState({});
  const [admin1Data, setAdmin1Data] = useState(null);
  const [admin1Ready, setAdmin1Ready] = useState(false);
  // Only block on borders; show map as soon as admin1 is ready, then paint provinces when API returns
  const loading = !admin1Ready;
  const [selectedGeo, setSelectedGeo] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pendingGeo, setPendingGeo] = useState(null);
  const [error, setError] = useState(null);
  const [warCtx, setWarCtx] = useState(null);
  const [warLoading, setWarLoading] = useState(false);
  const [warActionLoading, setWarActionLoading] = useState(false);

  useEffect(() => {
    if (cachedAdmin1Data?.features?.length) {
      setAdmin1Data(cachedAdmin1Data);
      setAdmin1Ready(true);
      return;
    }
    const loadAdmin1 = async () => {
      const base = process.env.PUBLIC_URL || '';
      // Prefer 10m for full global coverage; 50m is fallback. Shorter timeouts for faster failover.
      const urls = [
        { url: base + ADMIN1_LOCAL, timeout: 15000 },
        { url: ADMIN1_10M_CDN, timeout: 25000 },
        { url: ADMIN1_50M_CDN, timeout: 15000 },
      ];
      for (const { url, timeout } of urls) {
        try {
          const data = await fetchWithTimeout(url, timeout);
          if (data?.features?.length) {
            cachedAdmin1Data = data;
            setAdmin1Data(data);
            setAdmin1Ready(true);
            return;
          }
        } catch (e) {
          console.warn(`Admin-1 fetch failed for ${url}:`, e.message);
        }
      }
      setAdmin1Data({ type: 'FeatureCollection', features: [] });
      setAdmin1Ready(true);
    };
    loadAdmin1();
  }, []);

  useEffect(() => {
    const fetchProvinces = async () => {
      setError(null);
      setSelectedGeo(null);
      setShowConfirm(false);
      setPendingGeo(null);
      try {
        const response = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(response.data.byKey || {});
      } catch (err) {
        console.error('Error fetching provinces:', err);
        setProvincesByKey({});
      }
    };
    fetchProvinces();
  }, [apiBaseUrl]);

  const lookupProvince = useMemo(() => {
    return (adm1Code, countryName, provinceName) => {
      if (adm1Code && provincesByKey[adm1Code]) return provincesByKey[adm1Code];
      const nameKey = `${countryName}|${provinceName}`;
      return provincesByKey[nameKey] || null;
    };
  }, [provincesByKey]);

  // Precompute color and record per province key (API returns displayName, color; use for fill and labels)
  const provinceColorMap = useMemo(() => {
    const m = {};
    for (const [key, rec] of Object.entries(provincesByKey)) {
      m[key] = rec.color != null ? rec.color : '#444';
    }
    return m;
  }, [provincesByKey]);

  const getProvinceColor = useCallback((geo) => {
    const adm1 = getGeoAdm1Code(geo);
    if (adm1 && provinceColorMap[adm1] !== undefined) return provinceColorMap[adm1];
    const nameKey = `${getGeoCountry(geo)}|${getGeoProvince(geo)}`;
    return provinceColorMap[nameKey] || '#444';
  }, [provinceColorMap]);

  const getRecordForGeo = useCallback((geo) => {
    const adm1 = getGeoAdm1Code(geo);
    const country = getGeoCountry(geo);
    const province = getGeoProvince(geo);
    return lookupProvince(adm1, country, province);
  }, [lookupProvince]);

  // Path generator matching ComposableMap default (800x600, scale 147)
  const pathGen = useMemo(() => {
    const proj = geoMercator().scale(147).translate([400, 300]);
    return geoPath().projection(proj);
  }, []);

  // Connected components (one label per group of touching same-owner territories) + border segments + boundary path per component for text-on-path
  const { borderEdgesFeatureCollection, labelData } = useMemo(() => {
    const borders = [];
    const labelDataOut = [];
    if (!admin1Data?.features?.length || !provincesByKey || typeof provincesByKey !== 'object') {
      return { borderEdgesFeatureCollection: { type: 'FeatureCollection', features: [] }, labelData: [] };
    }
    const geos = admin1Data.features;
    const round = (x) => Math.round(x * 1e5) / 1e5;
    const pointKey = (p) => `${round(p[0])},${round(p[1])}`;
    const edgeKey = (a, b) => {
      const [ax, ay] = a.slice(0, 2).map(round), [bx, by] = b.slice(0, 2).map(round);
      return ax < bx || (ax === bx && ay <= by) ? `${ax},${ay},${bx},${by}` : `${bx},${by},${ax},${ay}`;
    };
    const edgeMap = new Map(); // key -> { coords: [[lng,lat],[lng,lat]], list: [{ index, ownerKey }] }
    const getRings = (geom) => {
      if (!geom) return [];
      if (geom.type === 'Polygon') return [geom.coordinates[0]];
      if (geom.type === 'MultiPolygon') return geom.coordinates.map(c => c[0]);
      return [];
    };
    const features = geos.map((geo, index) => {
      const adm1 = getGeoAdm1Code(geo);
      const country = getGeoCountry(geo);
      const province = getGeoProvince(geo);
      const rec = adm1 && provincesByKey[adm1] ? provincesByKey[adm1] : provincesByKey[`${country}|${province}`];
      const ownerKey = rec && (rec.ownerId != null || rec.allianceOwnerId != null)
        ? (rec.ownerId != null ? 'u' + rec.ownerId : 'a' + rec.allianceOwnerId)
        : null;
      const rings = getRings(geo.geometry);
      for (const ring of rings) {
        const n = ring.length;
        for (let i = 0; i < n; i++) {
          const p0 = ring[i], p1 = ring[(i + 1) % n];
          const key = edgeKey(p0, p1);
          if (!edgeMap.has(key)) edgeMap.set(key, { coords: [p0.slice(0, 2), p1.slice(0, 2)], list: [] });
          edgeMap.get(key).list.push({ index, ownerKey });
        }
      }
      return { index, ownerKey, geo, rec };
    });
    // Union-find by index (same-owner adjacent = same component)
    const parent = features.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) i = parent[i]; return i; };
    const union = (i, j) => { parent[find(i)] = find(j); };
    edgeMap.forEach(({ coords, list }) => {
      if (list.length === 2 && list[0].ownerKey != null && list[0].ownerKey === list[1].ownerKey) {
        union(list[0].index, list[1].index);
      }
    });
    // Border edges (Paradox-style): thin = same type both sides, thick = different
    // Unclaimed–unclaimed / same player–same player → thin; unclaimed–player / player–player → thick
    edgeMap.forEach(({ coords, list }) => {
      const sameOwner = list.length === 2 && list[0].ownerKey === list[1].ownerKey; // both null or same key
      borders.push({ type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: { sameOwner } });
    });
    // Per-component: boundary segments (external edges) for text-on-path
    const componentBoundarySegments = new Map(); // rootIndex -> [{ coords }]
    edgeMap.forEach(({ coords, list }) => {
      if (list.length === 1) {
        const root = find(list[0].index);
        if (!componentBoundarySegments.has(root)) componentBoundarySegments.set(root, []);
        componentBoundarySegments.get(root).push(coords);
      } else if (list.length === 2) {
        const root0 = find(list[0].index), root1 = find(list[1].index);
        if (root0 !== root1) {
          if (!componentBoundarySegments.has(root0)) componentBoundarySegments.set(root0, []);
          if (!componentBoundarySegments.has(root1)) componentBoundarySegments.set(root1, []);
          componentBoundarySegments.get(root0).push(coords);
          componentBoundarySegments.get(root1).push(coords);
        }
      }
    });
    const componentRoot = new Map(); // rootIndex -> { centroidSum, areaSum, displayName, color }
    const rootToPoints = new Map();  // rootIndex -> [[lon,lat], ...] for Paradox fit
    const rootToPolygons = new Map(); // rootIndex -> [ring, ring, ...] for point-in-territory
    features.forEach((f, i) => {
      const root = find(i);
      if (f.ownerKey == null || !f.rec?.displayName) return;
      const area = geoArea(f.geo);
      const [cx, cy] = geoCentroid(f.geo);
      if (!componentRoot.has(root)) {
        componentRoot.set(root, { centroidSum: [0, 0], areaSum: 0, displayName: f.rec.displayName, color: f.rec.color != null ? f.rec.color : '#444' });
        rootToPoints.set(root, []);
        rootToPolygons.set(root, []);
      }
      const c = componentRoot.get(root);
      c.centroidSum[0] += cx * area;
      c.centroidSum[1] += cy * area;
      c.areaSum += area;
      getRings(f.geo.geometry).forEach((ring) => {
        for (let j = 0; j < ring.length; j += 4) rootToPoints.get(root).push(ring[j].slice(0, 2));
        rootToPolygons.get(root).push(ring.map((p) => p.slice(0, 2)));
      });
      rootToPoints.get(root).push([cx, cy]);
    });
    // Chain boundary segments into closed ring(s); pick longest for label path
    componentRoot.forEach((c, root) => {
      if (c.areaSum <= 0) return;
      const segs = componentBoundarySegments.get(root) || [];
      if (segs.length === 0) {
        labelDataOut.push({
          centroid: [c.centroidSum[0] / c.areaSum, c.centroidSum[1] / c.areaSum],
          area: c.areaSum,
          displayName: c.displayName,
          color: c.color,
          boundaryFeature: null,
        });
        return;
      }
      const pointToSegs = new Map();
      segs.forEach((coords) => {
        const p0 = coords[0], p1 = coords[1];
        const k0 = pointKey(p0), k1 = pointKey(p1);
        if (!pointToSegs.has(k0)) pointToSegs.set(k0, []);
        if (!pointToSegs.has(k1)) pointToSegs.set(k1, []);
        pointToSegs.get(k0).push({ other: p1, coords });
        pointToSegs.get(k1).push({ other: p0, coords });
      });
      const used = new Set();
      const rings = [];
      segs.forEach((coords) => {
        if (used.has(coords)) return;
        const ring = [coords[0].slice(0, 2), coords[1].slice(0, 2)];
        used.add(coords);
        let current = pointKey(ring[ring.length - 1]);
        const startKey = pointKey(ring[0]);
        for (;;) {
          const neighbors = pointToSegs.get(current) || [];
          let nextSeg = null;
          let nextPoint = null;
          for (const { other, coords: s } of neighbors) {
            if (used.has(s)) continue;
            nextSeg = s;
            nextPoint = other;
            break;
          }
          if (!nextSeg) break;
          used.add(nextSeg);
          ring.push(nextPoint.slice(0, 2));
          current = pointKey(nextPoint);
          if (current === startKey) break;
        }
        rings.push(ring);
      });
      const longest = rings.length ? rings.reduce((a, r) => (r.length > a.length ? r : a), rings[0]) : null;
      const centroidLon = c.centroidSum[0] / c.areaSum;
      const centroidLat = c.centroidSum[1] / c.areaSum;
      const points = rootToPoints.get(root) || [];
      const polygons = rootToPolygons.get(root) || [];
      // Paradox-style: least-squares fit, ray-trace, longest segment, 3 perpendicular midpoints, cardinal spline
      let boundaryFeature = null;
      const paradoxCoords = paradoxLabelPath(points, polygons, centroidLon, centroidLat);
      if (paradoxCoords && paradoxCoords.length >= 2) {
        boundaryFeature = { type: 'Feature', geometry: { type: 'LineString', coordinates: paradoxCoords } };
      } else if (longest && longest.length >= 2) {
        const ring = longest;
        const n = ring.length;
        const step = Math.max(1, Math.floor(n / 120));
        let bestD2 = 0;
        let bestI = 0;
        let bestJ = 0;
        for (let i = 0; i < n; i += step) {
          for (let j = i + step; j < n; j += step) {
            const a = ring[i];
            const b = ring[j];
            const d2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
            if (d2 > bestD2) {
              bestD2 = d2;
              bestI = i;
              bestJ = j;
            }
          }
        }
        const spanLen = Math.sqrt(bestD2);
        if (spanLen <= 1e-6) {
          // skip
        } else {
          const ax = (ring[bestJ][0] - ring[bestI][0]) / spanLen;
          const ay = (ring[bestJ][1] - ring[bestI][1]) / spanLen;
          // Straight label only (curved naming commented out)
          // let useCurved = false;
          // if (spanLen > 10) useCurved = true;
          // else {
          //   let perimeter = 0;
          //   for (let i = 0; i < n; i++) {
          //     const p0 = ring[i];
          //     const p1 = ring[(i + 1) % n];
          //     perimeter += Math.sqrt((p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2);
          //   }
          //   const curvatureRatio = perimeter / spanLen;
          //   if (curvatureRatio > 3.2) useCurved = true;
          // }
          // if (useCurved) { ... arc logic ... } else {
          const halfSpan = spanLen * 0.42;
          const p1 = [centroidLon - halfSpan * ax, centroidLat - halfSpan * ay];
          const p2 = [centroidLon + halfSpan * ax, centroidLat + halfSpan * ay];
          boundaryFeature = { type: 'Feature', geometry: { type: 'LineString', coordinates: [p1, p2] } };
          // }
        }
      }
      let pathLength = 0;
      if (boundaryFeature && boundaryFeature.geometry.coordinates.length >= 2) {
        const coords = boundaryFeature.geometry.coordinates;
        for (let i = 0; i < coords.length - 1; i++) {
          const a = coords[i], b = coords[i + 1];
          pathLength += Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
        }
      }
      labelDataOut.push({
        centroid: [c.centroidSum[0] / c.areaSum, c.centroidSum[1] / c.areaSum],
        area: c.areaSum,
        displayName: c.displayName,
        color: c.color,
        boundaryFeature,
        pathLength,
      });
    });
    return {
      borderEdgesFeatureCollection: { type: 'FeatureCollection', features: borders },
      labelData: labelDataOut,
    };
  }, [admin1Data, provincesByKey]);

  // Deferred + chunked: compute two path d strings off the main thread so first paint is fast (avoids "page unresponsive")
  const [borderPathDs, setBorderPathDs] = useState({ sameOwnerD: '', otherD: '' });
  const borderComputeCancelRef = useRef(0);
  useEffect(() => {
    const features = borderEdgesFeatureCollection.features || [];
    if (features.length === 0) {
      setBorderPathDs({ sameOwnerD: '', otherD: '' });
      return;
    }
    const cancelId = ++borderComputeCancelRef.current;
    const CHUNK = 4000;
    const sameOwnerParts = [];
    const otherParts = [];
    function processChunk(start) {
      if (cancelId !== borderComputeCancelRef.current) return;
      for (let i = start; i < Math.min(start + CHUNK, features.length); i++) {
        const d = pathGen(features[i]);
        if (d) {
          if (features[i].properties?.sameOwner === true) sameOwnerParts.push(d);
          else otherParts.push(d);
        }
      }
      if (start + CHUNK < features.length) {
        requestAnimationFrame(() => processChunk(start + CHUNK));
      } else {
        setBorderPathDs({
          sameOwnerD: sameOwnerParts.join(' '),
          otherD: otherParts.join(' '),
        });
      }
    }
    requestAnimationFrame(() => processChunk(0));
    return () => { borderComputeCancelRef.current = cancelId + 1; };
  }, [borderEdgesFeatureCollection, pathGen]);

  const handleAdmin1Click = (geo) => {
    const country = getGeoCountry(geo);
    const province = getGeoProvince(geo);
    const adm1Code = getGeoAdm1Code(geo);
    if (!country) return;
    const record = lookupProvince(adm1Code, country, province);
    const isOther = record && (
      (record.ownerId != null && record.ownerId !== user?.id) ||
      (record.allianceOwnerId != null && record.allianceOwnerId !== user?.allianceId)
    );
    if (isOther) {
      setSelectedGeo({ country, province, adm1Code, record });
      return;
    }

    if (!user?.country) {
      setPendingGeo({ country, province, adm1Code });
      setShowConfirm(true);
    } else {
      setSelectedGeo({ country, province, adm1Code, record });
    }
  };

  const buildPayload = (g) => {
    const p = { countryName: g.country };
    if (g.adm1Code) p.adm1Code = g.adm1Code;
    if (g.province) p.provinceName = g.province;
    return p;
  };

  const handleConfirmCountry = async () => {
    if (!pendingGeo) return;
    try {
      const result = await claimCountry(buildPayload(pendingGeo));
      if (result.success) {
        if (result.data?.newAchievement) {
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: result.data.newAchievement.name, achievement: result.data.newAchievement });
          if (result.data.achievements) updateUser({ achievements: result.data.achievements });
          toast.success(`Achievement: ${result.data.newAchievement.name}`, { icon: '🏆', duration: 5000 });
        }
        toast.success(`Successfully claimed ${pendingGeo.province || 'a province'} in ${pendingGeo.country}!`);
        setShowConfirm(false);
        setPendingGeo(null);
        const r = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(r.data.byKey || {});
        invalidateProvinces();
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    } catch (e) {
      setError('Failed to claim province.');
      toast.error('Failed to claim province.');
    }
  };

  const handleClaimProvince = async (forAlliance = false) => {
    if (!selectedGeo) return;
    try {
      const result = await claimProvince({ ...buildPayload(selectedGeo), forAlliance });
      if (result.success) {
        if (result.data?.newAchievement) {
          useGameStore.getState().addNotification({ type: 'achievement', title: 'Achievement Unlocked', body: result.data.newAchievement.name, achievement: result.data.newAchievement });
          if (result.data.achievements) updateUser({ achievements: result.data.achievements });
          toast.success(`Achievement: ${result.data.newAchievement.name}`, { icon: '🏆', duration: 5000 });
        }
        if (result.data?.resources) updateUser({ resources: result.data.resources });
        toast.success(result.data?.forAlliance ? 'Province claimed for your alliance!' : 'Province claimed successfully!');
        setSelectedGeo(null);
        invalidateProvinces();
        const r = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(r.data.byKey || {});
      } else {
        toast.error(result.error || 'Failed to claim province');
      }
    } catch (e) {
      toast.error(e.response?.data?.message || e.message || 'Failed to claim province');
    }
  };

  const fetchWarContext = useCallback(async (territoryId) => {
    if (!token || !territoryId) {
      setWarCtx(null);
      return;
    }
    setWarLoading(true);
    try {
      const { data } = await axios.get(`${apiBaseUrl}/game/war/territory-context/${territoryId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWarCtx(data);
      if (typeof data.dissent === 'number') {
        updateUser({ dissent: data.dissent });
      }
    } catch (e) {
      setWarCtx(null);
    } finally {
      setWarLoading(false);
    }
  }, [apiBaseUrl, token, updateUser]);

  useEffect(() => {
    const rec = selectedGeo?.record;
    const id = rec?.id;
    const isEnemy =
      rec &&
      ((rec.ownerId != null && rec.ownerId !== user?.id) ||
        (rec.allianceOwnerId != null && rec.allianceOwnerId !== user?.allianceId));
    if (id && isEnemy && token) {
      fetchWarContext(id);
    } else {
      setWarCtx(null);
      setWarLoading(false);
    }
  }, [selectedGeo, token, user?.id, user?.allianceId, fetchWarContext]);

  const warHeaders = token ? { Authorization: `Bearer ${token}` } : {};

  const handleStartBattle = async () => {
    if (!selectedGeo?.record?.id) return;
    setWarActionLoading(true);
    try {
      const { data } = await axios.post(
        `${apiBaseUrl}/game/war/battle/start`,
        { territoryId: selectedGeo.record.id },
        { headers: warHeaders }
      );
      toast.success(data.message || 'Battle started');
      if (typeof data.dissent === 'number') updateUser({ dissent: data.dissent });
      await fetchWarContext(selectedGeo.record.id);
      invalidateProvinces();
    } catch (e) {
      const body = e.response?.data || {};
      toast.error(body.message || 'Could not start battle');
      if (typeof body.dissent === 'number') updateUser({ dissent: body.dissent });
      await fetchWarContext(selectedGeo.record.id);
    } finally {
      setWarActionLoading(false);
    }
  };

  const handleWarAttack = async (opts) => {
    if (!selectedGeo?.record?.id) return;
    setWarActionLoading(true);
    try {
      const { data } = await axios.post(
        `${apiBaseUrl}/game/war/battle/attack`,
        { territoryId: selectedGeo.record.id, ...opts },
        { headers: warHeaders }
      );
      if (data.resources) updateUser({ resources: data.resources });
      if (data.weapons) updateUser({ weapons: data.weapons });
      if (data.resolved) {
        const ws = data.resolved.winnerSide;
        toast.success(
          ws === 'attacker'
            ? 'Siege won — province captured!'
            : 'Defenders held the province.'
        );
        invalidateProvinces();
        const r = await axios.get(`${apiBaseUrl}/game/provinces-map`);
        setProvincesByKey(r.data.byKey || {});
      }
      await fetchWarContext(selectedGeo.record.id);
    } catch (e) {
      toast.error(e.response?.data?.message || 'Attack failed');
    } finally {
      setWarActionLoading(false);
    }
  };

  if (loading) {
    const loadingStep = 'Loading province borders...';
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        background: '#1a1a2e',
        color: '#00d4ff',
        fontSize: 28,
        fontWeight: 500,
        zIndex: 9998,
      }}>
        <span>Loading...</span>
        <span style={{ fontSize: 16, fontWeight: 400, color: '#7dd3fc' }}>{loadingStep}</span>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {!admin1Data && (
        <div style={{ position: 'absolute', bottom: 50, left: 20, fontSize: 11, color: '#888' }}>
          Loading provincial borders...
        </div>
      )}
      <ComposableMap
        projection="geoMercator"
        projectionConfig={{ scale: 147 }}
        style={{ width: '100%', height: '100%', background: '#1a1a2e' }}
      >
        <ZoomableGroup>
          {/* Admin-1 layer only - no base country layer so only provinces are visible/clickable */}
          {admin1Data && (
          <>
            <Geographies geography={admin1Data}>
              {({ geographies }) =>
                geographies.map((geo, i) => {
                  const color = getProvinceColor(geo);
                  const adm1 = getGeoAdm1Code(geo);
                  return (
                    <Geography
                      key={adm1 || geo.rsmKey || `admin1-${i}`}
                      geography={geo}
                      onClick={(e) => { e.stopPropagation(); handleAdmin1Click(geo); }}
                      style={{
                        default: { fill: color, stroke: 'none', outline: 'none', cursor: 'pointer' },
                        hover: { fill: '#16213e', stroke: '#00d4ff', strokeWidth: 0.4, outline: 'none', cursor: 'pointer' },
                        pressed: { fill: '#0f3460', stroke: '#00d4ff', strokeWidth: 0.4, outline: 'none', cursor: 'pointer' },
                      }}
                    />
                  );
                })
              }
            </Geographies>
            {/* Border layer: 2 path elements (same-owner thin, else thick) to avoid 100k+ DOM nodes */}
            <g pointerEvents="none">
              {borderPathDs.otherD ? (
                <path d={borderPathDs.otherD} fill="none" stroke="#2a4a6a" strokeWidth={0.4} />
              ) : null}
              {borderPathDs.sameOwnerD ? (
                <path d={borderPathDs.sameOwnerD} fill="none" stroke="#1a3a5a" strokeWidth={0.08} />
              ) : null}
            </g>
            {/* One label per connected territory group: text on path (boundary) or centroid fallback */}
            <defs>
              {labelData.map((item, idx) => {
                const pathId = `label-path-${idx}`;
                const d = item.boundaryFeature ? pathGen(item.boundaryFeature) : null;
                return d ? <path key={pathId} id={pathId} d={d} /> : null;
              })}
            </defs>
            {labelData.map((item, idx) => {
              const text = item.displayName.length > 14 ? item.displayName.slice(0, 13) + '…' : item.displayName;
              // Smaller labels overall; scale by area and by name length (longer names need smaller font to fit)
              const baseSize = 4 + Math.sqrt(item.area * 8000);
              const lengthFactor = Math.min(1, 7 / Math.max(2, text.length));
              const pathFactor = item.pathLength ? Math.min(1.1, 0.9 + item.pathLength / 80) : 1;
              const fontSize = Math.max(4, Math.min(14, baseSize * lengthFactor * pathFactor));
              const pathId = `label-path-${idx}`;
              const usePath = item.boundaryFeature && pathGen(item.boundaryFeature);
              const fill = hexToLuminance(item.color) > 0.5 ? '#000' : '#fff';
              if (usePath) {
                return (
                  <text
                    key={`label-${idx}`}
                    style={{
                      font: `${fontSize}px sans-serif`,
                      fontVariant: 'normal',
                      letterSpacing: 'normal',
                      pointerEvents: 'none',
                      fill,
                    }}
                  >
                    <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle" method="align">
                      {text}
                    </textPath>
                  </text>
                );
              }
              const proj = pathGen.projection();
              const [x, y] = proj ? proj(item.centroid) : [0, 0];
              return (
                <text
                  key={`label-${idx}`}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  style={{ font: `${fontSize}px sans-serif`, pointerEvents: 'none', fill }}
                >
                  {text}
                </text>
              );
            })}
          </>
          )}
        </ZoomableGroup>
      </ComposableMap>

      {/* Province details modal */}
      {selectedGeo && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#1a1a2e', padding: 32, borderRadius: 12, minWidth: 320, maxWidth: '90vw' }}>
            <h3 style={{ color: '#00d4ff', marginBottom: 16 }}>{selectedGeo.province || selectedGeo.country} ({selectedGeo.country})</h3>
            <div style={{ marginBottom: 12 }}>
              <strong>Country:</strong> {selectedGeo.country}
            </div>
            <div style={{ marginBottom: 12 }}>
              <strong>Status:</strong>{' '}
              {!selectedGeo.record?.ownerId && !selectedGeo.record?.allianceOwnerId
                ? 'Unclaimed'
                : selectedGeo.record?.ownerId === user?.id
                  ? 'Claimed by you'
                  : selectedGeo.record?.allianceOwnerId === user?.allianceId
                    ? 'Claimed by your alliance'
                    : 'Claimed by another player'}
            </div>
            {selectedGeo.record?.id &&
              ((selectedGeo.record.ownerId != null && selectedGeo.record.ownerId !== user?.id) ||
                (selectedGeo.record.allianceOwnerId != null &&
                  selectedGeo.record.allianceOwnerId !== user?.allianceId)) && (
              <div
                style={{
                  marginBottom: 16,
                  padding: 12,
                  background: 'rgba(139,41,66,0.2)',
                  borderRadius: 8,
                  border: '1px solid rgba(255,107,107,0.35)',
                }}
              >
                <div style={{ color: '#ff6b6b', fontWeight: 700, marginBottom: 8, fontSize: 13 }}>War & siege</div>
                {!token ? (
                  <div style={{ fontSize: 12, color: '#888' }}>Sign in to use war features.</div>
                ) : warLoading ? (
                  <div style={{ fontSize: 12, color: '#888' }}>Loading war status…</div>
                ) : !warCtx ? (
                  <div style={{ fontSize: 12, color: '#888' }}>War status unavailable.</div>
                ) : (
                  <>
                    <p style={{ fontSize: 11, color: '#aaa', margin: '0 0 10px 0', lineHeight: 1.45 }}>
                      Use the <strong style={{ color: '#00d4ff' }}>War</strong> tab: declare a <strong>personal war</strong>{' '}
                      on the owner&apos;s username (if you are not allied), or fight under an <strong>alliance war</strong>{' '}
                      once your leader has declared. Sieges need a regional foothold, proximity to your land, or enough{' '}
                      <strong>dissent</strong> (rises slowly over time — lets players with no provinces still open attacks).{' '}
                      Attacks get bonuses from <strong>proximity</strong> and when <strong>allies</strong> strike together.
                      Spend <strong>10+ energy</strong> per attack (8 dmg per 10 energy) or use <strong>weapons</strong>.
                      Higher damage total when the timer ends wins.
                    </p>
                    <div style={{ fontSize: 11, color: '#bdb76b', marginBottom: 10, lineHeight: 1.45 }}>
                      Dissent{' '}
                      <strong>{typeof warCtx.dissent === 'number' ? Math.round(warCtx.dissent * 10) / 10 : '—'}</strong>
                      {warCtx.dissentMax != null ? ` / ${warCtx.dissentMax}` : ''}
                      {warCtx.dissentPerHour != null && (
                        <span style={{ color: '#888' }}> (+{warCtx.dissentPerHour}/hr)</span>
                      )}
                      {warCtx.dissentRemoteSiegeMin != null && (
                        <span style={{ color: '#888' }}>
                          {' '}
                          · Distant siege fallback at ≥{warCtx.dissentRemoteSiegeMin}
                        </span>
                      )}
                    </div>
                    {!warCtx.atWar && (
                      <div style={{ fontSize: 12, color: '#ccc' }}>
                        You are <strong>not</strong> at war with the holder of this province.
                      </div>
                    )}
                    {warCtx.atWar && warCtx.role === 'attacker' && !warCtx.battle && warCtx.siegeReach && (
                      <div
                        style={{
                          fontSize: 11,
                          marginBottom: 10,
                          padding: 8,
                          borderRadius: 6,
                          border: warCtx.siegeReach.ok
                            ? '1px solid rgba(78,205,196,0.35)'
                            : '1px solid rgba(255,107,107,0.35)',
                          background: warCtx.siegeReach.ok
                            ? 'rgba(78,205,196,0.08)'
                            : 'rgba(255,107,107,0.08)',
                          color: '#ccc',
                          lineHeight: 1.45,
                        }}
                      >
                        {warCtx.siegeReach.ok ? (
                          <>
                            Siege allowed: <strong style={{ color: '#4ecdc4' }}>{siegeViaLabel(warCtx.siegeReach.via)}</strong>
                            {warCtx.siegeReach.dissentCost > 0
                              ? ` (uses ${warCtx.siegeReach.dissentCost} dissent when you start)`
                              : ''}
                            .
                          </>
                        ) : (
                          <>
                            <strong style={{ color: '#ff6b6b' }}>Cannot open siege yet.</strong>{' '}
                            {warCtx.siegeReach.hints ||
                              (warCtx.siegeReach.needDissent != null
                                ? `Need dissent ≥ ${warCtx.siegeReach.needDissent} or expand regionally.`
                                : 'Expand regionally or raise dissent.')}
                          </>
                        )}
                      </div>
                    )}
                    {warCtx.atWar && warCtx.role === 'attacker' && !warCtx.battle && (
                      <button
                        type="button"
                        onClick={handleStartBattle}
                        disabled={
                          warActionLoading ||
                          (warCtx.siegeReach && warCtx.siegeReach.ok === false)
                        }
                        title={
                          warCtx.siegeReach && warCtx.siegeReach.ok === false
                            ? 'Meet regional reach, proximity, or dissent threshold (see above)'
                            : undefined
                        }
                        style={{
                          padding: '8px 14px',
                          background:
                            warCtx.siegeReach && warCtx.siegeReach.ok === false ? '#444' : '#8b2942',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 6,
                          cursor:
                            warActionLoading || (warCtx.siegeReach && warCtx.siegeReach.ok === false)
                              ? 'not-allowed'
                              : 'pointer',
                          fontWeight: 600,
                          fontSize: 12,
                          opacity: warCtx.siegeReach && warCtx.siegeReach.ok === false ? 0.75 : 1,
                        }}
                      >
                        {warActionLoading ? '…' : 'Start 24h siege'}
                      </button>
                    )}
                    {warCtx.atWar && warCtx.role === 'defender' && !warCtx.battle && (
                      <div style={{ fontSize: 12, color: '#888' }}>
                        No active siege yet. Enemy can start one while at war.
                      </div>
                    )}
                    {warCtx.battle && (
                      <div style={{ marginTop: 8 }}>
                        <div style={{ fontSize: 12, color: '#ddd', marginBottom: 8 }}>
                          Siege damage — Attackers: <strong style={{ color: '#ff6b6b' }}>{warCtx.battle.attackerDamage}</strong>{' '}
                          vs Defenders: <strong style={{ color: '#4ecdc4' }}>{warCtx.battle.defenderDamage}</strong>
                        </div>
                        <div style={{ fontSize: 11, color: '#888', marginBottom: 10 }}>
                          Ends: {new Date(warCtx.battle.endsAt).toLocaleString()}
                        </div>
                        {warCtx.role && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => handleWarAttack({ energy: 10 })}
                              disabled={warActionLoading}
                              style={{
                                padding: '6px 10px',
                                fontSize: 11,
                                background: '#0f3460',
                                color: '#fff',
                                border: '1px solid #00d4ff',
                                borderRadius: 4,
                                cursor: warActionLoading ? 'wait' : 'pointer',
                              }}
                            >
                              Attack (−10 energy, +8 dmg)
                            </button>
                            {['rifle', 'artillery', 'missile'].map((wt) => (
                              <button
                                key={wt}
                                type="button"
                                onClick={() => handleWarAttack({ weaponType: wt })}
                                disabled={warActionLoading || !(user?.weapons?.[wt] > 0)}
                                style={{
                                  padding: '6px 10px',
                                  fontSize: 11,
                                  background: user?.weapons?.[wt] > 0 ? '#2a1a4e' : '#333',
                                  color: '#ccc',
                                  border: '1px solid #555',
                                  borderRadius: 4,
                                  cursor: warActionLoading || !(user?.weapons?.[wt] > 0) ? 'not-allowed' : 'pointer',
                                }}
                              >
                                Use {wt} ({user?.weapons?.[wt] || 0})
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
            {selectedGeo.record?.ownerId === user?.id && onOpenManageTerritory && selectedGeo.record?.id && (
              <button
                onClick={() => { onOpenManageTerritory(selectedGeo.record.id); setSelectedGeo(null); }}
                style={{ marginTop: 8, marginRight: 8, background: '#00d4ff', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
              >
                Manage territory
              </button>
            )}
            {selectedGeo.record?.ownerId && selectedGeo.record.ownerId !== user?.id && onViewOtherTerritory && selectedGeo.record?.id && (
              <button
                onClick={() => { onViewOtherTerritory(selectedGeo.record.id); setSelectedGeo(null); }}
                style={{ marginTop: 8, marginRight: 8, background: '#666', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
              >
                View territory
              </button>
            )}
            {!selectedGeo.record?.ownerId && !selectedGeo.record?.allianceOwnerId && user?.country && (() => {
              const credits = (user?.resources?.credits != null) ? user.resources.credits : 0;
              const canAffordPersonal = credits >= 500;
              const canAffordAlliance = credits >= 1500 && user?.allianceId;
              return (
                <div style={{ marginTop: 16 }}>
                  <button
                    onClick={() => canAffordPersonal && handleClaimProvince(false)}
                    disabled={!canAffordPersonal}
                    style={{
                      marginRight: 8,
                      background: canAffordPersonal ? '#00d4ff' : '#444',
                      color: '#fff',
                      border: 'none',
                      padding: '8px 16px',
                      borderRadius: 6,
                      cursor: canAffordPersonal ? 'pointer' : 'not-allowed',
                      opacity: canAffordPersonal ? 1 : 0.6,
                    }}
                  >
                    {canAffordPersonal ? 'Claim for 500 credits' : `Claim for 500 credits (you have ${credits})`}
                  </button>
                  {user?.allianceId && (
                    <button
                      onClick={() => canAffordAlliance && handleClaimProvince(true)}
                      disabled={!canAffordAlliance}
                      style={{
                        background: canAffordAlliance ? '#0f3460' : '#333',
                        color: '#fff',
                        border: '1px solid #00d4ff',
                        padding: '8px 16px',
                        borderRadius: 6,
                        cursor: canAffordAlliance ? 'pointer' : 'not-allowed',
                        opacity: canAffordAlliance ? 1 : 0.6,
                      }}
                    >
                      {canAffordAlliance ? 'Claim for alliance (1500 credits)' : `Claim for alliance (1500 credits) (you have ${credits})`}
                    </button>
                  )}
                </div>
              );
            })()}
            <button
              onClick={() => setSelectedGeo(null)}
              style={{
                marginTop: 16,
                marginLeft: 12,
                background: '#666',
                color: '#fff',
                border: 'none',
                padding: '8px 16px',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* First-claim confirmation modal */}
      {showConfirm && pendingGeo && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: '#1a1a2e', padding: 32, borderRadius: 12, minWidth: 320 }}>
            <h2 style={{ color: '#00d4ff' }}>Claim {pendingGeo.province || 'a province'} in {pendingGeo.country}?</h2>
            <p>Are you sure you want to claim <b>{pendingGeo.province || 'a province'}</b> in <b>{pendingGeo.country}</b>?</p>
            {error && <div style={{ color: 'red', marginBottom: 8 }}>{error}</div>}
            <button onClick={handleConfirmCountry} style={{ marginRight: 12, background: '#00d4ff', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}>
              Yes, Claim
            </button>
            <button
              onClick={() => {
                setShowConfirm(false);
                setError(null);
                setPendingGeo(null);
              }}
              style={{ background: '#666', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: 6, cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default React.memo(WorldMap);
