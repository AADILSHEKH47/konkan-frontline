/**
 * KONKAN FRONTLINE — Core Game Constants & Definitions
 * Original IP, characters, weapons, and 8x8 tactical map layout.
 */

export const GAME_TITLE = 'KONKAN FRONTLINE';
export const GAME_SUBTITLE = 'COASTAL TACTICAL ROYALE • ONLINE v0.2';

// Playable prototype scale: 960m x 960m representing the 8x8 km Konkan grid (A1–H8)
// 1 grid cell = 120m x 120m, 1 world unit = 1 meter.
export const MAP_SIZE = 960;
export const MAP_HALF = MAP_SIZE / 2; // 480
export const GRID_COUNT = 8;
export const CELL_SIZE = MAP_SIZE / GRID_COUNT; // 120
export const ROAD_WIDTH = 8; // 8m wide main roads
export const WATER_LEVEL = -0.6;

export const PROTOTYPE_BOT_COUNT = 10;
export const FULL_MATCH_PLAYERS = 50;

export const GRID_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const GRID_ROWS = ['1', '2', '3', '4', '5', '6', '7', '8'];

/**
 * Convert grid coordinate like 'E4' to world { x, z } center.
 */
export function gridToWorld(colLetter, rowNum) {
  const colIdx = GRID_COLS.indexOf(colLetter.toUpperCase());
  const rowIdx = rowNum - 1;
  return {
    x: -MAP_HALF + (colIdx + 0.5) * CELL_SIZE,
    z: -MAP_HALF + (rowIdx + 0.5) * CELL_SIZE
  };
}

/**
 * Convert world { x, z } to grid coordinate label like 'E4'.
 */
export function worldToGrid(x, z) {
  const colIdx = Math.max(0, Math.min(7, Math.floor((x + MAP_HALF) / CELL_SIZE)));
  const rowIdx = Math.max(0, Math.min(7, Math.floor((z + MAP_HALF) / CELL_SIZE)));
  return `${GRID_COLS[colIdx]}${GRID_ROWS[rowIdx]}`;
}

/**
 * 8 Original Konkan Frontline Map Zones
 */
export const MAP_ZONES = [
  {
    id: 'port_city',
    name: 'Port City',
    gridLabel: 'G1-H3',
    lootTier: 'HIGH',
    biome: 'urban',
    center: { x: 300, z: -300 }, // G2/H2 area
    radius: 130,
    color: '#4e7ea8',
    description: 'High-rise coastal shipping district with tall buildings and dockside cranes.'
  },
  {
    id: 'airfield',
    name: 'Airfield',
    gridLabel: 'H4-H6, G6',
    lootTier: 'VERY HIGH',
    biome: 'urban',
    center: { x: 380, z: 120 }, // H5 area
    radius: 135,
    color: '#d9822b',
    description: 'Main drop hotspot with twin runways, hangars, and radar tower.'
  },
  {
    id: 'industrial_plant',
    name: 'Industrial Plant',
    gridLabel: 'E5-E6, F5',
    lootTier: 'HIGH',
    biome: 'urban',
    center: { x: 100, z: 100 }, // E5/F5 area
    radius: 105,
    color: '#b07a3d',
    description: 'Heavy refinery tanks, gantry crane, and steel catwalks.'
  },
  {
    id: 'mountain_base',
    name: 'Mountain Base',
    gridLabel: 'C7',
    lootTier: 'HIGH',
    biome: 'mountain',
    center: { x: -180, z: 300 }, // C7
    radius: 85,
    color: '#7e766b',
    description: 'Elevated fortified ridge with reinforced bunker and helipad.'
  },
  {
    id: 'jungle_ruins',
    name: 'Jungle Ruins',
    gridLabel: 'B6-B7',
    lootTier: 'MEDIUM',
    biome: 'jungle',
    center: { x: -300, z: 240 }, // B6-B7
    radius: 105,
    color: '#3f7d46',
    description: 'Overgrown ancient stone courtyards tailored for close-quarters combat.'
  },
  {
    id: 'fishing_village',
    name: 'Fishing Village',
    gridLabel: 'D1-D2, E2',
    lootTier: 'LOW',
    biome: 'coastal',
    center: { x: -30, z: -340 }, // D1-D2/E2
    radius: 95,
    color: '#489d8b',
    description: 'Wooden stilt huts along the northern bay for quick early loot.'
  },
  {
    id: 'central_bridge',
    name: 'Central Bridge',
    gridLabel: 'E4',
    lootTier: 'TACTICAL',
    biome: 'bridge',
    center: { x: 60, z: -60 }, // E4
    radius: 75,
    color: '#d14f45',
    description: 'Strategic river crossing choke point and final safe-zone centerpiece.'
  },
  {
    id: 'desert_outpost',
    name: 'Desert Outpost',
    gridLabel: 'A3-A4, B1-B2',
    lootTier: 'MEDIUM',
    biome: 'desert',
    center: { x: -360, z: -180 }, // A3/B2 corridor
    radius: 130,
    color: '#c9a255',
    description: 'Sun-baked arid compounds and open dunes built for vehicle skirmishes.'
  }
];

