# Atlas Hunt: rules and design notes

## The rules

1. **Hide.** The hider secretly picks one stop at least two legs from the seekers' start, and stays there all round.
2. **Seek.** Each turn the seekers, as a team, ask one question. The hider answers, earns a card and may play one card. Then every seeker travels one leg or stays put.
3. **Found.** A seeker who stops at the hider's stop finds them at once.
4. **Win.** A hider who lasts every turn wins the match on the spot, even if others have not hidden yet. Otherwise players take turns hiding, and whoever was found latest wins, counting Bonus turn cards still in hand. If two are level, the one who left the seekers with more possible stops wins.

**Travel.** Hops to a neighbouring stop are free. Each seeker has 5 tickets for ordinary lines and 2 for fast lines per round.

**Questions.** All are answered from where the asking seeker stands.

| Question | Answer | Uses per round | Cards drawn |
|---|---|---|---|
| Radar, three distances set per map | Yes or no | 1 each | 2, keep 1 |
| Terrain: same as here? | Yes or no | 2 | 1 |
| Density: compared with here? | Busier, quieter or the same | 2 | 2, keep 1 |
| Water: nearer to it than I am? | Yes or no | 1 | 1 |
| Thermometer: did my last leg bring me closer? | Warmer or colder | 2 | 1 |
| North or south of me? | North or south | 1 | 2, keep 1 |
| East or west of me? | East or west | 1 | 2, keep 1 |
| Same line: on a line that stops here? | Yes or no | 1 | 1 |

## The hider's cards

The hider starts with none. Each answer earns a card from a shuffled deck, and the hider can play one card a turn, after the question and before the seekers travel. A question the seekers skip, or the hider vetoes, earns nothing.

| Card | Copies | Effect |
|---|---|---|
| Veto | 3 | Refuse the question just asked. It still counts as used. |
| Bonus turn | 3 | If found while holding it, count as found one turn later. Only in games where several players hide. |
| Jammed radar | 2 | No radar questions for the next two turns. |
| Thick fog | 2 | No terrain, density or water questions for the next two turns. |
| Broken compass | 2 | No thermometer or compass questions for the next two turns. |
| Radio silence | 1 | No questions at all next turn. |
| Rail strike | 2 | Seekers can only make local hops this turn. |
| Missed connection | 2 | One seeker cannot move this turn. |

The computer hider keeps its cards secret and shows only how many it holds. In a group game on one device, the hider's cards are open to everyone.

## Ways to play

- **Seek:** find the computer before the turns run out. **Hide:** last every turn against it.
- **Both:** one round each, and the longest hidden wins. **Group:** pass one device around.

## What came from where

- From Scotland Yard: seekers all move each turn, limited tickets by transport type, a fixed turn track.
- From Jet Lag's Hide + Seek: a hider who stays put, seekers who ask set questions, and taking turns to hide longest.
- From both: hider cards. Earning them by answering, vetoes and curses follow Jet Lag. The curses here are our own.

## Turn limits

| Map | Turns | Lasts vs relaxed computer | Lasts vs sharp computer |
|---|---|---|---|
| London | 7 | 23% | 11% |
| New York | 7 | 19% | 4% |
| Switzerland | 7 | 25% | 8% |
| Japan | 9 | 26% | 13% |

"Lasts" is how often the hider survived when computer seekers searched for every legal hiding stop, 40 times each, with two seekers. People will do better or worse than this, so expect to adjust it after real play.

## Where the maps bend reality

- Each map keeps about 50 stops. Lines run between the stops that are kept, passing through the rest.
- Terrain is a judgement made for the game. So is density in the cities. In the countries, density comes from town population.
- Local hops join neighbouring stops. They are not actual bus routes.
- London's tube connections come from an older open dataset, with the Elizabeth line and rail links added by hand. New York, Swiss and Japanese lines were also entered by hand and simplified. New York's subway stops were checked against the MTA's list of routes at each station.

## Files

- `atlas-hunt-clean.html`: the whole game in one file, with the simpler screen. `atlas-hunt.html` is the earlier screen with the same rules; its source is in `v1/`.
- `src/engine.js`: rules only. `src/mapview.js`: map drawing. `src/game.js`: screens.
- `build.cjs` packs the game. `sim.cjs` reruns the balance test.
- `tools/build-maps.cjs` holds the choice of stops, lines, terrain and density. To add a place, add a block there and rebuild. It needs the source data below.

## Map sources

- [Natural Earth](https://github.com/nvkelso/natural-earth-vector), public domain: country outlines, lakes.
- GeoNames, CC BY 4.0, through [all-the-cities](https://www.npmjs.com/package/all-the-cities): town positions and populations.
- [tubemaps](https://github.com/nicola/tubemaps): London stops and connections. [click_that_hood](https://github.com/codeforgermany/click_that_hood): London borough shapes.
- [mta-subway-stations](https://www.npmjs.com/package/mta-subway-stations): New York stops. [nyc-maps](https://github.com/dwillis/nyc-maps): borough shapes.
