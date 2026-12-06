#!/usr/bin/env node
// 게임 폴더를 이 맥 안의 주소(127.0.0.1)로 내는 정적 서버. 의존성 없다. TDD 1절(배포), 2.2절.
//   node tools/serve.mjs [--port 8765]   주소를 찍고 기다린다(--port 0 이면 빈 포트)
//   node tools/serve.mjs --check <경로>  그 경로를 한 번 받아 200 이면 0, 아니면 1 로 끝난다
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
};

const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const check = opt('--check');
if (args.includes('--check') && !check) {
  console.error('사용법: node tools/serve.mjs [--port 8765] | --check <경로>');
  process.exit(2);
}

const server = http.createServer((req, res) => {
  let file;
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    file = path.join(ROOT, path.normalize(p === '/' ? '/index.html' : p));
  } catch {
    res.writeHead(400);
    return res.end();
  }
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
server.on('error', (e) => {
  console.error(e.message);
  process.exit(1);
});

server.listen(check ? 0 : Number(opt('--port') ?? 8765), '127.0.0.1', () => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  if (!check) return console.log(url);
  const target = url + encodeURI(check.replace(/^\/+/, ''));
  http
    .get(target, (r) => {
      r.resume();
      console.log(`${r.statusCode} ${target}`);
      server.close();
      server.closeAllConnections(); // 붙잡힌 연결(keep-alive)을 기다리지 않는다
      process.exitCode = r.statusCode === 200 ? 0 : 1;
    })
    .on('error', (e) => {
      console.error(e.message);
      process.exit(1);
    });
});
