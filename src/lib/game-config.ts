export const GAME_CONFIG = {
  playerSpeed: 4.8,
  playerRunSpeed: 7.2,
  acceleration: 18,
  turnSpeed: 12,
  cameraDistance: 7.5,
  cameraHeight: 1.3,
  minZoom: 4.5,
  maxZoom: 11,
} as const;

export const OFFICE = {
  width: 40,
  depth: 30,
  height: 10,
  frontZ: 0,
  backZ: -30,
  halfWidth: 20,
  entranceWidth: 10,
  walkwayWidth: 8,
  sidePassage: { minZ: -19, maxZ: -11 },
  spawn: [0, 0, 14] as [number, number, number],
  groundSize: 150,
  colors: {
    steel: "#303845",
    sign: "#202938",
    wood: "#B9804B",
    tileA: "#C8C2B8",
    tileB: "#D4CEC4",
    cyan: "#22D3EE",
    warm: "#FFD7A3",
    glass: "#B8E2F2",
  },
} as const;

export const INITIAL_POSITION: [number, number, number] = [...OFFICE.spawn];
export const INITIAL_YAW = Math.PI;

export type GraphicsQuality = "low" | "medium" | "high";

export const GRAPHICS_SETTINGS: Record<GraphicsQuality, { dpr: number; shadows: boolean; shadowMapSize: number }> = {
  low: { dpr: 0.85, shadows: false, shadowMapSize: 0 },
  medium: { dpr: 1, shadows: true, shadowMapSize: 512 },
  high: { dpr: 1.5, shadows: true, shadowMapSize: 1024 },
};

export const QUALITY_STORAGE_KEY = "artificial-office-quality";
