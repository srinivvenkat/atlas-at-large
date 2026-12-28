// node tools/build-maps.cjs <geo-data-folder> : writes src/maps.js from public geographic data.
// Places, terrain, density and line choices live here; coordinates, outlines and London's tube
// connections come from the source files. See rules.md for credits.
const fs = require('fs'), path = require('path'), geo = process.argv[2], J = f => JSON.parse(fs.readFileSync(path.join(geo, f)));
const cities = require(path.join(geo, 'cities/run/node_modules/all-the-cities'));

const T = {
  city: { centre: 'City centre', homes: 'Residential', park: 'Parkland', water: 'Waterside', works: 'Docks and industry' },
};
const specs = [];

/* ---------- London ---------- */
{
  const rows = fs.readFileSync(path.join(geo, 'lstations.csv'), 'utf8').trim().split('\n').slice(1).map(l => l.match(/^(\d+),([-\d.]+),([-\d.]+),"([^"]+)"/)).map(m => ({ id: +m[1], lat: +m[2], lon: +m[3], name: m[4] }));
  const pick = `Ealing Broadway|homes|3;Acton Town|homes|2;Richmond|water|3;Kew Gardens|park|2;Hammersmith|water|4;Shepherd's Bush (C)|homes|4;North Acton|works|2;Willesden Junction|works|2;Wembley Park|works|3;Hampstead|park|2;Golders Green|homes|3;Highgate|park|2;Finsbury Park|park|4;Camden Town|centre|4;King's Cross St. Pancras|centre|5;Baker Street|centre|4;Paddington|centre|4;Notting Hill Gate|homes|4;Tottenham Court Road|centre|5;South Kensington|homes|4;Earl's Court|homes|5;Putney Bridge|water|3;Wimbledon|homes|3;Wimbledon Park|park|2;Tooting Broadway|homes|4;Clapham Common|park|3;Brixton|centre|4;Vauxhall|water|4;Victoria|centre|5;Waterloo|water|5;Elephant & Castle|homes|5;London Bridge|water|5;Liverpool Street|centre|5;Angel|homes|5;Highbury & Islington|homes|4;Seven Sisters|homes|4;Tottenham Hale|works|3;Walthamstow Central|homes|4;Leytonstone|homes|3;Stratford|centre|4;Bethnal Green|homes|5;Mile End|park|4;Canary Wharf|works|5;Canada Water|works|3;North Greenwich|water|2;Cutty Sark|water|3;Lewisham|homes|4;West Ham|works|3;Upton Park|homes|4;New Cross|homes|3;Kilburn|homes|4;Wood Green|homes|3;East Finchley|homes|2;Wanstead|park|2`.split(';').map(s => s.split('|'));
  const show = { "Shepherd's Bush (C)": "Shepherd's Bush", 'King\'s Cross St. Pancras': "King's Cross", 'Cutty Sark': 'Greenwich' };
  const at = Object.fromEntries(rows.map(r => [r.name, r]));
  const chosen = new Map(pick.map(([n]) => [at[n].id, show[n] || n]));
  const names = { 1: ['Bakerloo', '#a45a13'], 2: ['Central', '#d8291c'], 3: ['Circle', '#e0b400'], 4: ['District', '#00843d'], 5: ['Windrush', '#e8731a'], 6: ['Hammersmith & City', '#e07a9a'], 7: ['Jubilee', '#7d868c'], 8: ['Metropolitan', '#8b0a50'], 9: ['Northern', '#2b2b2b'], 10: ['Piccadilly', '#1c3f94'], 11: ['Victoria', '#0092cc'], 13: ['DLR', '#00a093'] };
  const conn = fs.readFileSync(path.join(geo, 'llines.csv'), 'utf8').trim().split('\n').slice(1).map(l => l.split(',').map(Number));
  const lines = [];
  // Follow each real line between chosen stations, passing through the ones left out.
  for (const [id, [name, color]] of Object.entries(names)) {
    const adj = {}; for (const [a, b, l] of conn) if (l === +id) { (adj[a] ||= []).push(b); (adj[b] ||= []).push(a); }
    const pairs = new Set();
    for (const s of chosen.keys()) if (adj[s]) { const seen = new Set([s]); for (let q = [s]; q.length;) { const u = q.shift(); for (const v of adj[u]) if (!seen.has(v)) { seen.add(v); if (chosen.has(v)) pairs.add([Math.min(s, v), Math.max(s, v)].join()); else q.push(v); } } }
    // Branch pairs where no through train runs, and a link newer than the source data.
    for (const [l, a, b] of [['District', 'Acton Town', 'Kew Gardens'], ['Northern', "King's Cross St. Pancras", 'Tottenham Court Road'], ['Northern', 'Elephant & Castle', 'Waterloo']]) if (l === name) pairs.delete([at[a].id, at[b].id].sort((x, y) => x - y).join());
    if (name === 'Windrush') pairs.add([at['Highbury & Islington'].id, at['Canada Water'].id].join());
    if (pairs.size) lines.push({ name: name + ' line', color, pairs: [...pairs].map(p => p.split(',').map(x => chosen.get(+x))) });
  }
  for (const s of ['Ealing Broadway,Paddington,Tottenham Court Road,Liverpool Street,Canary Wharf', 'Liverpool Street,Stratford']) lines.push({ name: 'Elizabeth line', color: '#6950a1', stops: s.split(',') });
  for (const [n, s] of [['Rail to Richmond', 'Richmond,Waterloo'], ['Rail to Wimbledon', 'Wimbledon,Vauxhall,Waterloo'], ['Rail to Lewisham', "Waterloo,London Bridge,New Cross,Lewisham"], ['Thameslink', "King's Cross,London Bridge,Elephant & Castle,Wimbledon"], ['Rail to Tottenham', 'Liverpool Street,Tottenham Hale']]) lines.push({ name: n, color: '#6950a1', stops: s.split(',') });
  specs.push({ id: 'london', name: 'London', kind: 'City', size: '25 km across', center: [51.503, -0.128], box: [51.408, 51.605, -0.318, 0.052], start: 'Waterloo',
    terrain: { ...T.city, water: 'Thames-side' }, waterWord: 'a Thames-side stop',
    stations: pick.map(([n, t, d]) => ({ name: show[n] || n, lat: at[n].lat, lon: at[n].lon, terrain: t, density: +d })), lines, radar: [3, 6, 10] });
}

