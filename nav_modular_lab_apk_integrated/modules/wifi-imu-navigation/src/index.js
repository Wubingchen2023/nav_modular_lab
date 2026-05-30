import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_FINGERPRINT_PATH = path.join(__dirname, '..', 'data', 'fingerprints.json');

const DEFAULT_OPTIONS = {
  k: 3,
  pixelsPerMeter: 10,
  missingApPenalty: 28,
  minConfidence: 0.05,
  wifiWeight: 0.72,
  imuWeight: 0.28,
  landmarkWeight: 0.85
};

export function loadFingerprints(filePath = DEFAULT_FINGERPRINT_PATH) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const fingerprints = JSON.parse(raw);
  if (!Array.isArray(fingerprints)) {
    throw new Error('fingerprints.json must be an array');
  }
  return fingerprints;
}

export function normalizeScan(wifiScan = []) {
  const map = new Map();
  for (const item of wifiScan) {
    if (!item || typeof item.bssid !== 'string' || typeof item.rssi !== 'number') continue;
    map.set(item.bssid.trim().toLowerCase(), item.rssi);
  }
  return map;
}

function normalizeSampleKeys(samples = {}) {
  const normalized = {};
  for (const [key, value] of Object.entries(samples)) {
    normalized[String(key).trim().toLowerCase()] = value;
  }
  return normalized;
}

function distanceBetweenScanAndFingerprint(scanMap, fingerprint, missingApPenalty) {
  const fingerprintSamples = normalizeSampleKeys(fingerprint.samples);
  const scanAps = [...scanMap.keys()];
  if (scanAps.length === 0) return Number.POSITIVE_INFINITY;

  let sum = 0;
  let matchedCount = 0;
  for (const ap of scanAps) {
    const fpRssi = fingerprintSamples[ap];
    if (typeof fpRssi !== 'number') continue;
    const diff = scanMap.get(ap) - fpRssi;
    sum += diff * diff;
    matchedCount += 1;
  }

  if (matchedCount === 0) return Number.POSITIVE_INFINITY;

  const rmse = Math.sqrt(sum / matchedCount);
  const coveragePenalty = (1 - matchedCount / scanAps.length) * missingApPenalty;
  return rmse + coveragePenalty;
}

export function estimateByWifi({ floorId, wifiScan, fingerprints = loadFingerprints(), options = {} }) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const scanMap = normalizeScan(wifiScan);
  const candidates = fingerprints
    .filter(fp => !floorId || fp.floorId === floorId)
    .map(fp => ({
      ...fp,
      distance: distanceBetweenScanAndFingerprint(scanMap, fp, opts.missingApPenalty)
    }))
    .filter(fp => Number.isFinite(fp.distance))
    .sort((a, b) => a.distance - b.distance);

  if (candidates.length === 0) {
    return null;
  }

  const nearest = candidates.slice(0, Math.max(1, opts.k));
  const weighted = nearest.map(fp => ({ ...fp, weight: 1 / Math.max(fp.distance, 0.001) }));
  const weightSum = weighted.reduce((sum, fp) => sum + fp.weight, 0);
  const x = weighted.reduce((sum, fp) => sum + fp.x * fp.weight, 0) / weightSum;
  const y = weighted.reduce((sum, fp) => sum + fp.y * fp.weight, 0) / weightSum;

  const bestDistance = nearest[0].distance;
  const nearestSamples = normalizeSampleKeys(nearest[0].samples);
  const matchedAps = [...scanMap.keys()].filter(ap => nearestSamples[ap] !== undefined).length;
  const confidenceFromDistance = 1 / (1 + bestDistance / 16);
  const confidenceFromAps = Math.min(1, matchedAps / 3);
  const confidence = clamp(confidenceFromDistance * 0.65 + confidenceFromAps * 0.35, opts.minConfidence, 0.98);

  return {
    floorId: nearest[0].floorId,
    x: round1(x),
    y: round1(y),
    confidence: round3(confidence),
    matchedFingerprintId: nearest[0].id,
    matchedFingerprintLabelZh: nearest[0].labelZh,
    neighbors: nearest.map(fp => ({
      id: fp.id,
      labelZh: fp.labelZh,
      x: fp.x,
      y: fp.y,
      distance: round2(fp.distance)
    }))
  };
}

export function estimateByImu({ previousPosition, imu, pixelsPerMeter = DEFAULT_OPTIONS.pixelsPerMeter }) {
  if (!previousPosition || typeof previousPosition.x !== 'number' || typeof previousPosition.y !== 'number') {
    return null;
  }
  if (!imu || typeof imu.steps !== 'number' || typeof imu.headingDeg !== 'number') {
    return null;
  }

  const stepLengthMeters = typeof imu.stepLengthMeters === 'number' ? imu.stepLengthMeters : 0.72;
  const distancePixels = imu.steps * stepLengthMeters * pixelsPerMeter;
  const rad = degToRad(imu.headingDeg);

  return {
    floorId: previousPosition.floorId,
    x: round1(previousPosition.x + Math.sin(rad) * distancePixels),
    y: round1(previousPosition.y - Math.cos(rad) * distancePixels),
    headingDeg: round1(normalizeHeading(imu.headingDeg)),
    confidence: round3(clamp(0.78 - imu.steps * 0.025, 0.2, 0.78)),
    distanceMeters: round2(imu.steps * stepLengthMeters)
  };
}