/**
 * 6 Main Roads (8m wide) connecting all 8 zones across the Konkan Frontline map
 */
export const MAIN_ROADS = [
  // Road 1: North Coastal Highway (Desert Outpost B1 -> Fishing Village D1/E2 -> Port City G1/H2)
  {
    name: 'North Coastal Highway',
    points: [
      { x: -340, z: -340 },
      { x: -160, z: -340 },
      { x: -30, z: -340 },
      { x: 140, z: -340 },
      { x: 300, z: -300 }
    ]
  },
  // Road 2: Eastern Express (Port City H3 -> Airfield H5)
  {
    name: 'Eastern Express',
    points: [
      { x: 300, z: -300 },
      { x: 380, z: -140 },
      { x: 380, z: 120 }
    ]
  },
  // Road 3: Central Spine (Fishing Village E2 -> Central Bridge E4 -> Industrial Plant E5 -> South Junction)
  {
    name: 'Central Spine',
    points: [
      { x: 60, z: -320 },
      { x: 60, z: -160 },
      { x: 60, z: -60 },
      { x: 60, z: 40 },
      { x: 100, z: 100 }
    ]
  },
  // Road 4: Industrial-Airfield Link (Industrial Plant F5 -> Airfield G6/H5)
  {
    name: 'Airfield Connector',
    points: [
      { x: 100, z: 100 },
      { x: 240, z: 150 },
      { x: 380, z: 120 }
    ]
  },
  // Road 5: Western Frontier (Desert Outpost B2 -> A3-A4 -> Jungle Ruins B6 -> Mountain Base C7)
  {
    name: 'Western Frontier Road',
    points: [
      { x: -340, z: -340 },
      { x: -380, z: -140 },
      { x: -340, z: 60 },
      { x: -300, z: 240 },
      { x: -180, z: 300 }
    ]
  },
  // Road 6: Southern Ridge Pass (Mountain Base C7 -> Industrial Plant E6 -> Central Bridge link)
  {
    name: 'Southern Ridge Pass',
    points: [
      { x: -180, z: 300 },
      { x: -40, z: 240 },
      { x: 100, z: 100 }
    ]
  }
];

/**
 * 5 Original Weapons
 */
export const WEAPONS = {
  vayu: {
    id: 'vayu',
    name: 'Vayu',
    category: 'Assault Rifle',
    damage: 30,
    magSize: 30,
    fireRate: 0.11, // seconds between shots (~545 RPM)
    reloadTime: 1.7,
    range: 180,
    spread: 0.018,
    adsSpread: 0.006,
    adsFov: 48,
    automatic: true,
    pellets: 1,
    color: 0x3b444f,
    accent: 0xe68a2e
  },
  bijli: {
    id: 'bijli',
    name: 'Bijli',
    category: 'SMG',
    damage: 18,
    magSize: 40,
    fireRate: 0.075, // very fast fire
    reloadTime: 1.4,
    range: 110,
    spread: 0.03,
    adsSpread: 0.012,
    adsFov: 52,
    automatic: true,
    pellets: 1,
    color: 0x2c363f,
    accent: 0x3ad1d9
  },
  gada: {
    id: 'gada',
    name: 'Gada',
    category: 'Shotgun',
    damage: 80, // total close-range burst (8 pellets x 10 dmg)
    magSize: 6,
    fireRate: 0.72,
    reloadTime: 2.0,
    range: 42,
    spread: 0.075,
    adsSpread: 0.045,
    adsFov: 55,
    automatic: false,
    pellets: 8,
    color: 0x4b382a,
    accent: 0xd94e34
  },
  trishul: {
    id: 'trishul',
    name: 'Trishul',
    category: 'Sniper',
    damage: 120,
    magSize: 5,
    fireRate: 1.15,
    reloadTime: 2.3,
    range: 340,
    spread: 0.025,
    adsSpread: 0.001,
    adsFov: 24,
    automatic: false,
    pellets: 1,
    color: 0x2f3b2e,
    accent: 0x9fd356
  },
  chakra: {
    id: 'chakra',
    name: 'Chakra',
    category: 'Pistol',
    damage: 25,
    magSize: 15,
    fireRate: 0.22,
    reloadTime: 1.2,
    range: 85,
    spread: 0.022,
    adsSpread: 0.009,
    adsFov: 54,
    automatic: false,
    pellets: 1,
    color: 0x555c63,
    accent: 0xf2c14e
  }
};

