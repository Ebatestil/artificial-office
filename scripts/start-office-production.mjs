import { spawn } from "node:child_process";

const port=Number(process.env.OFFICE_PRODUCTION_PORT??3001);
const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-p",String(port)],{detached:true,stdio:"ignore",windowsHide:true,env:{...process.env,NEXT_DIST_DIR:".next-production"}});
child.unref();
console.log(JSON.stringify({pid:child.pid,port,distDir:".next-production"}));
