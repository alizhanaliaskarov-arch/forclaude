import './styles/fonts.css';
import './styles/main.css';
import { Game } from './core/Game.js';

// some hosts wrap the page in their own <html>; without this the font picks its Bulgarian letter shapes
document.documentElement.lang = 'ru';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function showFatal(text) {
  const el = document.getElementById('fatal');
  el.hidden = false;
  el.textContent = text;
  document.getElementById('loading')?.remove();
}

if (!webglAvailable()) {
  showFatal('Ваш браузер не поддерживает WebGL, поэтому 3D-сцену показать нельзя.');
} else {
  try {
    const game = new Game(document.getElementById('scene'));
    window.__game = game; // for debugging and automated checks
    game.load().then(
      () => game.start(),
      (err) => {
        console.error(err);
        showFatal('Не удалось загрузить машину или физику. Проверьте интернет и обновите страницу.');
      },
    );
  } catch (err) {
    console.error(err);
    showFatal('Не удалось запустить сцену: ' + (err && err.message ? err.message : err));
  }
}
