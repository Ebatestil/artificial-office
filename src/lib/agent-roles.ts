export const AGENT_ANIMATIONS = ["Idle", "Walk", "Run", "Sit", "Work"] as const;
export type AgentAnimation = (typeof AGENT_ANIMATIONS)[number];

export const AGENT_ROLE_IDS = [
  "project-manager",
  "security-engineer",
  "software-engineer",
  "ui-ux-designer",
  "tester",
  "ai-engineer",
] as const;
export type AgentRoleId = (typeof AGENT_ROLE_IDS)[number];

export type AgentRoleDefinition = {
  id: AgentRoleId;
  displayName: string;
  description: string;
  signatureColor: `#${string}`;
  modelPath: `/models/agents/${string}.glb`;
  modelHeight: number;
  animations: readonly AgentAnimation[];
};

const commonAnimations = AGENT_ANIMATIONS;

export const AGENT_ROLE_REGISTRY = {
  "project-manager": {
    id: "project-manager", displayName: "Project Manager",
    description: "Plans, organizes, and coordinates projects and milestones.",
    signatureColor: "#38A8FF", modelPath: "/models/agents/project-manager.glb", modelHeight: 1.985, animations: commonAnimations,
  },
  "security-engineer": {
    id: "security-engineer", displayName: "Security Engineer",
    description: "Protects systems through security reviews and vulnerability response.",
    signatureColor: "#A855F7", modelPath: "/models/agents/security-engineer.glb", modelHeight: 2.064, animations: commonAnimations,
  },
  "software-engineer": {
    id: "software-engineer", displayName: "Software Engineer",
    description: "Builds and maintains the office software systems.",
    signatureColor: "#22D3EE", modelPath: "/models/agents/software-engineer.glb", modelHeight: 2.064, animations: commonAnimations,
  },
  "ui-ux-designer": {
    id: "ui-ux-designer", displayName: "UI/UX Designer",
    description: "Designs clear product experiences and visual interfaces.",
    signatureColor: "#F472B6", modelPath: "/models/agents/ui-ux-designer.glb", modelHeight: 1.985, animations: commonAnimations,
  },
  tester: {
    id: "tester", displayName: "Tester",
    description: "Tests features, finds defects, and checks quality and stability.",
    signatureColor: "#4ADE80", modelPath: "/models/agents/tester.glb", modelHeight: 2.019, animations: commonAnimations,
  },
  "ai-engineer": {
    id: "ai-engineer", displayName: "AI Engineer",
    description: "Builds and integrates AI models and intelligent agent systems.",
    signatureColor: "#22D3C5", modelPath: "/models/agents/ai-engineer.glb", modelHeight: 2.064, animations: commonAnimations,
  },
} satisfies Record<AgentRoleId, AgentRoleDefinition>;
