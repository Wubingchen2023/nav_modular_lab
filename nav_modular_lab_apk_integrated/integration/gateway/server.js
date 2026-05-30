import http from 'node:http';
import { estimatePosition, loadFingerprints, summarizeFingerprints } from '../../modules/wifi-imu-navigation/src/index.js';

const port = Number(process.env.PORT ?? 4100);
const fingerprints = loadFingerprints();

function sendJson(res, status, body) {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type'
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error('request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return sendJson(res, 204, {});
    if (req.method === 'GET' && req.url === '/health') {
      return sendJson(res, 200, { ok: true, service: 'nav-modular-lab-gateway', module: 'wifi-imu-navigation' });
    }
    if (req.method === 'GET' && req.url === '/api/modules/wifi-imu-navigation/summary') {
      return sendJson(res, 200, summarizeFingerprints(fingerprints));
    }
    if (req.method === 'POST' && req.url === '/api/modules/wifi-imu-navigation/estimate') {
      const raw = await readBody(req);
      const request = raw.trim().length ? JSON.parse(raw) : {};
      const result = estimatePosition(request, { fingerprints });
      return sendJson(res, 200, result);
    }
    return sendJson(res, 404, { error: 'NOT_FOUND', path: req.url });
  } catch (error) {
    return sendJson(res, 400, { error: 'REQUEST_FAILED', message: error.message });
  }
});

server.listen(port, () => {
  console.log(`Gateway running at http://localhost:${port}`);
  console.log(`Health: http://localhost:${port}/health`);
  console.log(`Position endpoint: POST http://localhost:${port}/api/modules/wifi-imu-navigation/estimate`);
});