/* ---------- New York ---------- */
{
  const all = J('mta/mta-subway-stations-1.0.0/package/stations.json'), complexRoutes = {};
  for (const s of all) (complexRoutes[s['Complex ID']] ||= new Set(), String(s['Daytime Routes']).split(/[ ,]+/).forEach(r => complexRoutes[s['Complex ID']].add(r)));
  // name shown | name in data | borough | a route that stops there | terrain | density
  const pick = `Inwood|Inwood - 207 St|M|A|park|3;Washington Heights|168 St|M|A|homes|5;Harlem|125 St|M|A|homes|5;Upper West Side|96 St|M|1|homes|5;Central Park West|72 St|M|B|park|4;Upper East Side|86 St|M|4|homes|5;Times Square|Times Sq - 42 St|M|1|centre|5;Grand Central|Grand Central - 42 St|M|4|centre|5;Union Square|14 St - Union Sq|M|4|centre|5;West Village|W 4 St|M|A|homes|5;Fulton Street|Fulton St|M|4|centre|5;South Ferry|South Ferry|M|1|water|4;Van Cortlandt Park|Van Cortlandt Park - 242 St|Bx|1|park|2;Woodlawn|Woodlawn|Bx|4|park|2;Fordham|Fordham Rd|Bx|4|homes|5;Yankee Stadium|161 St - Yankee Stadium|Bx|4|homes|4;The Hub|3 Av - 149 St|Bx|2|centre|4;Bronx Zoo|West Farms Sq - E Tremont Av|Bx|2|park|3;Hunts Point|Hunts Point Av|Bx|6|works|3;Parkchester|Parkchester|Bx|6|homes|4;Pelham Bay|Pelham Bay Park|Bx|6|park|2;Wakefield|Wakefield - 241 St|Bx|2|homes|3;Eastchester|Eastchester - Dyre Av|Bx|5|homes|2;Astoria|Astoria - Ditmars Blvd|Q|N|homes|4;Queensboro Plaza|Queensboro Plaza|Q|7|works|4;Jackson Heights|74 St - Broadway|Q|7|homes|5;Mets-Willets Point|Mets - Willets Point|Q|7|park|1;Flushing|Flushing - Main St|Q|7|centre|5;Forest Hills|Forest Hills - 71 Av|Q|E|homes|4;Jamaica|Sutphin Blvd - Archer Av - JFK Airport|Q|E|centre|4;Jamaica-179 St|Jamaica - 179 St|Q|F|homes|3;Middle Village|Middle Village - Metropolitan Av|Q|M|homes|2;Howard Beach|Howard Beach - JFK Airport|Q|A|works|1;Broad Channel|Broad Channel|Q|A|water|1;Far Rockaway|Far Rockaway - Mott Av|Q|A|water|3;Rockaway Park|Rockaway Park - Beach 116 St|Q|S|water|2;Williamsburg|Bedford Av|Bk|L|homes|5;Bushwick|Myrtle - Wyckoff Avs|Bk|L|homes|4;Broadway Junction|Broadway Jct|Bk|L|works|3;Canarsie|Canarsie - Rockaway Pkwy|Bk|L|homes|3;Crown Heights|Crown Hts - Utica Av|Bk|4|homes|4;Atlantic Avenue|Atlantic Av - Barclays Ctr|Bk|2|centre|5;Prospect Park|Prospect Park|Bk|Q|park|3;Flatbush|Flatbush Av - Brooklyn College|Bk|2|homes|4;Gowanus|Smith - 9 Sts|Bk|F|works|3;Sunset Park|36 St|Bk|N|works|3;Borough Park|New Utrecht Av|Bk|N|homes|4;Bay Ridge|Bay Ridge - 95 St|Bk|R|homes|3;Coney Island|Coney Island - Stillwell Av|Bk|D|water|3;Brighton Beach|Brighton Beach|Bk|Q|water|4;St George|St George|SI|SIR|water|3`.split(';').map(s => s.split('|'));
  const stations = pick.map(([name, src, b, route, terrain, d]) => {
    const hit = all.filter(s => s.Borough === b && s['Stop Name'].replace(/[–—]/g, '-') === src && String(s['Daytime Routes']).split(/[ ,]+/).includes(route));
    if (!hit.length) { console.log('  NYC missing', src, b, route, all.filter(s => s['Stop Name'].includes(src.split(' ')[0]) && s.Borough === b).map(s => s['Stop Name'] + '/' + s['Daytime Routes']).slice(0, 6)); return null; }
    const h = hit[0]; let lat = h['GTFS Latitude'], lon = h['GTFS Longitude']; if (String(lat).includes(',')) [lat, lon] = lat.split(',');
    return { name, lat: +lat, lon: +lon, terrain, density: +d, routes: complexRoutes[h['Complex ID']] };
  }).filter(Boolean);
  const L = (route, color, s) => ({ name: route + ' train', route, color, stops: s.split(',') });
  const lines = [
    L('1', '#d5332a', 'Van Cortlandt Park,Washington Heights,Upper West Side,Times Square,South Ferry'),
    L('2', '#d5332a', 'Wakefield,Bronx Zoo,The Hub,Upper West Side,Times Square,Fulton Street,Atlantic Avenue,Flatbush'),
    L('4', '#00853e', 'Woodlawn,Fordham,Yankee Stadium,Upper East Side,Grand Central,Union Square,Fulton Street,Atlantic Avenue,Crown Heights'),
    L('5', '#00853e', 'Eastchester,Bronx Zoo,The Hub,Upper East Side'),
    L('6', '#00853e', 'Pelham Bay,Parkchester,Hunts Point,Upper East Side,Grand Central,Union Square'),
    L('7', '#a8379f', 'Flushing,Mets-Willets Point,Jackson Heights,Queensboro Plaza,Grand Central,Times Square'),
    L('A', '#1d4fa8', 'Inwood,Washington Heights,Harlem,Times Square,West Village,Fulton Street,Broadway Junction,Howard Beach,Broad Channel,Far Rockaway'),
    L('S', '#6c7378', 'Broad Channel,Rockaway Park'),
    L('B', '#e8641b', 'Yankee Stadium,Harlem,Central Park West,West Village,Atlantic Avenue,Prospect Park,Brighton Beach'),
    L('D', '#e8641b', 'Atlantic Avenue,Sunset Park,Borough Park,Coney Island'),
    L('E', '#1d4fa8', 'Jamaica,Forest Hills,Jackson Heights,Times Square,West Village'),
    L('F', '#e8641b', 'Jamaica-179 St,Forest Hills,Jackson Heights,West Village,Gowanus,Coney Island'),
    L('L', '#7c858b', 'Union Square,Williamsburg,Bushwick,Broadway Junction,Canarsie'),
    L('M', '#e8641b', 'Middle Village,Bushwick,West Village'),
    L('J', '#8f5a2b', 'Jamaica,Broadway Junction,Fulton Street'),
    L('N', '#d9a400', 'Astoria,Queensboro Plaza,Times Square,Union Square,Atlantic Avenue'),
    L('Q', '#d9a400', 'Brighton Beach,Coney Island'),
    L('R', '#d9a400', 'Atlantic Avenue,Sunset Park,Bay Ridge'),
    { name: 'Staten Island Ferry', color: '#0b8a83', stops: ['South Ferry', 'St George'] },
    { name: 'East River ferry', color: '#0b8a83', stops: ['Astoria', 'Williamsburg', 'Fulton Street'] },
    { name: 'Soundview ferry', color: '#0b8a83', stops: ['Pelham Bay', 'Upper East Side', 'Fulton Street'] },
    { name: 'South Brooklyn ferry', color: '#0b8a83', stops: ['Bay Ridge', 'Sunset Park', 'Fulton Street'] },
    { name: 'Rockaway ferry', color: '#0b8a83', stops: ['Fulton Street', 'Sunset Park', 'Rockaway Park'] },
    { name: 'Long Island Rail Road', color: '#0b8a83', stops: ['Grand Central', 'Jamaica', 'Far Rockaway'] },
    { name: 'Long Island Rail Road', color: '#0b8a83', stops: ['Atlantic Avenue', 'Jamaica'] },
    { name: 'Long Island Rail Road', color: '#0b8a83', stops: ['Grand Central', 'Mets-Willets Point', 'Flushing'] },
    { name: 'Metro-North', color: '#0b8a83', stops: ['Grand Central', 'Fordham', 'Woodlawn'] }
  ];
  for (const l of lines) if (l.route) for (const s of l.stops) { const st = stations.find(x => x.name === s); if (!st || !st.routes.has(l.route)) console.log('  NYC check', l.route, s, st && [...st.routes].join(' ')); }
  specs.push({ id: 'newyork', name: 'New York', kind: 'City', size: '45 km tall', center: [40.74, -73.93], box: [40.555, 40.925, -74.10, -73.735], start: 'Times Square',
    terrain: { ...T.city, water: 'Harbour or beach' }, waterWord: 'a harbour or beach stop',
    stations, lines, radar: [5, 10, 16] });
}

