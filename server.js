import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, stat } from 'node:fs/promises';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const guildNames = { fish: 'Tasty Fish', cod: 'Tasty Cod' };
const cache = new Map();
const nameCache = new Map();
const cacheDurationMs = 5 * 60 * 1000;
const nameCacheDurationMs = 24 * 60 * 60 * 1000;
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(data));
}

async function resolveMemberName(member, apiKey) {
  if (member.name && !/^[a-f\d-]{32,36}$/i.test(member.name)) return member.name;
  const uuid = String(member.uuid || '').replace(/-/g, '');
  if (!/^[a-f\d]{32}$/i.test(uuid)) return 'Name unavailable';
  const cached = nameCache.get(uuid);
  if (cached && Date.now() - cached.savedAt < nameCacheDurationMs) return cached.name;
  try {
    const response = await fetch(`https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`, { signal: AbortSignal.timeout(6000) });
    if (response.ok) {
      const profile = await response.json();
      if (profile.name) {
        nameCache.set(uuid, { name: profile.name, savedAt: Date.now() });
        return profile.name;
      }
    }
  } catch { /* try Hypixel as the fallback name source */ }
  try {
    const url = new URL('https://api.hypixel.net/v2/player');
    url.searchParams.set('uuid', uuid);
    const response = await fetch(url, { headers: { 'API-Key': apiKey }, signal: AbortSignal.timeout(6000) });
    if (response.ok) {
      const player = await response.json();
      if (player.success && player.player?.displayname) {
        nameCache.set(uuid, { name: player.player.displayname, savedAt: Date.now() });
        return player.player.displayname;
      }
    }
  } catch { /* do not fail the guild response if an individual profile cannot be resolved */ }
  return 'Name unavailable';
}

async function resolveNames(members, apiKey) {
  let next = 0;
  const workers = Array.from({ length: Math.min(8, members.length) }, async () => {
    while (next < members.length) {
      const index = next++;
      members[index].name = await resolveMemberName(members[index], apiKey);
    }
  });
  await Promise.all(workers);
}

async function getGuild(slug) {
  const cached = cache.get(slug);
  if (cached && Date.now() - cached.savedAt < cacheDurationMs) return cached.data;

  const keyVariable = slug === 'cod' ? 'HYPIXEL_API_KEY_COD' : 'HYPIXEL_API_KEY_FISH';
  const apiKey = slug === 'cod' ? process.env.HYPIXEL_API_KEY_COD : (process.env.HYPIXEL_API_KEY_FISH || process.env.HYPIXEL_API_KEY);
  if (!apiKey) {
    const error = new Error(`Railway variable ${keyVariable} is not set.`);
    error.status = 503;
    throw error;
  }

  const url = new URL('https://api.hypixel.net/v2/guild');
  url.searchParams.set('name', guildNames[slug]);
  const response = await fetch(url, {
    headers: { 'API-Key': apiKey },
    signal: AbortSignal.timeout(12000)
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    const error = new Error(response.status === 403 ? 'Hypixel rejected the API key.' : response.status === 429 ? 'Hypixel API rate limit reached. Try again shortly.' : 'Hypixel could not return this guild.');
    error.status = response.status === 429 ? 429 : response.status === 403 ? 502 : 502;
    throw error;
  }
  if (!result.guild) {
    const error = new Error(`Hypixel did not find the guild “${guildNames[slug]}”.`);
    error.status = 404;
    throw error;
  }

  const members = Array.isArray(result.guild.members) ? result.guild.members.map(member => ({
    name: member.name || member.uuid,
    rank: member.rank || 'Member',
    uuid: member.uuid,
    joined: member.joined || null
  })) : [];
  await resolveNames(members, apiKey);
  const data = {
    guild: result.guild.name || guildNames[slug],
    memberCount: members.length,
    members
  };
  cache.set(slug, { savedAt: Date.now(), data });
  return data;
}

async function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { res.writeHead(400); res.end('Bad request'); return; }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const filePath = path.resolve(root, relative);
  if (filePath !== root && !filePath.startsWith(root + path.sep)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error('Not a file');
    const body = await readFile(filePath);
    res.writeHead(200, {
      'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const match = url.pathname.match(/^\/api\/guilds\/(fish|cod)$/);
  if (req.method === 'GET' && match) {
    try { sendJson(res, 200, await getGuild(match[1])); }
    catch (error) { sendJson(res, error.status || 502, { error: error.message || 'Hypixel request failed.' }); }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return;
  }
  await serveStatic(req, res, url.pathname);
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Tasty Guilds web service listening on port ${port}`);
});
