// Service worker registration and the install button (Android) / install hint (iPhone).
export async function registerServiceWorker(loc = location, nav = navigator) {
  if (!('serviceWorker' in nav)) return false;
  const local = loc.hostname === 'localhost' || loc.hostname === '127.0.0.1';
  if (local && !new URLSearchParams(loc.search).has('sw')) return false;
  try {
    await nav.serviceWorker.register('./sw.js', { scope: './' });
    return true;
  } catch {
    return false;
  }
}

export function isInstalled() {
  return (
    matchMedia('(display-mode: fullscreen)').matches ||
    matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone === true
  );
}

// How to install the game on this device and browser: { kind, steps, button } (button: the browser can install it
// with one tap through our INSTALAR button).
export function installGuide(ua, canPrompt) {
  const ios = /iphone|ipad|ipod/i.test(ua);
  if (ios) {
    const safari = !/crios|fxios|edgios|opios/i.test(ua);
    return {
      kind: 'ios', button: false,
      steps: [
        ...(safari ? [] : ['Abra este jogo no Safari (no iPhone, só o Safari instala apps da web).']),
        'Toque no botão Compartilhar (o quadrado com a setinha para cima, embaixo da tela).',
        'Role a lista e toque em "Adicionar à Tela de Início".',
        'Toque em "Adicionar". O ícone do Batalhão Peteco aparece na tela inicial.',
      ],
    };
  }
  if (/android/i.test(ua)) {
    return {
      kind: 'android', button: canPrompt,
      steps: canPrompt
        ? ['Toque em INSTALAR aqui embaixo e confirme.', 'O ícone do Batalhão Peteco aparece na tela inicial, como um app.']
        : ['Abra o menu do navegador (os três pontinhos no canto).', 'Toque em "Instalar app" ou "Adicionar à tela inicial".', 'Confirme. O ícone do Batalhão Peteco aparece na tela inicial.'],
    };
  }
  return {
    kind: 'desktop', button: canPrompt,
    steps: canPrompt
      ? ['Clique em INSTALAR aqui embaixo e confirme.']
      : ['Clique no ícone de instalar na barra de endereço (um monitor com uma setinha), ou no menu do navegador em "Instalar Batalhão Peteco".'],
  };
}

const SEEN_KEY = 'esquadrao-z/install-hint';

// The "download it as an app" notice: opened by the menu button, and once on its own for players who have not
// installed the game.
export function setupInstall(doc = document) {
  const box = doc.getElementById('install-box');
  const menuButton = doc.getElementById('btn-install');
  let deferred = null;
  const installed = isInstalled();
  const render = () => {
    const guide = installGuide(navigator.userAgent, !!deferred);
    doc.getElementById('install-steps').replaceChildren(...guide.steps.map((t) => { const li = doc.createElement('li'); li.textContent = t; return li; }));
    doc.getElementById('install-now').hidden = !guide.button;
  };
  const api = {
    open() { if (installed) return; render(); box.hidden = false; },
    close() { box.hidden = true; try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* ignore */ } },
    // Shows the notice once, the first time the menu appears for someone who has not installed the game.
    maybeShow() {
      let seen = false;
      try { seen = !!localStorage.getItem(SEEN_KEY); } catch { /* ignore */ }
      if (!installed && !seen) api.open();
    },
    async install() {
      if (!deferred) return;
      deferred.prompt();
      try { await deferred.userChoice; } catch { /* ignore */ }
      deferred = null;
      api.close();
    },
  };
  if (installed) return api;
  menuButton.hidden = false;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (!box.hidden) render();
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    menuButton.hidden = true;
    box.hidden = true;
  });
  return api;
}
