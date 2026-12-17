# Tasty Guilds website

A responsive website for the Tasty Fish / Tasty Cod community.

## Preview locally

Run `npm start` with Node.js 20 or newer, then open the local address printed by the server. The server is required for the Hypixel roster API route.

## Included

- Guild cards for Tasty Fish and Tasty Cod
- Switchable member lists, sample data until configured, and rankings
- Search and show-more controls for the roster
- Responsive layout for phones and desktop

## Before launch

The live roster backend reads separate server-side Railway variables for each guild: `HYPIXEL_API_KEY_FISH` and `HYPIXEL_API_KEY_COD`. It caches each guild response for five minutes. For backwards compatibility, Tasty Fish also accepts the existing `HYPIXEL_API_KEY` variable if `HYPIXEL_API_KEY_FISH` is not set. Never put a Hypixel key in `app.js` or any other browser code.

Guild rosters and leaderboard results are served from the website server's shared cache, so visitors see the same refreshed API data instead of browser-specific saved copies. The cache is in server memory and is cleared if Railway restarts or redeploys the service; refresh the API again after that.

Live roster rows show member ranks on the right and UUID-based Minecraft head images from MC-Heads, with Crafatar as an image fallback. If Hypixel omits a member name, the server checks Mojang's public profile endpoint and then Hypixel's player endpoint to resolve the UUID.

## Live leaderboards

The SkyBlock Level board uses each member's selected Hypixel SkyBlock profile. Networth is calculated with `skyhelper-networth` from the profile data Hypixel makes available and current market prices. If a member has disabled profile API sections, their value may be incomplete or unavailable. The first request loads one Hypixel profile per guild member, then profile data is cached for an hour and board results for 15 minutes. The key's rate limit is observed; a first load may pause or ask to retry if the key quota is reached.

For Railway, deploy this folder as a Node.js service using `npm start`. Add `HYPIXEL_API_KEY_FISH` and `HYPIXEL_API_KEY_COD` in the service's Variables settings, each with its matching guild's key. The custom domain can remain attached to that service in Railway's Networking settings.

Either Refresh API button refreshes both guild rosters and both leaderboards. SkyBlock profiles are refreshed once and reused to calculate both leaderboard types.