export function fusePosition({ wifiEstimate, imuEstimate, landmarkFix, options = {} }) {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  if (landmarkFix && typeof landmarkFix.x === 'number' && typeof landmarkFix.y === 'number') {
    const base = wifiEstimate ?? imuEstimate;
    const landmarkConfidence = typeof landmarkFix.confidence === 'number' ? landmarkFix.confidence : 1;
    if (!base) {
      return {
        floorId: landmarkFix.floorId,
        x: round1(landmarkFix.x),
        y: round1(landmarkFix.y),
        confidence: round3(clamp(landmarkConfidence, 0, 1)),
        method: 'landmark-only'
      };
    }
    const lw = opts.landmarkWeight * landmarkConfidence;
    const bw = 1 - lw;
    return {
      floorId: landmarkFix.floorId ?? base.floorId,
      x: round1(base.x * bw + landmarkFix.x * lw),
      y: round1(base.y * bw + landmarkFix.y * lw),
      headingDeg: imuEstimate?.headingDeg,
      confidence: round3(clamp(Math.max(base.confidence ?? 0, landmarkConfidence) + 0.08, 0, 0.99)),
      method: 'landmark-corrected'
    };
  }

  if (wifiEstimate && imuEstimate && wifiEstimate.floorId === imuEstimate.floorId) {
    const wifiWeight = opts.wifiWeight * (wifiEstimate.confidence ?? 0.5);
    const imuWeight = opts.imuWeight * (imuEstimate.confidence ?? 0.5);
    const sum = wifiWeight + imuWeight;
    return {
      floorId: wifiEstimate.floorId,
      x: round1((wifiEstimate.x * wifiWeight + imuEstimate.x * imuWeight) / sum),
      y: round1((wifiEstimate.y * wifiWeight + imuEstimate.y * imuWeight) / sum),
      headingDeg: imuEstimate.headingDeg,
      confidence: round3(clamp((wifiEstimate.confidence + imuEstimate.confidence) / 2 + 0.08, 0, 0.97)),
      method: 'wifi-imu-fused'
    };
  }

  if (wifiEstimate) return { ...wifiEstimate, method: 'wifi-fingerprint' };
  if (imuEstimate) return { ...imuEstimate, method: 'imu-dead-reckoning' };

  return {
    floorId: undefined,
    x: null,
    y: null,
    confidence: 0,
    method: 'unavailable'
  };
}

export function estimatePosition(request, dependencies = {}) {
  validateRequest(request);
  const options = { ...DEFAULT_OPTIONS, ...(dependencies.options ?? {}) };
  const fingerprints = dependencies.fingerprints ?? loadFingerprints();
  const wifiEstimate = estimateByWifi({
    floorId: request.floorId,
    wifiScan: request.wifiScan,
    fingerprints,
    options
  });
  const imuEstimate = estimateByImu({
    previousPosition: request.previousPosition,
    imu: request.imu,
    pixelsPerMeter: options.pixelsPerMeter
  });
  const fused = fusePosition({
    wifiEstimate,
    imuEstimate,
    landmarkFix: request.landmarkFix,
    options
  });

  return {
    floorId: fused.floorId ?? request.floorId,
    x: fused.x,
    y: fused.y,
    headingDeg: fused.headingDeg ?? (typeof request.imu?.headingDeg === 'number' ? normalizeHeading(request.imu.headingDeg) : null),
    confidence: fused.confidence,
    method: fused.method,
    privacy: {
      storesRawWifiScan: false,
      noteZh: '本模組只回傳估計位置；Wi-Fi 原始掃描不寫入用戶端資料。'
    },
    diagnostics: {
      wifi: wifiEstimate,
      imu: imuEstimate,
      usedLandmarkFix: Boolean(request.landmarkFix)
    }
  };
}

export function validateRequest(request) {
  if (!request || typeof request !== 'object') throw new Error('request is required');
  if (typeof request.floorId !== 'string' || request.floorId.length === 0) throw new Error('floorId is required');
  if (!Array.isArray(request.wifiScan)) throw new Error('wifiScan must be an array');
  return true;
}

function degToRad(deg) {
  return normalizeHeading(deg) * Math.PI / 180;
}

function normalizeHeading(deg) {
  return ((deg % 360) + 360) % 360;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

export function summarizeFingerprints(fingerprints = loadFingerprints()) {
  const floors = {};
  for (const fp of fingerprints) {
    floors[fp.floorId] ??= { floorId: fp.floorId, pointCount: 0, apCount: 0 };
    floors[fp.floorId].pointCount += 1;
    floors[fp.floorId].apCount += Object.keys(fp.samples ?? {}).length;
  }
  return {
    pointCount: fingerprints.length,
    floors: Object.values(floors).map(floor => ({
      ...floor,
      averageApPerPoint: floor.pointCount === 0 ? 0 : round1(floor.apCount / floor.pointCount)
    }))
  };
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}
