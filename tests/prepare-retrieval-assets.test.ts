import {describe,it,expect} from 'vitest';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,cp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

function sha256(bytes:Buffer){
 return createHash('sha256').update(bytes).digest('hex');
}

async function writeInstalledPackage(root:string,name:string,version:string,files:Record<string,Buffer|string>){
 const dir=path.join(root,'node_modules',...name.split('/'));
 await mkdir(dir,{recursive:true});
 await writeFile(path.join(dir,'package.json'),JSON.stringify({name,version,type:'module'}));
 await writeFile(path.join(dir,'index.js'),'export default {};\n');
 for(const [relative,contents] of Object.entries(files)){
  const target=path.join(dir,relative);
  await mkdir(path.dirname(target),{recursive:true});
  await writeFile(target,contents);
 }
}

async function makeFixture(overrides:{licenseBytes?:Buffer,licensePin?:Record<string,unknown>}={}){
 const root=await mkdtemp(path.join(os.tmpdir(),'asterloom-retrieval-'));
 const committed=await readFile(path.join(repo,'scripts/licenses/LICENSE-ONNX-RUNTIME.txt'));
 const licenseBytes=overrides.licenseBytes??committed;
 const javascript=Buffer.from('fixture-transformers\n');
 await mkdir(path.join(root,'scripts/licenses'),{recursive:true});
 await cp(path.join(repo,'scripts/prepare-retrieval-assets.mjs'),path.join(root,'scripts/prepare-retrieval-assets.mjs'));
 await writeFile(path.join(root,'scripts/licenses/LICENSE-ONNX-RUNTIME.txt'),licenseBytes);
 await writeFile(path.join(root,'package.json'),JSON.stringify({name:'asterloom-retrieval-fixture',type:'module'}));
 const lock={
  version:1,
  model:'Xenova/all-MiniLM-L6-v2',
  revision:'751bff37182d3f1213fa05d7196b954e230abad9',
  transformersVersion:'4.3.0',
  onnxRuntimeVersion:'1.31.0-dev.20260914-8d85527a0',
  files:[],
  runtimeFiles:[],
  licenses:[overrides.licensePin??{
   path:'scripts/licenses/LICENSE-ONNX-RUNTIME.txt',
   destination:'LICENSE-ONNX-RUNTIME.txt',
   size:committed.length,
   sha256:sha256(committed),
  }],
  javascript:{
   path:'dist/transformers.min.js',
   destination:'transformers.min.js',
   size:javascript.length,
   sha256:sha256(javascript),
  },
 };
 await writeFile(path.join(root,'scripts/retrieval-assets.lock.json'),JSON.stringify(lock,null,2));
 await writeInstalledPackage(root,'@huggingface/transformers','4.3.0',{'dist/transformers.min.js':javascript,'LICENSE':'Apache-2.0 fixture\n'});
 await writeInstalledPackage(root,'onnxruntime-web','1.31.0-dev.20260914-8d85527a0',{});
 return root;
}

function prepare(root:string){
 return spawnSync(process.execPath,[path.join(root,'scripts/prepare-retrieval-assets.mjs')],{cwd:root,encoding:'utf8'});
}

describe('prepare-retrieval-assets licenses',()=>{
 it('copies a repo-local license that matches the lock size and sha256',async()=>{
  const committed=await readFile(path.join(repo,'scripts/licenses/LICENSE-ONNX-RUNTIME.txt'));
  const lock=JSON.parse(await readFile(path.join(repo,'scripts/retrieval-assets.lock.json'),'utf8'));
  const pin=lock.licenses.find((file:{destination:string})=>file.destination==='LICENSE-ONNX-RUNTIME.txt');
  expect(pin.path).toBe('scripts/licenses/LICENSE-ONNX-RUNTIME.txt');
  expect(pin.source).toBe('https://raw.githubusercontent.com/microsoft/onnxruntime/8d85527a010e294a26b274749f74294b2a32cec5/LICENSE');
  expect(pin.url).toBeUndefined();
  expect(committed.length).toBe(pin.size);
  expect(sha256(committed)).toBe(pin.sha256);

  const root=await makeFixture();
  try{
   const result=prepare(root);
   expect(result.status,result.stderr+result.stdout).toBe(0);
   const copied=await readFile(path.join(root,'public/retrieval/LICENSE-ONNX-RUNTIME.txt'));
   expect(copied.length).toBe(pin.size);
   expect(sha256(copied)).toBe(pin.sha256);
  }finally{
   await rm(root,{recursive:true,force:true});
  }
 });

 it('rejects a tampered repo-local license that fails the size or sha256 check',async()=>{
  const committed=await readFile(path.join(repo,'scripts/licenses/LICENSE-ONNX-RUNTIME.txt'));
  const tampered=Buffer.from(committed);
  tampered[0]^=0xff;
  const root=await makeFixture({licenseBytes:tampered});
  try{
   const result=prepare(root);
   expect(result.status).not.toBe(0);
   expect(`${result.stderr}${result.stdout}`).toMatch(/Integrity check failed: LICENSE-ONNX-RUNTIME\.txt/);
  }finally{
   await rm(root,{recursive:true,force:true});
  }
 });
});
