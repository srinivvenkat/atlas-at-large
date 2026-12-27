// node build.cjs : packs src/ into one page, for every place it runs.
//   atlas-at-large.html   opens on its own in a browser
//   docs/index.html          the web version, served by GitHub Pages
//   android/.../index.html  the app's copy
// game.json holds the name, the Android id and the web address (https://name.github.io/repo/) that the app's invite links use.
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), src = f => fs.readFileSync(at('src/' + f), 'utf8');
const { name, web } = JSON.parse(fs.readFileSync(at('game.json'), 'utf8'));
if (web && !/^https:\/\/[\w./-]+\/$/.test(web)) throw Error('web in game.json should look like https://example.com/game/ (with the last slash)');
const js = [fs.readFileSync(at('vendor/peerjs.min.js'), 'utf8').replace(/\/\/# sourceMappingURL.*/, ''), ...['maps.js', 'engine.js', 'room.js', 'mapview.js', 'net.js', 'game.js'].map(src)].join('\n').replace('/*WEB*/', () => web).replace(/<\/script/g, '<\\/script');
const page = src('page.html').replace('/*STYLE*/', () => src('style.css')).replace('/*SCRIPT*/', () => js).replaceAll('Atlas at Large', name.replace(/[&<>'"`$\\]/g, ''));
for (const f of ['atlas-at-large.html', 'docs/index.html', 'android/app/src/main/assets/index.html']) { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), page); }
