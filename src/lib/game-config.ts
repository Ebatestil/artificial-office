export const GAME_CONFIG = {
  playerSpeed: 4.8,
  playerRunSpeed: 7.2,
  mouseSensitivity: 0.002,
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

export type GraphicsQuality = "performance" | "low" | "medium" | "high" | "auto";

export const GRAPHICS_SETTINGS: Record<GraphicsQuality, { dpr: number; shadows: boolean; shadowMapSize: number; fpsLimit: number }> = {
  performance: { dpr: 0.6, shadows: false, shadowMapSize: 0, fpsLimit: 30 },
  low: { dpr: 0.75, shadows: false, shadowMapSize: 0, fpsLimit: 30 },
  medium: { dpr: 1, shadows: true, shadowMapSize: 512, fpsLimit: 45 },
  high: { dpr: 1.35, shadows: true, shadowMapSize: 1024, fpsLimit: 60 },
  auto: { dpr: 1, shadows: false, shadowMapSize: 0, fpsLimit: 60 },
};

export const QUALITY_STORAGE_KEY = "artificial-office-quality";
export const MOUSE_SENSITIVITY_STORAGE_KEY = "artificial-office-mouse-sensitivity";
export const FPS_LIMIT_STORAGE_KEY = "artificial-office-fps-limit";
export const ANTIALIAS_STORAGE_KEY = "artificial-office-antialias";
export const POST_PROCESSING_STORAGE_KEY = "artificial-office-post-processing";
export const WORKSTATION_LAYOUT = [
  { id: "west-01", x: -12, z: -6, scale: 1, executive: false },
  { id: "west-02", x: -12, z: -14, scale: 1, executive: false },
  { id: "west-03", x: -12, z: -22, scale: 1, executive: false },
  { id: "east-01", x: 12, z: -6, scale: 1, executive: false },
  { id: "east-02", x: 12, z: -14, scale: 1, executive: false },
  { id: "east-03", x: 12, z: -22, scale: 1, executive: false },
  { id: "fries-executive", x: 0, z: -23.5, scale: 1.45, executive: true },
] as const;
export type WorkstationId = (typeof WORKSTATION_LAYOUT)[number]["id"];
export const AGENT_WORKSTATIONS = WORKSTATION_LAYOUT.filter((station) => !station.executive);
export const AGENT_WORKSTATION_CAPACITY = AGENT_WORKSTATIONS.length;
export const AGENT_PLAYER_HEIGHT = 1.985;
export const EXECUTIVE_STANDING_POINT: [number, number, number] = [-5.4, 0.21, -26.8];
export const EXECUTIVE_CHAIR_APPROACH: [number, number, number] = [0, 0, -19.9];
export const AGENT_KIOSK = {
  position: [-6.2, 0, 6.5] as [number, number, number],
  interactionRadius: 2.5,
  collision: { minX: -6.86, maxX: -5.54, minZ: 5.55, maxZ: 7.45 },
} as const;

export const getWorkstationAnchors = (station: (typeof WORKSTATION_LAYOUT)[number]) => ({
  position: [station.x, 0, station.z] as [number, number, number],
  approachPoint: [station.x, 0, station.z + 4.8 * station.scale] as [number, number, number],
  // Sit/Work hips rest at y=0.49; the chair cushion top is y=0.70.
  seatPosition: [station.x, 0.21, station.z + (station.executive ? -2.65 : 2.65) * station.scale] as [number, number, number],
  // Agent models face +Z, while workstation displays sit to the -Z side.
  seatedOrientation: [0, station.executive ? 0 : Math.PI, 0] as [number, number, number],
});
export const EXECUTIVE_CHAIR_SEAT = getWorkstationAnchors(WORKSTATION_LAYOUT[6]).seatPosition;