/**
 * Scope magnification options (FOV & reticle style)
 */
export const SCOPE_PRESETS = {
  '1x': { id: '1x', label: '1.5X', fov: 50, sensMult: 0.72, sniperLens: false },
  '2x': { id: '2x', label: '2X', fov: 40, sensMult: 0.56, sniperLens: false },
  '4x': { id: '4x', label: '4X', fov: 28, sensMult: 0.42, sniperLens: true },
  '6x': { id: '6x', label: '6X', fov: 20, sensMult: 0.30, sniperLens: true },
  '8x': { id: '8x', label: '8X', fov: 14, sensMult: 0.22, sniperLens: true }
};

export const WEAPON_SCOPES = {
  vayu: ['1x', '2x', '4x'],
  bijli: ['1x', '2x'],
  gada: ['1x'],
  trishul: ['4x', '6x', '8x'],
  chakra: ['1x', '2x']
};

/**
 * Medical & Armor consumables
 */
export const MEDICAL_ITEMS = {
  medkit: {
    id: 'medkit',
    name: 'Medkit',
    healHp: 60,
    healArmor: 0,
    duration: 2.2,
    color: 0x48c774
  },
  bandage: {
    id: 'bandage',
    name: 'Bandage',
    healHp: 22,
    healArmor: 0,
    duration: 1.1,
    color: 0xa8f5d2
  },
  armorPlate: {
    id: 'armorPlate',
    name: 'Armor Plate',
    healHp: 0,
    healArmor: 45,
    duration: 1.6,
    color: 0x38bdf8
  }
};

/**
 * 4 Original Characters (abilities ready for Lobby showcase & Step 5 integration)
 */
export const CHARACTERS = [
  {
    id: 'veer',
    name: 'Veer',
    title: 'Coastal Striker',
    abilityName: 'Tactical Surge',
    abilityDesc: 'Dash forward quickly to close gaps or evade fire.',
    cooldown: 25,
    primaryColor: 0xd96b27,
    secondaryColor: 0x222c36,
    visorColor: 0x48e5ff
  },
  {
    id: 'mira',
    name: 'Mira',
    title: 'Field Medic',
    abilityName: 'Pulse Mend',
    abilityDesc: 'Heal 30 HP instantly during intense firefights.',
    cooldown: 40,
    primaryColor: 0x2a9d8f,
    secondaryColor: 0x1d2d35,
    visorColor: 0xa8f5d2
  },
  {
    id: 'arjun',
    name: 'Arjun',
    title: 'Jungle Tracker',
    abilityName: 'Trackers Eye',
    abilityDesc: 'Reveal enemy footprints across terrain for 5s.',
    cooldown: 50,
    primaryColor: 0x588157,
    secondaryColor: 0x283618,
    visorColor: 0xffd166
  },
  {
    id: 'tara',
    name: 'Tara',
    title: 'Vanguard Engineer',
    abilityName: 'Aegis Barrier',
    abilityDesc: 'Deploy a portable ballistic shield wall for 8s.',
    cooldown: 45,
    primaryColor: 0x457b9d,
    secondaryColor: 0x1d3557,
    visorColor: 0xf77f00
  }
];
