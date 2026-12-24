"use client";

import { memo } from "react";
import { Grid } from "@react-three/drei";
import { GRAPHICS_SETTINGS, type GraphicsQuality } from "@/lib/game-config";
import OfficeBuilding from "./OfficeBuilding";
import Exterior from "./Exterior";
import ConferenceRoom from "./ConferenceRoom";
import AgentKiosk from "./AgentKiosk";

function World({ quality, overview = false }: { quality: GraphicsQuality; overview?: boolean }) {
  const shadows = GRAPHICS_SETTINGS[quality].shadows;
  const shadowMapSize = GRAPHICS_SETTINGS[quality].shadowMapSize;
  return <>
    <color attach="background" args={["#dce8e5"]} />
    <fog attach="fog" args={["#dce8e5", 48, 112]} />
    <ambientLight intensity={1.3} />
    <directionalLight castShadow={shadows} position={[7, 18, 5]} intensity={1.9} shadow-mapSize={[shadowMapSize, shadowMapSize]} shadow-camera-left={-28} shadow-camera-right={28} shadow-camera-top={28} shadow-camera-bottom={-28} shadow-bias={-0.00025} />
    <Grid position={[0, -0.012, 0]} args={[150, 150]} cellSize={10} cellThickness={0.25} cellColor="#9aaea5" sectionSize={50} sectionThickness={0.45} sectionColor="#71877f" fadeDistance={72} fadeStrength={1} />
    <Exterior />
    <OfficeBuilding shadows={shadows} overview={overview} />
    <AgentKiosk />
    <ConferenceRoom />
  </>;
}

export default memo(World);
