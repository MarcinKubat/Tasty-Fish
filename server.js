import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, stat } from 'node:fs/promises';
import { ProfileNetworthCalculator } from 'skyhelper-networth';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 3000);
const guildNames = { fish: 'Tasty Fish', cod: 'Tasty Cod' };
const cache = new Map();
const nameCache = new Map();
const profileCache = new Map();
const leaderboardCache = new Map();
const leaderboardJobs = new Map();
const apiPauseUntil = new Map();
const cacheDurationMs = 5 * 60 * 1000;
const nameCacheDurationMs = 24 * 60 * 60 * 1000;
const profileCacheDurationMs = 60 * 60 * 1000;
const leaderboardCacheDurationMs = 15 * 60 * 1000;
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

function apiKeyFor(slug) {
  return slug === 'cod'
    ? process.env.HYPIXEL_API_KEY_COD
    : (process.env.HYPIXEL_API_KEY_FISH || process.env.HYPIXEL_API_KEY);
}

async function getGuild(slug) {
  const cached = cache.get(slug);
  if (cached && Date.now() - cached.savedAt < cacheDurationMs) return cached.data;

  const keyVariable = slug === 'cod' ? 'HYPIXEL_API_KEY_COD' : 'HYPIXEL_API_KEY_FISH';
  const apiKey = apiKeyFor(slug);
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

async function getPlayerSkyBlockProfile(uuid, apiKey) {
  const cleanUuid = String(uuid || '').replace(/-/g, '');
  const cached = profileCache.get(cleanUuid);
  if (cached && Date.now() - cached.savedAt < profileCacheDurationMs) return cached.profile;

  const url = new URL('https://api.hypixel.net/v2/skyblock/profiles');
  url.searchParams.set('uuid', cleanUuid);
  const pauseUntil = apiPauseUntil.get(apiKey) || 0;
  if (pauseUntil > Date.now()) await new Promise(resolve => setTimeout(resolve, pauseUntil - Date.now()));
  const response = await fetch(url, { headers: { 'API-Key': apiKey }, signal: AbortSignal.timeout(12000) });
  const remaining = Number(response.headers.get('RateLimit-Remaining'));
  const resetSeconds = Number(response.headers.get('RateLimit-Reset'));
  if (remaining === 0) apiPauseUntil.set(apiKey, Date.now() + (Number.isFinite(resetSeconds) && resetSeconds > 0 ? resetSeconds : 60) * 1000);
  if (response.status === 429) {
    const error = new Error('Hypixel API rate limit reached while loading player profiles. Wait for the key limit to reset, then try again.');
    error.status = 429;
    throw error;
  }
  if (response.status === 403) {
    const error = new Error('Hypixel rejected this guild’s API key.');
    error.status = 403;
    throw error;
  }
  let result;
  try { result = await response.json(); }
  catch { result = {}; }
  if (!response.ok || !result.success) {
    const error = new Error('Hypixel could not return a SkyBlock profile.');
    error.status = response.status || 502;
    throw error;
  }
  const profiles = Array.isArray(result.profiles) ? result.profiles : [];
  const profile = profiles.find(candidate => candidate.selected) || profiles[0] || null;
  profileCache.set(cleanUuid, { profile, savedAt: Date.now() });
  return profile;
}

function memberProfileFor(profile, uuid) {
  const members = profile?.members || {};
  if (members[uuid]) return members[uuid];
  const cleanUuid = String(uuid || '').replace(/-/g, '').toLowerCase();
  const memberKey = Object.keys(members).find(key => key.replace(/-/g, '').toLowerCase() === cleanUuid);
  return memberKey ? members[memberKey] : null;
}

async function leaderboardScore(metric, profile, uuid) {
  const memberProfile = memberProfileFor(profile, uuid);
  if (!memberProfile) return { apiOff: true };

  if (metric === 'level') {
    const skyBlockExperience = Number(memberProfile.leveling?.experience);
    if (!Number.isFinite(skyBlockExperience) || skyBlockExperience < 0) return { apiOff: true };
    return { score: Math.floor(skyBlockExperience / 100) };
  }

  const bankBalance = Number(profile?.banking?.balance || 0);
  const calculator = new ProfileNetworthCalculator(memberProfile, undefined, bankBalance);
  const result = await calculator.getNetworth({ onlyNetworth: true });
  if (result?.noInventory) return { apiOff: true };
  const networth = Number(result?.networth);
  return Number.isFinite(networth) && networth >= 0 ? { score: networth } : { apiOff: true };
}

async function buildLeaderboard(job, slug, metric) {
  const apiKey = apiKeyFor(slug);
  if (!apiKey) {
    const error = new Error(`Railway variable ${slug === 'cod' ? 'HYPIXEL_API_KEY_COD' : 'HYPIXEL_API_KEY_FISH'} is not set.`);
    error.status = 503;
    throw error;
  }
  const guild = await getGuild(slug);
  job.total = guild.members.length;
  const rows = [];
  let next = 0;
  let fatalError = null;

  const worker = async () => {
    while (next < guild.members.length && !fatalError) {
      const member = guild.members[next++];
      try {
        const profile = await getPlayerSkyBlockProfile(member.uuid, apiKey);
        const score = await leaderboardScore(metric, profile, member.uuid);
        if (score.apiOff) rows.push({ name: member.name, uuid: member.uuid, status: 'api-off' });
        else rows.push({ name: member.name, uuid: member.uuid, score: score.score });
      } catch (error) {
        if ([403, 429, 503].includes(error.status)) fatalError = error;
        else job.unavailable += 1;
      } finally {
        job.processed += 1;
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(3, guild.members.length) }, worker));
  if (fatalError) throw fatalError;
  rows.sort((a, b) => Number(a.status === 'api-off') - Number(b.status === 'api-off') || Number(b.score || 0) - Number(a.score || 0) || a.name.localeCompare(b.name));
  return {
    guild: guild.guild,
    metric,
    generatedAt: Date.now(),
    totalMembers: guild.members.length,
    unavailable: job.unavailable,
    rows
  };
}

function requestLeaderboard(slug, metric) {
  const cacheKey = `${slug}:${metric}`;
  const cached = leaderboardCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < leaderboardCacheDurationMs) {
    return { status: 'ready', data: cached.data };
  }

  let job = leaderboardJobs.get(cacheKey);
  if (job?.status === 'error' && Date.now() - job.finishedAt > 30000) {
    leaderboardJobs.delete(cacheKey);
    job = null;
  }
  if (!job) {
    job = { status: 'loading', startedAt: Date.now(), processed: 0, total: 0, unavailable: 0 };
    leaderboardJobs.set(cacheKey, job);
    buildLeaderboard(job, slug, metric).then(data => {
      job.status = 'ready';
      job.data = data;
      job.finishedAt = Date.now();
      leaderboardCache.set(cacheKey, { data, savedAt: Date.now() });
    }).catch(error => {
      job.status = 'error';
      job.error = error.message || 'Could not load the leaderboard.';
      job.errorStatus = error.status || 502;
      job.finishedAt = Date.now();
    });
  }
  return job.status === 'ready' ? { status: 'ready', data: job.data } : job;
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
  const leaderboardMatch = url.pathname.match(/^\/api\/leaderboards\/(fish|cod)\/(level|networth)$/);
  if (req.method === 'GET' && leaderboardMatch) {
    const result = requestLeaderboard(leaderboardMatch[1], leaderboardMatch[2]);
    if (result.status === 'ready') sendJson(res, 200, result.data);
    else if (result.status === 'error') sendJson(res, result.errorStatus || 502, { error: result.error });
    else sendJson(res, 202, { status: 'loading', processed: result.processed, total: result.total });
    return;
  }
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
