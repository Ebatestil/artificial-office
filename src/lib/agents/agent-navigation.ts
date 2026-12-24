import { AGENT_KIOSK, AGENT_WORKSTATIONS, OFFICE, type WorkstationId } from "@/lib/game-config";

export type Point2={x:number;z:number};
const STEP=0.75,RADIUS=0.55;
const obstacles=[
 {id:"conference-table",minX:-2.75-RADIUS,maxX:2.75+RADIUS,minZ:-11.25-RADIUS,maxZ:-4.75+RADIUS},
 ...AGENT_WORKSTATIONS.map((station)=>({id:station.id,minX:station.x-3.55-RADIUS,maxX:station.x+3.55+RADIUS,minZ:station.z-1.85-RADIUS,maxZ:station.z+3.65+RADIUS})),
 ...[-10,0,10].map((x)=>({id:"column",minX:x-.36-RADIUS,maxX:x+.36+RADIUS,minZ:-15-.36-RADIUS,maxZ:-15+.36+RADIUS})),
 {id:"kiosk",minX:AGENT_KIOSK.collision.minX-RADIUS,maxX:AGENT_KIOSK.collision.maxX+RADIUS,minZ:AGENT_KIOSK.collision.minZ-RADIUS,maxZ:AGENT_KIOSK.collision.maxZ+RADIUS},
];
const nodeKey=(x:number,z:number)=>`${x},${z}`;
const heuristic=(x:number,z:number,gx:number,gz:number)=>Math.abs(x-gx)+Math.abs(z-gz);
type Node={key:string;x:number;z:number;g:number;f:number};
function push(heap:Node[],node:Node){let i=heap.length;heap.push(node);while(i){const p=(i-1)>>1;if(heap[p].f<=node.f)break;heap[i]=heap[p];i=p;}heap[i]=node;}
function pop(heap:Node[]):Node|undefined{if(!heap.length)return;const root=heap[0],last=heap.pop()!;if(heap.length){let i=0;while(true){let c=i*2+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1].f<heap[c].f)c++;if(heap[c].f>=last.f)break;heap[i]=heap[c];i=c;}heap[i]=last;}return root;}
function isBlocked(x:number,z:number,goal:Point2,passDesk?:WorkstationId){
 const px=x*STEP,pz=z*STEP;
 if(Math.abs(px)>OFFICE.halfWidth-RADIUS||pz<OFFICE.backZ+RADIUS||pz>14)return true;
 if(pz<OFFICE.frontZ+RADIUS&&pz>OFFICE.frontZ-RADIUS&&Math.abs(px)>OFFICE.entranceWidth/2-RADIUS)return true;
 if(pz<OFFICE.frontZ-RADIUS&&pz>OFFICE.backZ+RADIUS&&Math.abs(px)>OFFICE.halfWidth-1.1)return true;
 return Math.hypot(px-goal.x,pz-goal.z)>STEP*.6&&obstacles.some((box)=>box.id!==passDesk&&px>box.minX&&px<box.maxX&&pz>box.minZ&&pz<box.maxZ);
}

/** Four-neighbor A*: cached obstacle layout, searched only on create/reassign. */
export function findAgentRoute(start:Point2,goal:Point2,passDesk?:WorkstationId):Point2[]|null{
 const from={x:Math.round(start.x/STEP),z:Math.round(start.z/STEP)},to={x:Math.round(goal.x/STEP),z:Math.round(goal.z/STEP)};
 const startKey=nodeKey(from.x,from.z),goalKey=nodeKey(to.x,to.z),open:Node[]=[];
 const came=new Map<string,string>(),cost=new Map<string,number>([[startKey,0]]),cells=new Map<string,{x:number;z:number}>([[startKey,from],[goalKey,to]]);
 push(open,{key:startKey,...from,g:0,f:heuristic(from.x,from.z,to.x,to.z)});
 while(open.length){
   const current=pop(open)!;if(current.g!==(cost.get(current.key)??Infinity))continue;
   if(current.key===goalKey){
     const raw:Point2[]=[{...goal}];let cursor=goalKey;
     while(came.has(cursor)){const p=cells.get(cursor)!;raw.push({x:p.x*STEP,z:p.z*STEP});cursor=came.get(cursor)!;}
     raw.push({...start});raw.reverse();
     const result:Point2[]=[];for(let i=0;i<raw.length;i++){if(i>0&&i<raw.length-1){const a=raw[i-1],b=raw[i],c=raw[i+1];if(Math.abs((b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x))<.01)continue;}result.push(raw[i]);}return result;
   }
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const x=current.x+dx,z=current.z+dz;if(isBlocked(x,z,goal,passDesk))continue;
     const key=nodeKey(x,z),g=current.g+1;if(g>=(cost.get(key)??Infinity))continue;
     cost.set(key,g);came.set(key,current.key);cells.set(key,{x,z});push(open,{key,x,z,g,f:g+heuristic(x,z,to.x,to.z)});
   }
 }
 return null;
}

export function getApproachPoint(id:WorkstationId):Point2{const station=AGENT_WORKSTATIONS.find((item)=>item.id===id)!;return{x:station.x,z:station.z+4.8*station.scale};}
