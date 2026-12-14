import {
  CHARACTERS,
  PROTOTYPE_BOT_COUNT,
  SCOPE_PRESETS,
  WEAPON_SCOPES,
  WEAPONS
} from './constants.js';

function loadSavedName() {
  try {
    const saved = localStorage.getItem('kf_player_name');
    if (saved && saved.trim()) return saved.trim().slice(0, 16);
  } catch {}
  return `Soldier-${Math.floor(100 + Math.random() * 900)}`;
}

function loadSavedQuality() {
  try {
    const q = localStorage.getItem('kf_quality');
    if (q === 'lite' || q === 'balanced' || q === 'high') return q;
  } catch {}
  const isTouch =
    typeof window !== 'undefined' &&
    (('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth < 960);
  return isTouch ? 'lite' : 'balanced';
}

export async function requestLandscapeFullscreen() {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      await el.requestFullscreen();
    }
    if (screen.orientation && screen.orientation.lock) {
      await screen.orientation.lock('landscape').catch(() => {});
    }
  } catch {}
}

/**
 * Central state & event bus for KONKAN FRONTLINE.
 */
class GameState {
  constructor() {
    this.listeners = new Set();
    this.screen = 'LOBBY'; // LOBBY | MATCHMAKING | PLAYING | RESULTS
    this.settingsOpen = false;
    this.mode = 'SOLO'; // SOLO | ONLINE

    this.settings = {
      sensitivity: 1.0,
      autoFire: false,
      autoPickup: true,
      soundEnabled: true,
      quality: loadSavedQuality(), // lite | balanced | high
      showFps: true,
      playerName: loadSavedName()
    };

    this.online = {
      connected: false,
      connecting: false,
      status: 'Offline',
      error: '',
      myId: null,
      roomCode: '',
      isHost: false,
      fillBots: true,
      players: [], // { id, name, charId, isHost }
      pingMs: 0
    };

    this.selectedCharacterId = CHARACTERS[0].id; // Veer
    this.fps = 60;
    this.resetMatchStats();
  }

  resetMatchStats() {
    this.stance = 'stand'; // stand | crouch | prone
    this.scoped = false;
    this.scopeIds = {
      vayu: '2x',
      bijli: '1x',
      gada: '1x',
      trishul: '6x',
      chakra: '1x'
    };

    this.reloading = false;
    this.reloadProgress = 0;

    // Medical consumables & throwables & Free Fire Gloo/EP
    this.hp = 100;
    this.maxHp = 100;
    this.ep = 30;
    this.maxEp = 100;
    this.armor = 50;
    this.maxArmor = 100;
    this.medkits = 2;
    this.bandages = 3;
    this.armorPlates = 1;
    this.grenades = 2;
    this.glooWalls = 2;
    this.parachuting = false;
    this.spawnSafeTimer = 0;
    this.airdropPos = null; // { x, z }
    this.healing = null; // { id, name, duration, remaining, progress }

    // Movement & combat feel
    this.sprinting = false;
    this.crosshairBloom = 0;
    this.killStreak = 0;
    this.lastKillTime = 0;
    this.banner = null; // { title, sub, color, ttl }

    // Shrinking Battle Royale Safe Zone
    this.zone = {
      centerX: 60,
      centerZ: -60,
      radius: 380,
      targetRadius: 240,
      phase: 1,
      timer: 22,
      shrinking: false,
      outside: false
    };

    // Active character ability state
    this.abilityCooldown = 0;
    this.abilityActiveTimer = 0;
    this.radarRevealTimer = 0;
    this.shieldActiveTimer = 0;
    this.surgeActiveTimer = 0;

    // Prototype starting loadout (AR + Sniper + Pistol to test all archetypes)
    this.weapons = [
      { id: 'vayu', ammo: WEAPONS.vayu.magSize, reserve: 150 },
      { id: 'trishul', ammo: WEAPONS.trishul.magSize, reserve: 25 },
      { id: 'chakra', ammo: WEAPONS.chakra.magSize, reserve: 60 }
    ];
    this.activeWeaponIdx = 0;

    this.kills = 0;
    this.damageDealt = 0;
    this.aliveCount = PROTOTYPE_BOT_COUNT + 1;
    this.totalPlayers = PROTOTYPE_BOT_COUNT + 1;
    this.matchTime = 0;
    this.victory = false;
    this.placement = this.totalPlayers;
    this.currentZoneName = 'Central Bridge';
    this.currentGrid = 'E4';
    this.killFeed = [];
    this.pickupPrompt = '';
  }

  get activeWeaponSlot() {
    return this.weapons[this.activeWeaponIdx];
  }

  get activeWeaponDef() {
    return WEAPONS[this.activeWeaponSlot.id];
  }

  get activeScopePreset() {
    const wId = this.activeWeaponSlot.id;
    const allowed = WEAPON_SCOPES[wId] || ['1x'];
    let scopeId = this.scopeIds[wId] || allowed[0];
    if (!allowed.includes(scopeId)) scopeId = allowed[0];
    return SCOPE_PRESETS[scopeId] || SCOPE_PRESETS['1x'];
  }

  cycleScope(dir = 1) {
    const wId = this.activeWeaponSlot.id;
    const allowed = WEAPON_SCOPES[wId] || ['1x'];
    if (allowed.length <= 1) return this.activeScopePreset;
    const cur = this.scopeIds[wId] || allowed[0];
    const idx = allowed.indexOf(cur);
    const nextIdx = (idx + dir + allowed.length) % allowed.length;
    this.scopeIds[wId] = allowed[nextIdx];
    this.emit('hud');
    return this.activeScopePreset;
  }

  get selectedCharacter() {
    return CHARACTERS.find((c) => c.id === this.selectedCharacterId) || CHARACTERS[0];
  }

  savePlayerName(name) {
    const clean = (name || '').trim().slice(0, 16) || 'Soldier';
    this.settings.playerName = clean;
    try {
      localStorage.setItem('kf_player_name', clean);
    } catch {}
  }

  saveQuality(q) {
    this.settings.quality = q;
    try {
      localStorage.setItem('kf_quality', q);
    } catch {}
    this.emit('quality');
  }

  addKillFeed(killer, victim, weaponName, isPlayerInvolved = false) {
    this.killFeed.unshift({
      id: Date.now() + Math.random(),
      killer,
      victim,
      weaponName,
      isPlayerInvolved
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
    this.emit('killfeed');
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event = 'update') {
    for (const fn of this.listeners) {
      fn(this, event);
    }
  }
}

export const gameState = new GameState();