/* ---------- Countries ---------- */
// 'Shown=Name in the data@latitude'; the latitude tells towns of the same name apart.
const town = (country, n) => { const [name, alt, lat] = n.replace('@', '=@').split(/=/).reduce((o, x) => (x[0] === '@' ? o[2] = +x.slice(1) : o[0] ? o[1] = x : o[0] = x, o), []); const c = cities.filter(x => x.country === country && (!lat || Math.abs(x.loc.coordinates[1] - lat) < 1) && (x.name === (alt || name) || x.altName === (alt || name))).sort((a, b) => b.population - a.population)[0]; if (!c) { console.log('  missing town', country, n, cities.filter(x => x.country === country && x.name.startsWith((alt || name).slice(0, 4))).map(x => x.name).slice(0, 8)); return null; } return { name, lat: c.loc.coordinates[1], lon: c.loc.coordinates[0], pop: c.population }; };
const band = (p, cuts) => 1 + cuts.filter(c => p >= c).length;
const country = (cc, cuts, text) => text.split(';').flatMap(g => { const [t, l] = g.split(':'); return l.split(',').map(n => { const c = town(cc, n.trim()); return c && { ...c, terrain: t.trim(), density: band(c.pop, cuts) }; }); }).filter(Boolean);
const ln = (color, rows) => rows.map(r => { const [name, s] = r.split(':'); return { name, color, stops: s.split(',').map(x => x.trim()) }; });

