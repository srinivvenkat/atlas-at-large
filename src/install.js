// Being an installed app: the Install button, opening offline, updates, and the phone's Back button.
{
const $ = s => document.querySelector(s), home = () => !$('#setup').hidden;
let offer = null, stale = false;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('#install').hidden = false; });
addEventListener('appinstalled', () => { offer = null; $('#install').hidden = true; });
$('#install').onclick = () => { $('#install').hidden = true; offer?.prompt(); offer = null; };

// A new version loads the next time the start screen is showing, never during a game.
const refresh = () => { if (stale && home() && !document.querySelector('dialog[open]')) location.reload(); };
if ('serviceWorker' in navigator && isSecureContext) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); })).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) { stale = true; refresh(); } });
}

// Away from the start screen there is one extra step in the history, so Back is answered here instead of closing the app.
const guard = () => { if (!home() && !history.state?.inside) history.pushState({ inside: true }, ''); };
new MutationObserver(() => { if (home()) { if (history.state?.inside) history.back(); refresh(); } else guard(); }).observe($('#setup'), { attributes: true, attributeFilter: ['hidden'] });
$('#rules').addEventListener('close', refresh);
addEventListener('popstate', () => { if (!history.state?.inside && !home()) { atlasBack(); guard(); } });
guard();
}
