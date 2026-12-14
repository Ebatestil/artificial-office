"use client";

import { memo } from "react";
import AgentCharacter from "./AgentCharacter";
import { AGENT_WORKSTATIONS, getWorkstationAnchors } from "@/lib/game-config";
import { AGENT_ROLE_IDS, type AgentAnimation, type AgentRoleId } from "@/lib/agent-roles";

type Props={role:AgentRoleId;animation:AgentAnimation;showAll:boolean;shadows:boolean};

function AgentPreview({role,animation,showAll,shadows}:Props){
  const roles=showAll?AGENT_ROLE_IDS:[role];
  const seated=animation==="Sit"||animation==="Work";
  return <group>
    {roles.map((current,index)=>{
      const anchor=getWorkstationAnchors(AGENT_WORKSTATIONS[showAll?index:AGENT_ROLE_IDS.indexOf(role)]);
      const position:[number,number,number]=seated?anchor.seatPosition:[(index-(roles.length-1)/2)*2.5,0,6];
      const rotation:[number,number,number]=seated?anchor.seatedOrientation:[0,0,0];
      return <AgentCharacter key={current} role={current} animation={animation} position={position} rotation={rotation} shadows={shadows}/>;
    })}
  </group>;
}

export default memo(AgentPreview);