specs.push({ id: 'switzerland', name: 'Switzerland', kind: 'Country', size: '350 km across', center: [46.8, 8.25], box: [45.74, 47.87, 5.85, 10.6], start: 'Thun',
    
  terrain: { lake: 'Lakeside', plateau: 'Plateau', jura: 'Jura hills', alps: 'Alps' }, waterKey: 'lake', waterWord: 'a lakeside town', radar: [40, 80, 130],
  stations: country('CH', [6000, 15000, 32000, 90000], 'lake:Geneva=Genève,Nyon,Lausanne,Montreux,Yverdon=Yverdon-les-Bains,Neuchâtel,Biel=Biel/Bienne,Thun,Interlaken,Zürich,Romanshorn,Rapperswil,Zug,Lucerne=Luzern,Locarno,Lugano;jura:La Chaux-de-Fonds,Delémont;plateau:Fribourg,Bern,Solothurn,Basel,Olten,Aarau,Winterthur,Schaffhausen,St. Gallen=Sankt Gallen,Langenthal,Chiasso;alps:Schwyz,Altdorf,Engelberg,Glarus,Sargans,Chur,Davos,St. Moritz,Scuol,Arosa,Disentis,Andermatt,Airolo,Bellinzona,Brig,Zermatt,Sion=Sitten,Martigny=Martigny-Ville,Gstaad,Grindelwald,Meiringen'),
  lines: [...ln('#d3202f', ['IC 1:Geneva,Nyon,Lausanne,Fribourg,Bern,Olten,Zürich,Winterthur,St. Gallen', 'IC 5:Lausanne,Yverdon,Neuchâtel,Biel,Solothurn,Olten,Aarau,Zürich', 'Aare valley line:Bern,Langenthal,Olten', 'Watch valley line:Neuchâtel,La Chaux-de-Fonds,Biel', 'Treno Gottardo:Altdorf,Airolo,Bellinzona', 'Glarus line:Rapperswil,Glarus', 'Linth line:Zürich,Glarus', 'Rhone line:Lausanne,Montreux,Martigny,Sion,Brig', 'IC 6:Basel,Olten,Bern,Thun,Brig', 'Gotthard line:Zürich,Zug,Schwyz,Altdorf,Bellinzona,Lugano,Chiasso', 'IC 3:Basel,Zürich,Sargans,Chur', 'Jura line:Biel,Delémont,Basel', 'Lucerne line:Olten,Lucerne,Zug', 'Schaffhausen line:Zürich,Schaffhausen', 'Lake Constance line:Winterthur,Romanshorn,St. Gallen', 'Voralpen-Express:Lucerne,Schwyz,Rapperswil,St. Gallen', 'Ticino line:Bellinzona,Locarno', 'Bernese Oberland line:Thun,Interlaken']),
    ...ln('#1b6b8f', ['Glacier Express:Zermatt,Brig,Andermatt,Disentis,Chur,St. Moritz', 'GoldenPass:Montreux,Gstaad,Interlaken,Meiringen,Lucerne', 'Engadine line:St. Moritz,Scuol,Davos,Sargans', 'Arosa line:Chur,Arosa', 'Engelberg line:Lucerne,Engelberg', 'Centovalli line:Brig,Locarno', 'Jungfrau line:Interlaken,Grindelwald'])] });

specs.push({ id: 'japan', name: 'Japan', kind: 'Country', size: '1,900 km end to end', center: [38.2, 137.5], box: [30.7, 45.9, 128.6, 146.2], start: 'Osaka',
    
  terrain: { city: 'Big city', coast: 'Coast', plain: 'Plain', mountain: 'Mountains', onsen: 'Volcano or hot springs' }, waterKey: 'coast', waterWord: 'a coast stop', radar: [250, 500, 800],
  stations: country('JP', [60000, 170000, 300000, 600000], 'city:Sapporo,Sendai,Tokyo,Nagoya,Kyoto,Osaka,Hiroshima,Fukuoka;coast:Wakkanai,Kushiro,Hakodate,Aomori,Akita,Niigata,Toyama,Kanazawa,Shizuoka,Ise,Wakayama=Wakayama,Shingu=Shingū,Tottori,Matsue,Shimonoseki,Takamatsu,Tokushima,Kochi=Kochi,Matsuyama,Nagasaki,Miyazaki;plain:Asahikawa,Obihiro,Fukushima,Fukui=Fukui-shi,Okayama;mountain:Morioka,Yamagata,Nikko=Nikkō,Nagano,Matsumoto,Kofu=Kofu,Takayama,Yamaguchi;onsen:Noboribetsu,Beppu,Kumamoto,Kagoshima'),
  lines: [...ln('#1457b8', ['Hokkaido and Tohoku Shinkansen:Hakodate,Aomori,Morioka,Sendai,Fukushima,Tokyo', 'Tokaido and Sanyo Shinkansen:Tokyo,Shizuoka,Nagoya,Kyoto,Osaka,Okayama,Hiroshima,Shimonoseki,Fukuoka', 'Nozomi:Tokyo,Nagoya,Osaka,Hiroshima,Fukuoka', 'Hayabusa:Tokyo,Sendai,Aomori,Hakodate', 'Kyushu Shinkansen:Fukuoka,Kumamoto,Kagoshima', 'Akita Shinkansen:Morioka,Akita', 'Yamagata Shinkansen:Fukushima,Yamagata', 'Joetsu Shinkansen:Tokyo,Niigata', 'Hokuriku Shinkansen:Tokyo,Nagano,Toyama,Kanazawa,Fukui']),
    ...ln('#d9541e', ['Soya:Wakkanai,Asahikawa,Sapporo', 'Ozora:Sapporo,Obihiro,Kushiro', 'Hokuto:Sapporo,Noboribetsu,Hakodate', 'Tsugaru:Aomori,Akita', 'Inaho:Akita,Niigata', 'Azusa:Tokyo,Kofu,Matsumoto', 'Shinano:Nagano,Matsumoto,Nagoya', 'Hida:Toyama,Takayama,Nagoya', 'Spacia:Tokyo,Nikko', 'Kintetsu:Nagoya,Ise', 'Nanki:Nagoya,Shingu', 'Kuroshio:Osaka,Wakayama,Shingu', 'Thunderbird:Osaka,Kyoto,Fukui', 'Super Hakuto:Osaka,Tottori', 'Super Oki:Tottori,Matsue,Yamaguchi', 'Yakumo:Okayama,Matsue', 'Nanpu:Okayama,Kochi', 'Shiokaze:Okayama,Matsuyama', 'Marine Liner:Okayama,Takamatsu', 'Uzushio:Takamatsu,Tokushima', 'Sonic:Fukuoka,Beppu', 'Nichirin:Beppu,Miyazaki', 'Kirishima:Miyazaki,Kagoshima', 'Kyushu Odan:Kumamoto,Beppu', 'Nagasaki line:Fukuoka,Nagasaki']),
    ...ln('#0b8a83', ['Sea of Japan ferry:Niigata,Sapporo', 'Kii Channel ferry:Wakayama,Tokushima', 'Inland Sea ferry:Matsuyama,Hiroshima', 'Beppu ferry:Osaka,Beppu'])] });

