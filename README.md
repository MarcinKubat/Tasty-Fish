# Tasty Guilds website

A responsive, static first version of the Tasty Fish / Tasty Cod community website.

## Preview locally

Open `index.html` in a browser. No build step is required.

## Included

- Guild cards for Tasty Fish and Tasty Cod
- Switchable sample member lists and rankings
- Search and show-more controls for the roster
- Sample read-only in-game chat panels
- Responsive layout for phones and desktop

## Before launch

The roster, ranking values, online counts, and chat messages are placeholder sample data in `app.js`; they are not live Hypixel or bot data. Replace these with a secure backend connection before presenting them as real. Keep Hypixel API keys and bot tokens on the server (for example, as Railway environment variables), never in browser JavaScript.

For Railway, deploy this folder as a static website service, or use a small static web server. The custom domain can then be added to that service in Railway's Networking settings.
