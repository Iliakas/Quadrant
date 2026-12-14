# Quadrant

A word-clue team game for 2 to 4 teams, made for class. The host screen (projector) creates a room,
students open the room link on their phones, pick a team and a role (spymaster or operative), and play live.

## How it works

- **Host screen**: creates the room, shows the link and a QR code, sets the number of teams, team names and the
  word list, and starts the game. During play it shows the board, the clue, and has Undo / End turn / Back to lobby.
- **Spymasters** see which words belong to which team and type the clue (one word + a number).
- **Operatives** tap words on their phone when it's their team's turn.
- Board: 25 cards for 2 teams, 30 for 3, 36 for 4. The first team has one extra word. One trap word knocks out
  the team that picks it; the others keep playing. First team to find all its words wins.

The secret key is only readable by the host and by players whose role is spymaster (enforced by the database rules).
All game logic runs on the host screen, so keep that tab open during the game. Reloading it is fine.

## Setup (about 5 minutes, free)

1. Go to <https://console.firebase.google.com>, **Add project**, any name. Google Analytics is not needed.
2. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable → Save.**
3. **Build → Realtime Database → Create database.** Pick a location near you, start in **locked mode**.
4. In the database, open the **Rules** tab, replace everything with the contents of `database.rules.json`, **Publish**.
5. **Project settings (gear) → General → Your apps → Web (`</>`)**, register an app (no hosting needed).
   Copy the `firebaseConfig` values into `firebase-config.js`. Make sure `databaseURL` is filled in.
6. Publish the folder (GitHub Pages, or any static host), open it, click **Create a room**.

The Firebase web config is not a secret; access is controlled by the rules.

## Demo mode

While `firebase-config.js` still has the placeholder, the game runs in demo mode: rooms only work between tabs of
the same browser. Useful for trying it out.

## Cleaning up

Rooms are kept in the database. To clear old ones, delete the `rooms` node in the Firebase console.