specs.push({ id: 'india', name: 'India', kind: 'Country', size: '3,200 km tall', center: [22.5, 82], box: [7.6, 37.3, 68.2, 97.4], start: 'Nagpur',
  terrain: { city: 'Metro city', coast: 'Coast or island', plain: 'River plains', plateau: 'Plateau', desert: 'Desert', mountain: 'Hills and mountains' }, waterKey: 'coast', waterWord: 'a coast or island stop', radar: [300, 600, 1000],
  stations: country('IN', [300000, 900000, 1700000, 4000000], 'city:Delhi,Mumbai,Kolkata,Chennai,Bengaluru=Bengaluru,Hyderabad,Ahmedabad,Pune;coast:Dwarka=Dwārka,Somnath=Verāval,Surat=Sūrat,Ratnagiri,Goa=Madgaon,Mangaluru=Mangalore,Kozhikode,Kochi=Cochin,Thiruvananthapuram,Rameswaram,Puducherry,Visakhapatnam,Bhubaneswar=Bhubaneshwar,Port Blair,Kavaratti;plain:Amritsar,Ludhiana=Ludhiāna,Chandigarh,Agra,Kanpur,Lucknow,Prayagraj=Allahābād,Varanasi,Gorakhpur@26.8,Patna,Guwahati,Dibrugarh,Silchar,Agartala,Vijayawada,Tiruchirappalli,Vadodara,Rajkot=Rājkot,Raipur;plateau:Gwalior,Jhansi=Jhānsi,Kota,Indore,Bhopal,Jabalpur,Nagpur,Nashik,Sambhajinagar=Aurangabad,Nanded,Solapur=Solāpur,Hubballi=Hubli,Hampi=Hospet,Mysuru=Mysore,Madurai,Coimbatore,Ranchi,Jamshedpur,Dhanbad=Dhanbād;desert:Jaipur,Jodhpur,Bikaner=Bīkaner,Jaisalmer,Bhuj;mountain:Srinagar,Jammu,Dehradun=Dehra Dūn,Udaipur,Siliguri,Itanagar=Itānagar,Dimapur=Dimāpur,Aizawl,Tirupati'),
  lines: [...ln('#b3202c', ['Mumbai Rajdhani:Delhi,Kota,Vadodara,Surat,Mumbai', 'Howrah Rajdhani:Delhi,Kanpur,Prayagraj,Dhanbad,Kolkata', 'Dibrugarh Rajdhani:Delhi,Kanpur,Patna,Siliguri,Guwahati,Dimapur,Dibrugarh', 'Bengaluru Rajdhani:Delhi,Agra,Gwalior,Jhansi,Bhopal,Nagpur,Hyderabad,Bengaluru', 'Kerala Rajdhani:Delhi,Kota,Vadodara,Surat,Ratnagiri,Goa,Mangaluru,Kozhikode,Kochi,Thiruvananthapuram', 'Jammu Rajdhani:Delhi,Ludhiana,Jammu', 'Kashmir Vande Bharat:Jammu,Srinagar', 'Northern Shatabdi:Delhi,Chandigarh', 'Northern Shatabdi:Delhi,Ludhiana,Amritsar', 'Northern Shatabdi:Delhi,Dehradun', 'Mysuru Shatabdi:Chennai,Bengaluru,Mysuru', 'Mizoram Rajdhani:Guwahati,Silchar,Aizawl']),
    ...ln('#1457b8', ['Grand Trunk Express:Delhi,Agra,Gwalior,Jhansi,Bhopal,Nagpur,Vijayawada,Chennai', 'Coromandel Express:Kolkata,Bhubaneswar,Visakhapatnam,Vijayawada,Chennai', 'East Coast Express:Kolkata,Bhubaneswar,Visakhapatnam,Vijayawada,Hyderabad', 'Howrah Mumbai Mail:Kolkata,Jamshedpur,Raipur,Nagpur,Nashik,Mumbai', 'Punjab Mail:Amritsar,Ludhiana,Lucknow,Varanasi,Patna,Kolkata', 'Kashi Express:Mumbai,Nashik,Jabalpur,Prayagraj,Varanasi,Gorakhpur', 'Pushpak Express:Mumbai,Nashik,Bhopal,Jhansi,Kanpur,Lucknow', 'Goa Express:Goa,Pune,Bhopal,Jhansi,Gwalior,Agra,Delhi', 'Avadh Assam Express:Bikaner,Delhi,Lucknow,Gorakhpur,Siliguri,Guwahati,Dimapur,Dibrugarh', 'Doon Express:Dehradun,Lucknow,Varanasi,Dhanbad,Kolkata', 'Vivek Express:Dibrugarh,Dimapur,Guwahati,Siliguri,Kolkata,Bhubaneswar,Visakhapatnam,Vijayawada,Coimbatore,Kochi,Thiruvananthapuram']),
    ...ln('#d9541e', ['Marudhar Express:Jodhpur,Jaipur,Agra,Lucknow,Varanasi', 'Jaisalmer Express:Delhi,Jaipur,Jodhpur,Jaisalmer', 'Bikaner Jaisalmer Express:Bikaner,Jaisalmer', 'Ranakpur Express:Bikaner,Jodhpur,Ahmedabad,Vadodara,Surat,Mumbai', 'Ashram Express:Delhi,Jaipur,Ahmedabad', 'Mewar Express:Delhi,Kota,Udaipur', 'Udaipur line:Udaipur,Ahmedabad', 'Saurashtra Mail:Mumbai,Surat,Vadodara,Ahmedabad,Rajkot,Dwarka', 'Kutch Express:Mumbai,Surat,Vadodara,Ahmedabad,Bhuj', 'Somnath Express:Ahmedabad,Rajkot,Somnath', 'Avantika Express:Mumbai,Surat,Vadodara,Indore', 'Malwa line:Indore,Bhopal', 'Punjab line:Chandigarh,Ludhiana', 'Amarkantak Express:Bhopal,Jabalpur,Raipur', 'Samata Express:Visakhapatnam,Raipur,Nagpur,Bhopal', 'Tapaswini Express:Ranchi,Bhubaneswar', 'Ranchi Patna line:Jamshedpur,Ranchi,Patna']),
    ...ln('#6a3d9a', ['Mandovi Express:Mumbai,Ratnagiri,Goa', 'Udyan Express:Mumbai,Pune,Solapur,Bengaluru', 'Hussain Sagar Express:Mumbai,Pune,Solapur,Hyderabad', 'Devagiri Express:Mumbai,Nashik,Sambhajinagar,Nanded,Hyderabad', 'Hampi Express:Mysuru,Bengaluru,Hampi,Hubballi', 'Amaravati Express:Goa,Hubballi,Hampi,Vijayawada', 'Kudla Express:Bengaluru,Mangaluru', 'Island Express:Bengaluru,Coimbatore,Kochi,Thiruvananthapuram', 'West Coast Express:Chennai,Coimbatore,Kozhikode,Mangaluru', 'Ananthapuri Express:Chennai,Tiruchirappalli,Madurai,Thiruvananthapuram', 'Rameswaram Express:Chennai,Tiruchirappalli,Rameswaram', 'Pamban line:Madurai,Rameswaram', 'Coimbatore Madurai line:Coimbatore,Madurai', 'Puducherry Express:Chennai,Puducherry,Tiruchirappalli', 'Tirumala Express:Visakhapatnam,Vijayawada,Tirupati', 'Sapthagiri Express:Chennai,Tirupati', 'Rayalaseema Express:Tirupati,Hyderabad']),
    ...ln('#3f7d3a', ['Arunachal line:Guwahati,Itanagar,Dibrugarh', 'Tripura line:Silchar,Agartala']),
    ...ln('#0b8a83', ['Andaman ship:Chennai,Port Blair,Kolkata', 'Andaman ship:Visakhapatnam,Port Blair', 'Lakshadweep ship:Kochi,Kavaratti'])] });

