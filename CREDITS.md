# Credits

The MIT licence in this repository covers its own code. These parts come from elsewhere.

## Map data

`src/maps.js`, and the pages and app built from it, contain data adapted from:

- **[Natural Earth](https://www.naturalearthdata.com/)**, public domain: country outlines and lakes. India uses the version drawn from India's point of view (`ne_10m_admin_0_countries_ind`).
- **[GeoNames](https://www.geonames.org/)**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): positions and populations of towns in Switzerland, Japan, India, the Schengen countries and the United States, taken from [all-the-cities](https://github.com/zeke/all-the-cities) (MIT). Changed: a selection of towns, projected onto the game's maps, with population turned into a density rating.
- **[tubemaps](https://github.com/nicola/tubemaps)** by Nicola Greco, ISC licence: London stops and connections. Changed: a selection of stops, with some links added.
- **London borough boundaries** from the [London Datastore](https://data.london.gov.uk/), through [click_that_hood](https://github.com/codeforgermany/click_that_hood) (MIT, © 2013-2021 Code for America), under the [Open Government Licence](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Contains National Statistics data © Crown copyright and database right 2012. Contains Ordnance Survey data © Crown copyright and database right 2012.
- **Metropolitan Transportation Authority**: New York subway stops and their positions, through [mta-subway-stations](https://www.npmjs.com/package/mta-subway-stations) (MIT). The MTA does not endorse this game.
- **New York City Department of City Planning**: borough shapes, through [nyc-maps](https://github.com/dwillis/nyc-maps). Changed: simplified. The City makes no representation as to the accuracy of the information.

The World map's stops and all lines outside London were entered by hand and simplified. Terrain is a judgement made for the game.

ISC licence, for tubemaps:

> Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## PeerJS

`vendor/peerjs.min.js` is [PeerJS](https://github.com/peers/peerjs) 1.5.5.

```
Copyright (c) 2015 Michelle Bu and Eric Zhang, http://peerjs.com

(The MIT License)

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```
