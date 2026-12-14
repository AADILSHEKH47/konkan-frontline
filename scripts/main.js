import { GameScene } from '../scenes/gameScene.js';
import { gameState, requestLandscapeFullscreen } from './gameState.js';
import { HudUI } from '../ui/hud.js';
import { ScreensUI } from '../ui/screens.js';

const forceLandscapeBtn = document.getElementById('btn-force-landscape');
if (forceLandscapeBtn) {
  forceLandscapeBtn.addEventListener('click', () => {
    requestLandscapeFullscreen();
  });
}

const container = document.getElementById('game-container');
const hudRoot = document.getElementById('hud-root');
const screenRoot = document.getElementById('screen-root');

let hudUI = null;

const gameScene = new GameScene(container, {
  onHitTarget: (killed) => hudUI?.triggerHitMarker(killed),
  onFirePing: (x, z, isPlayer) => hudUI?.addFirePing(x, z, isPlayer),
  onDamaged: () => hudUI?.triggerDamageFlash()
});

hudUI = new HudUI(hudRoot, gameScene);
const screensUI = new ScreensUI(screenRoot, gameScene);

function syncVisibility() {
  const isPlaying = gameState.screen === 'PLAYING';
  hudRoot.classList.toggle('hidden', !isPlaying);
  screensUI.render();
}

gameState.subscribe((_, event) => {
  if (event === 'screen') {
    syncVisibility();
  } else if (event === 'online') {
    if (gameState.screen === 'LOBBY') screensUI.render();
  } else if (event === 'hud') {
    hudUI.refreshHud();
  } else if (event === 'killfeed') {
    hudUI.refreshKillFeed();
  } else if (event === 'player_died') {
    gameScene.endMatch(false);
  } else if (event === 'match_won') {
    gameScene.endMatch(true);
  }
});

// Drive HUD minimap + compass + smooth healing/FPS updates
function hudLoop() {
  requestAnimationFrame(hudLoop);
  hudUI.updateFrame(1 / 60);
}
hudLoop();

syncVisibility();