// Schengen: 29 countries. Liechtenstein's one railway stop sits on top of its neighbours at this scale, so 28 have a stop.
const europe = text => text.split(';').flatMap(g => { const [t, l] = g.split(':'); return l.split(',').map(n => { const [cc, x] = n.trim().split(/ (.*)/), c = town(cc, x); return c && { ...c, terrain: t.trim(), density: band(c.pop, [100000, 350000, 800000, 1600000]) }; }); }).filter(Boolean);
specs.push({ id: 'schengen', name: 'Schengen Europe', kind: '28 countries', size: '3,900 km tall', wide: true, center: [52, 10], box: [32, 70, -9.6, 28.6], start: 'Prague',
  terrain: { city: 'Capital city', coast: 'Coast', plain: 'Lowlands', mountain: 'Hills and mountains', forest: 'Northern forest' }, waterKey: 'coast', waterWord: 'a coast stop', radar: [400, 800, 1300],
  stations: europe('city:PT Lisbon,ES Madrid,FR Paris,BE Brussels,NL Amsterdam,LU Luxembourg,DE Berlin,DK Copenhagen,NO Oslo,SE Stockholm,FI Helsinki,EE Tallinn,LV Riga,LT Vilnius,PL Warsaw,CZ Prague,AT Vienna,HU Budapest,SI Ljubljana,HR Zagreb,IT Rome,MT Valletta,GR Athens,BG Sofia,RO Bucharest;coast:PT Porto,ES Bilbao,ES Barcelona,ES Valencia,ES Málaga,ES Palma,FR Brest,FR Bordeaux,FR Marseille,FR Nice,FR Ajaccio,DE Hamburg,DK Aarhus=Århus,DK Hirtshals,SE Gothenburg=Göteborg,NO Bergen,NO Stavanger,NO Trondheim,NO Bodø,FI Turku,PL Gdańsk,HR Split,IT Venice,IT Naples,IT Bari,IT Palermo,IT Cagliari,GR Patras=Pátra,GR Thessaloniki=Thessaloníki,GR Heraklion=Irákleion,BG Varna;plain:ES Santiago=Santiago de Compostela,ES Seville=Sevilla,ES Zaragoza,FR Toulouse,FR Lyon,FR Strasbourg,DE Cologne=Köln,DE Hanover=Hannover,DE Frankfurt=Frankfurt am Main,PL Poznań,PL Wrocław,PL Kraków,IT Milan,IT Bologna,RO Timișoara=Timişoara;mountain:CH Geneva=Genève,CH Zürich,DE Munich,AT Graz,SK Košice,RO Cluj=Cluj-Napoca;forest:SE Umeå,SE Östersund,SE Kiruna,NO Narvik,FI Tampere,FI Oulu,FI Rovaniemi').concat({ name: 'Seyðisfjörður', lat: 65.26, lon: -14.01, terrain: 'coast', density: 1 }),
  lines: [...ln('#b3202c', ['Eurostar:Paris,Brussels,Amsterdam', 'Eurostar:Brussels,Cologne', 'TGV Atlantique:Paris,Brest', 'TGV Atlantique:Paris,Bordeaux,Toulouse', 'TGV Méditerranée:Paris,Lyon,Marseille,Nice', 'TGV Est:Paris,Luxembourg', 'TGV Est:Paris,Strasbourg,Frankfurt', 'TGV Est:Strasbourg,Munich', 'TGV Rhin-Rhône:Strasbourg,Lyon', 'TGV Lyria:Paris,Zürich', 'TGV Lyria:Paris,Geneva', 'AVE:Madrid,Zaragoza,Barcelona,Marseille', 'AVE:Barcelona,Lyon', 'AVE:Madrid,Seville', 'AVE:Madrid,Málaga', 'AVE:Madrid,Valencia', 'AVE:Madrid,Santiago', 'Frecciarossa:Paris,Lyon,Milan,Bologna,Rome,Naples', 'Frecciarossa:Milan,Venice,Bologna', 'Frecciarossa:Rome,Bari,Bologna', 'ICE Rhine:Amsterdam,Cologne,Frankfurt,Munich', 'ICE Rhine:Brussels,Cologne', 'ICE Berlin:Cologne,Hanover,Berlin', 'ICE Berlin:Frankfurt,Berlin,Hamburg', 'ICE Berlin:Berlin,Munich', 'ICE Hamburg:Hamburg,Hanover,Frankfurt,Zürich', 'ICE Hamburg:Hanover,Munich', 'Railjet:Zürich,Vienna,Budapest', 'Railjet:Munich,Vienna', 'Railjet:Berlin,Prague,Vienna,Graz', 'Railjet:Vienna,Venice', 'Pendolino:Gdańsk,Warsaw,Kraków', 'X 2000:Stockholm,Copenhagen', 'X 2000:Stockholm,Gothenburg', 'Alfa Pendular:Porto,Lisbon']),
    ...ln('#1457b8', ['Euromed:Barcelona,Valencia', 'Alvia:Madrid,Bilbao', 'Alvia:Barcelona,Zaragoza,Bilbao', 'Alvia:Seville,Málaga', 'Basque line:Bilbao,Bordeaux', 'Celta:Porto,Santiago', 'Extremadura line:Lisbon,Madrid', 'Pyrenees line:Toulouse,Barcelona', 'Garonne line:Bordeaux,Toulouse,Marseille', 'Riviera line:Nice,Milan', 'EuroCity Alps:Geneva,Milan', 'EuroCity Alps:Frankfurt,Zürich,Milan', 'EuroCity Alps:Zürich,Munich', 'Léman line:Lyon,Geneva,Zürich', 'Luxembourg line:Brussels,Luxembourg,Strasbourg', 'Moselle line:Luxembourg,Cologne', 'EuroCity Brenner:Munich,Bologna', 'EuroCity Brenner:Munich,Venice', 'Amsterdam Berlin line:Amsterdam,Hanover,Berlin', 'Denmark line:Hamburg,Aarhus,Hirtshals', 'Denmark line:Aarhus,Copenhagen', 'Copenhagen Hamburg line:Copenhagen,Hamburg', 'Berlin Warsaw Express:Berlin,Poznań,Warsaw', 'Baltic Express:Gdańsk,Poznań,Wrocław,Prague', 'Wawel:Berlin,Wrocław,Kraków', 'Hungaria:Berlin,Prague,Budapest', 'Prague Munich line:Prague,Munich', 'Polonia:Warsaw,Vienna', 'Tatra line:Prague,Košice', 'Tatra line:Kraków,Košice', 'Hernád:Košice,Budapest', 'Emona:Vienna,Graz,Ljubljana', 'Slovenia line:Venice,Ljubljana,Zagreb', 'Slovenia line:Munich,Ljubljana', 'Adria:Budapest,Zagreb,Split', 'Transylvania line:Budapest,Cluj,Bucharest', 'Dacia:Budapest,Timișoara,Bucharest', 'Danube line:Bucharest,Sofia', 'Danube line:Bucharest,Varna', 'Black Sea line:Sofia,Varna', 'Balkan line:Sofia,Thessaloniki,Athens', 'Peloponnese line:Athens,Patras', 'Sicily Intercity:Naples,Palermo', 'Rail Baltica:Warsaw,Vilnius,Riga,Tallinn']),
    ...ln('#6a3d9a', ['Bergen line:Oslo,Bergen', 'Southern line:Oslo,Stavanger', 'Dovre line:Oslo,Trondheim', 'Nordland line:Trondheim,Bodø', 'Meråker line:Trondheim,Östersund', 'Oslo Gothenburg line:Oslo,Gothenburg,Copenhagen', 'Oslo Stockholm line:Oslo,Stockholm', 'Norrland line:Stockholm,Östersund', 'Norrland line:Stockholm,Umeå,Kiruna,Narvik', 'Inland line:Östersund,Kiruna', 'Finland Pendolino:Helsinki,Tampere,Oulu,Rovaniemi', 'Finland Pendolino:Helsinki,Turku', 'Turku Tampere line:Turku,Tampere']),
    ...ln('#0b8a83', ['Norröna:Hirtshals,Seyðisfjörður', 'Fjord ferry:Hirtshals,Stavanger,Bergen', 'Kattegat ferry:Hirtshals,Gothenburg', 'Oslo ferry:Oslo,Copenhagen', 'Baltic ferry:Stockholm,Turku', 'Baltic ferry:Stockholm,Helsinki', 'Baltic ferry:Stockholm,Tallinn', 'Baltic ferry:Helsinki,Tallinn', 'Gdańsk ferry:Gdańsk,Stockholm', 'Balearic ferry:Barcelona,Palma,Valencia', 'Corsica ferry:Nice,Ajaccio,Marseille', 'Tyrrhenian ferry:Barcelona,Rome,Cagliari,Palermo', 'Malta ferry:Palermo,Valletta', 'Adriatic ferry:Venice,Patras,Bari', 'Adriatic ferry:Split,Bari', 'Crete ferry:Athens,Heraklion'])] });

