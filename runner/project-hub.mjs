import { mkdir, readFile, writeFile, realpath, stat, rename } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
export async function createProjectHub(initialRoot, directory = path.join(os.homedir(), '.artificial-office')) {
 await mkdir(directory,{recursive:true});
 const file=path.join(directory,'projects.json');
 let pending=Promise.resolve();
 const serialized=operation=>{const next=pending.then(operation);pending=next.catch(()=>{});return next;};
 let projects; try { projects=JSON.parse(await readFile(file,'utf8')).projects; if(!Array.isArray(projects))throw Error(); } catch(error) { if(error.code!=='ENOENT')throw error; projects=[]; }
 const save=()=>serialized(async()=>{const temp=file+'.tmp';await writeFile(temp,JSON.stringify({projects},null,2));await rename(temp,file);});
 const add=async(folder,name)=>{
  if(typeof folder!=='string'||!path.isAbsolute(folder))throw Error('Choose an absolute folder path.');
  if(name!==undefined){if(typeof name!=='string'||!name.trim()||name.length>80||/[<>:"/\\|?*\x00-\x1f]/.test(name)||['.','..'].includes(name)||/[. ]$/.test(name))throw Error('Enter a valid new folder name.');folder=path.join(folder,name);await mkdir(folder);}
  const root=await realpath(folder); if(!(await stat(root)).isDirectory())throw Error('Select a project folder.');
  let project=projects.find(item=>process.platform==='win32'?item.folder.toLowerCase()===root.toLowerCase():item.folder===root);
  if(!project){project={id:randomUUID(),folder:root,name:path.basename(root)};projects.push(project);await save();}return project;
 };
 const initial=await add(initialRoot);
 return {list:()=>projects,add,initial,
  readChat:async(id)=>{try{return JSON.parse(await readFile(path.join(directory,id+'.json'),'utf8'));}catch(error){if(error.code==='ENOENT')return null;throw error;}},
  saveChat:(id,chat)=>{const data={threadId:chat.threadId,messages:chat.messages,model:chat.model};return serialized(async()=>{const target=path.join(directory,id+'.json');await writeFile(target+'.tmp',JSON.stringify(data));await rename(target+'.tmp',target);});}
 };
}
let pickerOpen=false;
export async function pickProjectFolder(){
 if(pickerOpen)throw Error('A folder dialog is already open. Select a folder or cancel it first.');
 pickerOpen=true;
 try{
 let command,args;
 if(process.platform==='win32'){
  command=path.join(process.env.SYSTEMROOT||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const script=`$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.Opacity = 0
$owner.StartPosition = 'CenterScreen'
$picker = New-Object System.Windows.Forms.FolderBrowserDialog
$picker.Description = 'Artificial Office - choose your project folder'
$picker.SelectedPath = [Environment]::GetFolderPath('MyDocuments')
try {
 $owner.Show()
 $owner.Activate()
 $owner.BringToFront()
 if ($picker.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::Write($picker.SelectedPath) }
} finally { $picker.Dispose(); $owner.Close(); $owner.Dispose() }
`;
  args=['-NoProfile','-STA','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')];
 }
 else if(process.platform==='darwin'){command='osascript';args=['-e','POSIX path of (choose folder with prompt "Choose project folder")'];}
 else {command='zenity';args=['--file-selection','--directory','--title=Choose project folder'];}
 try{const {stdout}=await exec(command,args,{timeout:180000,windowsHide:true});return stdout.trim();}
 catch(error){
  if(process.platform==='darwin'&&String(error.stderr).includes('-128')||process.platform==='linux'&&error.code===1)return '';
  if(error.killed)throw Error('Folder selection timed out. Click Browse again and select a folder in the desktop dialog, or paste its full path.');
  throw Error('Could not open the desktop folder dialog. Paste the full project folder path to continue.');
 }
 } finally {pickerOpen=false;}
}
