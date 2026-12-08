# UNO FRIENDS — Online Multiplayer

A responsive browser-based multiplayer card game starter. It runs on phones and computers.

## Requirements
- Node.js 18 or newer
- npm

## Run locally
1. Extract the ZIP.
2. Open a terminal in the `uno-friends` folder.
3. Run `npm install`
4. Run `npm start`
5. Open `http://localhost:3000`

For a second player on the same Wi-Fi, open `http://YOUR-LAPTOP-LAN-IP:3000` on the phone. Both devices must be on the same network and the laptop firewall must allow the connection.

## Play online with friends
Deploy this Node.js project to a host that supports persistent WebSocket connections (for example Render, Railway, or a VPS):
- Build command: `npm install`
- Start command: `npm start`
- No build step is required.
- Use the public HTTPS URL on each device.

The room list is stored in server memory. Rooms disappear when the server restarts. For a production release, add persistent storage, reconnection support, rate limiting, moderation/reporting, and automated tests.

## Current gameplay rules
- 2–10 players; each starts with 7 cards.
- Match the active colour or the top card's value, or play a Wild.
- Wild cards let the player choose the next colour.
- Draw Two and Wild Draw Four make the next player draw and lose their turn.
- Skip skips the next player; Reverse changes direction.
- Drawing one card ends your turn in this starter version.
- First player to empty their hand wins.
- Wild Draw Four is only accepted when the player has no card matching the active colour.

## Current limitations
This is a playable first multiplayer version, not a finished commercial clone. It does not yet include 2v2 teams, timers, coin balances, room passwords, player accounts, reconnect recovery, a full UNO-call penalty flow, card stacking, or the optional rule variants shown in the reference screenshots. Add those in later development stages.