/* ---------- Geometry ---------- */
const rad = Math.PI / 180;
function projector(spec) { // azimuthal equidistant, so distances on the map are true to about 1%
  const [la0, lo0] = spec.center.map(v => v * rad), [s, n, w, e] = spec.box;
  const f = (lat, lon) => { const a = lat * rad, d = lon * rad - lo0, c = Math.acos(Math.min(1, Math.sin(la0) * Math.sin(a) + Math.cos(la0) * Math.cos(a) * Math.cos(d))), k = c ? c / Math.sin(c) : 1; return [6371 * k * Math.cos(a) * Math.sin(d), -6371 * k * (Math.cos(la0) * Math.sin(a) - Math.sin(la0) * Math.cos(a) * Math.cos(d))]; };
  const mid = (s + n) / 2, cs = [f(s, w), f(s, e), f(n, w), f(n, e), f(mid, w), f(mid, e)], sides = spec.wide ? cs : cs.slice(2), x0 = Math.min(...sides.map(c => c[0])), x1 = Math.max(...sides.map(c => c[0])), y0 = Math.min(...cs.map(c => c[1])), y1 = Math.max(...cs.map(c => c[1]));
  const k = 1000 / Math.max(x1 - x0, (y1 - y0) / 1.15);
  return { k, w: Math.round((x1 - x0) * k), h: Math.round((y1 - y0) * k), p: (lat, lon) => { const [x, y] = f(lat, lon); return [(x - x0) * k, (y - y0) * k]; } };
}
const rings = g => !g ? [] : g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
function thin(P, tol) { if (P.length < 3) return P; const keep = new Set([0, P.length - 1]), st = [[0, P.length - 1]]; if (Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < tol) { const m = P.length >> 1; keep.add(m); st.length = 0; st.push([0, m], [m, P.length - 1]); }
  while (st.length) { const [a, b] = st.pop(); let best = 0, bi = 0; const [ax, ay] = P[a], [bx, by] = P[b], L = Math.hypot(bx - ax, by - ay) || 1e-9; for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - P[i][1]) - (ax - P[i][0]) * (by - ay)) / L; if (d > best) { best = d; bi = i; } } if (best > tol) { keep.add(bi); st.push([a, bi], [bi, b]); } }
  return P.filter((_, i) => keep.has(i)); }
