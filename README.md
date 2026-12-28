# Atlas at Large

Hide on a real transit map, or hunt the hider down with questions. A game for one or two players, mixing the moving fugitive of Scotland Yard with the questions of Jet Lag's Hide + Seek.

**Play it:** https://srinivvenkat.github.io/atlas-at-large/

To install it, open that page in Chrome on Android and choose **Install app** from the menu. On an iPhone, use Share, then **Add to Home Screen**. Installed, it opens like any other app, plays offline against the computer, and updates itself.

## The rules

1. **Hide.** The hider secretly picks one stop at least two legs from where the seeker starts, to hide at.
2. **Seek.** Each turn the seeker asks one question. The hider answers, earns a card and may play one card. Then the seeker travels one leg or stays put.
3. **Slip away.** After every second turn the hider may ride one leg to another stop, but not onto the seeker. The seeker sees which line they took, not where they got off, and can use every question again. The map works out where the hider could now be.
4. **Found.** Stopping at the hider's stop finds them at once.
5. **Win.** A round lasts until the hider is found. Then the players swap. Whoever lasted longer wins, counting Bonus turn cards still in hand. If that is level, the one who left the seeker with more possible stops wins.

**Travel.** Trains, subways and ferries all work the same way. One leg is one stop to the next along any line. There are no tickets.

**Questions.** All are answered from where the seeker stands.

| Question | Answer | Uses, until the hider slips away | Cards drawn |
|---|---|---|---|
| Radar, three distances set per map | Yes or no | 1 each | 2, keep 1 |
| Terrain: same as here? | Yes or no | 2 | 1 |
| Density: compared with here? | Busier, quieter or the same | 2 | 2, keep 1 |
| Water: nearer to it than I am? | Yes or no | 1 | 1 |
| Thermometer: did my last leg bring me closer? | Warmer or colder | 2 | 1 |
| North or south of me? | North or south | 1 | 2, keep 1 |
| East or west of me? | East or west | 1 | 2, keep 1 |
| Line: is the hider on this line? The seeker picks one that stops here. | Yes or no | 2 in all | 1 |

## The hider's cards

The hider starts with none. Each answer earns a card from a shuffled deck, and the hider can play one card a turn, after the question and before the seeker travels. A question that is skipped or vetoed earns nothing.

| Card | Copies | Effect |
|---|---|---|
| Veto | 3 | Refuse the question just asked. It still counts as used. |
| Bonus turn | 3 | If found while holding it, count as found one turn later. Only in games where both players hide. |
| Hidden ticket | 2 | Use it when slipping away. The seeker is not told the line. |
| Jammed radar | 2 | No radar questions for the next two turns. |
| Thick fog | 2 | No terrain, density or water questions for the next two turns. |
| Broken compass | 2 | No thermometer or compass questions for the next two turns. |
| Radio silence | 1 | No questions at all next turn. |
| Missed connection | 2 | The seeker cannot move this turn. |

## Ways to play

- **Seek:** find the computer in as few turns as you can. **Hide:** last as long as you can against it. The game remembers your best on each map. **Both:** one round each.
- **Two players:** pass one device back and forth.
- **Online:** one player creates a game and shares its six-letter code or a link. Installed or in a browser tab makes no difference.

## Where the seeker starts

Each map's starting stop was chosen by letting the computer hunt for every possible hiding stop from several central places, and keeping the one where running far away helped least.

| Map | Start | Found on average, relaxed / sharp computer | 95% of rounds over by |
|---|---|---|---|
| London | Waterloo | turn 10.8 / 8.5 | turn 18 / 14 |
| New York | Times Square | turn 10.6 / 8.6 | turn 18 / 14 |
| Switzerland | Thun | turn 10.9 / 10.1 | turn 19 / 17 |
| Japan | Osaka | turn 9.7 / 8.2 | turn 16 / 13 |
| India | Nagpur | turn 11.7 / 10.5 | turn 20 / 17 |
| Schengen Europe | Prague | turn 12.6 / 10.1 | turn 21 / 17 |

Almost no simulated round went past turn 30; the longest took 32, on the Schengen map. Before the hider could slip away, stops with a single connection were clearly the best. Now a hider there is easily cornered, and distance from the start matters little, though New York still leans towards its edge. Busy central areas remain the easiest for the computer to search. People may find that different.

## Where the maps bend reality

- Each map keeps about 50 stops, and the two big ones, India and Schengen Europe, 75 and 85. Lines run between the stops that are kept, passing through the rest.
- Terrain is a judgement made for the game. So is density in the cities. In the countries, density comes from town population.
- A few express trains and ferries skip stops that some real services make.
- London's tube connections come from an older open dataset, with the Elizabeth line and rail links added by hand. Lines on the other maps were also entered by hand and simplified, and some join two services that need a change of train. New York's subway stops were checked against the MTA's list of routes at each station.
- India's outline is Natural Earth's version of the borders as India draws them. Other countries draw parts of them differently.
- The Schengen map covers the 29 member countries as of December 2026. Liechtenstein has no stop, because it would sit on top of its neighbours. Iceland is reached by the weekly ferry from Denmark, and Malta by ferry from Sicily.

## Online play

- Devices connect directly to each other. [PeerJS](https://github.com/peers/peerjs) (MIT licence) runs the free public service that introduces them by code. If a direct link is blocked, traffic goes through PeerJS's relay. There is no server of our own.
- The host's device runs the game, so it has to stay open. A player who drops keeps their place, and "Back to game" on the Online screen brings them back within three hours.
- Where the hider is and the cards stay on the hider's own device until the round ends. The seeker's device gets only the answers and the number of cards. The hider's device is trusted to answer honestly.

## Files

- `game.json`: the name and the version.
- `src/engine.js`: the rules. `src/room.js`: the online match. `src/net.js`: connections. `src/mapview.js`: map drawing. `src/game.js`: screens.
- `src/install.js`, `src/web/`: what makes it installable: icons, offline play, updates, the Back button.
- `node build.cjs` packs everything into `_site/`, which is not committed. Pushing to `main` is the whole release: `.github/workflows/pages.yml` checks, builds and publishes it.
- `node test/room.test.cjs` checks the online rules. `node sim.cjs 2.4 solo` reruns the balance test.
- `tools/build-maps.cjs` holds the choice of stops, lines, terrain and density. To add a place, add a block there and rebuild. It needs the source data listed in [CREDITS.md](CREDITS.md).
- Older versions are in the history: the first commit has one to three seekers, buses and tickets, and version 1.0 has a hider who never moves.

## Licence

The code is under the [MIT licence](LICENSE). Map data and PeerJS have their own terms, listed in [CREDITS.md](CREDITS.md). Atlas at Large is a fan-made game and is not connected with Scotland Yard, Jet Lag: The Game or any transit operator.
