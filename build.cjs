// node build.cjs : packs src/ into the files GitHub Pages serves from the top folder of the repository.
// node build.cjs <folder> : the same, into that folder. The publishing workflow does this.
// The game is one page, plus what a browser needs to install it as an app: a manifest, icons and a service worker (sw.js).
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), src = f => fs.readFileSync(at('src/' + f), 'utf8');
const { name, version } = JSON.parse(fs.readFileSync(at('game.json'), 'utf8')), safe = name.replace(/[&<>'"`$\\]/g, '');
const js = [fs.readFileSync(at('vendor/peerjs.min.js'), 'utf8').replace(/\/\/# sourceMappingURL.*/, ''), ...['maps.js', 'engine.js', 'room.js', 'mapview.js', 'net.js', 'game.js', 'install.js'].map(src)].join('\n').replace(/<\/script/g, '<\\/script');
const page = src('page.html').replace('/*STYLE*/', () => src('style.css')).replace('/*SCRIPT*/', () => js).replace('/*VERSION*/', version).replaceAll('Atlas at Large', safe);
const icon = (file, size, purpose) => ({ src: file, sizes: `${size}x${size}`, type: 'image/png', purpose });
const manifest = JSON.stringify({
  id: './', name, short_name: name, description: 'Hide on a real transit map, or hunt the hider down with questions.', lang: 'en',
  start_url: './', scope: './', display: 'standalone', background_color: '#86c1c4', theme_color: '#86c1c4', categories: ['games'],
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable.png', 512, 'maskable')],
  launch_handler: { client_mode: 'navigate-existing' }
}, null, 2) + '\n';
const icons = ['icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'].map(f => [f, fs.readFileSync(at('src/web/' + f))]);
const sum = require('crypto').createHash('sha256'); for (const x of [page, manifest, src('web/sw.js'), ...icons.map(i => i[1])]) sum.update(x);
const out = [['index.html', page], ['manifest.webmanifest', manifest], ['sw.js', src('web/sw.js').replaceAll('/*BUILD*/', sum.digest('hex').slice(0, 12))], ['.nojekyll', ''], ...icons];
const to = path.resolve(process.argv[2] || __dirname); fs.mkdirSync(to, { recursive: true }); for (const [f, data] of out) fs.writeFileSync(path.join(to, f), data);