const area = R => Math.abs(R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const clip = (R, P, m) => { for (const [ax, lim, sg] of [[0, -m, 1], [0, P.w + m, -1], [1, -m, 1], [1, P.h + m, -1]]) { const o = []; for (let i = 0; i < R.length; i++) { const a = R[(i || R.length) - 1], b = R[i], ia = (a[ax] - lim) * sg >= 0, ib = (b[ax] - lim) * sg >= 0; if (ia !== ib) { const t = (lim - a[ax]) / (b[ax] - a[ax]); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (ib) o.push(b); } R = o; } return R; };
const near = (R, m, P) => R.some(p => p[0] > -m && p[0] < P.w + m && p[1] > -m && p[1] < P.h + m);
const toPath = (R, close = true) => R.map(r => 'M' + r.map(p => p.map(v => +v.toFixed(1)).join(' ')).join('L') + (close ? 'Z' : '')).join('');
const cache = {}, load = f => cache[f] ||= J(f);
function polys(feats, P, tol = 0.8, min = 12) { return feats.flatMap(f => rings(f.geometry)).map(r => r.map(([lon, lat]) => P.p(lat, lon))).filter(r => r.length > 3 && near(r, 620, P)).map(r => clip(r, P, 620)).filter(r => r.length > 2).map(r => thin(r, tol)).filter(r => r.length > 2 && area(r) > min); }
const inside = (R, x, y) => { let c = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

const out = [];
for (const s of specs) {
  const P = projector(s), m = { id: s.id, name: s.name, kind: s.kind, size: s.size, width: P.w, height: P.h, perKm: +P.k.toFixed(4), start: s.start, terrain: s.terrain, waterKey: s.waterKey || 'water', waterWord: s.waterWord, radar: s.radar };
  const st = s.stations.map(x => ({ ...x, xy: P.p(x.lat, x.lon) })), ix = n => { const i = st.findIndex(x => x.name === n); if (i < 0) throw Error(s.id + ' unknown stop ' + n); return i; };
  m.stations = st.map(x => [x.name, +x.xy[0].toFixed(1), +x.xy[1].toFixed(1), x.terrain, x.density]);
  m.lines = s.lines.map(l => ({ name: l.name, color: l.color, links: l.pairs ? l.pairs.map(p => p.map(ix)) : l.stops.slice(1).map((b, i) => [ix(l.stops[i]), ix(b)]) }));
  let land = null;
  const NE = load('ne_10m_admin_0_countries.json').features;
  if (s.id === 'newyork') { land = polys(load('nyc.json').features, P, 0.9, 25); m.land = toPath(land); m.around = toPath(polys(NE.filter(f => f.properties.ADM0_A3 === 'USA'), P, 0.6, 5)); }
  if (s.id === 'switzerland') { const ch = polys(NE.filter(f => f.properties.ADM0_A3 === 'CHE'), P); m.land = toPath(ch); m.around = 'M-1500-1500H3000V3000H-1500Z';
    m.lakes = toPath([...polys(load('ne_10m_lakes.json').features, P, 0.5, 20), ...polys(load('lakes_eu.json').features, P, 0.5, 20)]); }
  if (s.id === 'japan') { land = polys(NE.filter(f => f.properties.ADM0_A3 === 'JPN'), P, 0.8, 14); m.land = toPath(land); m.around = toPath(polys(NE.filter(f => ['KOR', 'PRK', 'RUS', 'CHN'].includes(f.properties.ADM0_A3)), P)); m.lakes = toPath(polys(load('ne_10m_lakes.json').features, P, 0.5, 6)); }
  if (s.id === 'india') { // Natural Earth's version of the outline as drawn in India
    const IN = load('ne_ind.json').features, home = f => f.properties.ADM0_A3 === 'IND';
    m.land = toPath(polys(IN.filter(home), P, 1.1, 1.5)); m.around = toPath(polys(IN.filter(f => !home(f)), P, 2, 60));
  }
  if (s.id === 'schengen') {
    const A3 = 'AUT BEL BGR HRV CZE DNK EST FIN FRA DEU GRC HUN ISL ITA LVA LIE LTU LUX MLT NLD NOR POL PRT ROU SVK SVN ESP SWE CHE ALD'.split(' '), home = f => A3.includes(f.properties.ADM0_A3);
    m.land = toPath(polys(NE.filter(home), P, 1.2, 9)); m.around = toPath(polys(NE.filter(f => !home(f)), P, 2, 60)); m.lakes = toPath(polys(load('ne_10m_lakes.json').features, P, 1.2, 40));
  }
  if (s.id === 'london') {
    land = polys(load('lonb.json').features, P, 0.5, 10); m.land = toPath(land); m.around = ''; // the gap between the boroughs is the Thames
  }
  const D = (a, b) => Math.hypot(st[a].xy[0] - st[b].xy[0], st[a].xy[1] - st[b].xy[1]);
  const tight = []; for (let a = 0; a < st.length; a++) for (let b = a + 1; b < st.length; b++) if (D(a, b) < 36) tight.push(st[a].name + '~' + st[b].name + ' ' + D(a, b).toFixed(0));
  const off = st.filter(x => x.xy[0] < 15 || x.xy[1] < 15 || x.xy[0] > P.w - 15 || x.xy[1] > P.h - 15).map(x => x.name);
  console.log(s.id, P.w + 'x' + P.h, P.k.toFixed(2) + ' px/km', st.length, 'stops', 'tight:', tight.join(', '), 'off:', off.join(','));
  out.push(m);
}
fs.writeFileSync(path.join(__dirname, '../src/maps.js'), '// Generated by tools/build-maps.cjs. Edit that file, not this one.\nconst MAPS = [\n' + out.map(m => JSON.stringify(m)).join(',\n') + '\n];\nif (typeof module !== \'undefined\') module.exports = { MAPS };\n');
console.log('maps.js', fs.statSync(path.join(__dirname, '../src/maps.js')).size);
