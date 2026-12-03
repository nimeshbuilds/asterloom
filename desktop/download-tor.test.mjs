import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as openpgp from 'openpgp';
import {downloadTor} from './download-tor.mjs';
import {verifySignature} from './verify-tor-signature.mjs';

const fixtures=new URL('./fixtures/tor/',import.meta.url);
const load=name=>readFile(new URL(name,fixtures));
const BROWSER_BASE='https://archive.torproject.org/tor-package-archive/torbrowser/15.0.24/';
const SOURCE='https://archive.torproject.org/tor-package-archive/tor-0.4.9.13.tar.gz';
const SUMS=BROWSER_BASE+'sha256sums-signed-build.txt';
const WINDOWS_BUNDLE=BROWSER_BASE+'tor-expert-bundle-windows-x86_64-15.0.24.tar.gz';

const WINDOWS_NAME='tor-expert-bundle-windows-x86_64-15.0.24.tar.gz';

async function throwawaySigner(){
 const {privateKey,publicKey}=await openpgp.generateKey({type:'ecc',curve:'ed25519',userIDs:[{name:'Asterloom test key'}],format:'object'});
 const sign=async data=>{
  const armored=await openpgp.sign({message:await openpgp.createMessage({binary:data}),signingKeys:privateKey,detached:true,format:'armored'});
  return new TextEncoder().encode(armored);
 };
 return {publicKey,fingerprint:publicKey.getFingerprint().toUpperCase(),sign};
}

function assertArchiveUrl(url){
 assert.match(url,/^https:\/\/archive\.torproject\.org\//);
 assert.doesNotMatch(url,/dist\.torproject\.org/);
}

async function fixtureBytes(){
 return {
  checksums:await load('sha256sums-signed-build.txt'),
  checksumsSig:await load('sha256sums-signed-build.txt.asc'),
  sourceSum:await load('tor-0.4.9.13.tar.gz.sha256sum'),
  sourceSig:await load('tor-0.4.9.13.tar.gz.sha256sum.asc'),
 };
}

async function withRoot(fn){
 const root=await mkdtemp(path.join(os.tmpdir(),'asterloom-tor-'));
 try{return await fn(root);}finally{await rm(root,{recursive:true,force:true});}
}

function mockDownload(urls,table){
 return async url=>{
  urls.push(url);
  assertArchiveUrl(url);
  const bytes=table[url];
  if(!bytes)throw new Error(`unexpected download ${url}`);
  return bytes;
 };
}

test('sources-only requests archive URLs and rejects a bad source hash after the signed checksum verifies',async()=>{
 const urls=[];
 const fixtures=await fixtureBytes();
 await withRoot(async root=>{
  await assert.rejects(downloadTor({
   argv:['node','download-tor.mjs','--sources-only'],
   root,
   download:mockDownload(urls,{
    [SUMS]:fixtures.checksums,
    [SUMS+'.asc']:fixtures.checksumsSig,
    [SOURCE]:Buffer.from('not-the-pinned-tor-source'),
    [SOURCE+'.sha256sum']:fixtures.sourceSum,
    [SOURCE+'.sha256sum.asc']:fixtures.sourceSig,
   }),
  }),/source archive checksum does not match/i);
 });
 assert.deepEqual(urls,[SUMS,SUMS+'.asc',SOURCE,SOURCE+'.sha256sum',SOURCE+'.sha256sum.asc']);
});

test('a bad signed checksum list signature is rejected before any expert bundle is fetched',async()=>{
 const urls=[];
 const fixtures=await fixtureBytes();
 await withRoot(async root=>{
  await assert.rejects(downloadTor({
   argv:['node','download-tor.mjs','--platform=windows'],
   root,
   download:mockDownload(urls,{
    [SUMS]:fixtures.checksums,
    [SUMS+'.asc']:fixtures.sourceSig,
   }),
  }),/signing key|SignedMessage|digest|signature|verified|Misformed|No detached signature/i);
 });
 assert.deepEqual(urls,[SUMS,SUMS+'.asc']);
});

test('windows expert-bundle download uses archive URLs and a bad hash fails before the archive is unpacked',async()=>{
 const urls=[];
 const fixtures=await fixtureBytes();
 await withRoot(async root=>{
  await assert.rejects(downloadTor({
   argv:['node','download-tor.mjs','--platform=windows'],
   root,
   download:mockDownload(urls,{
    [SUMS]:fixtures.checksums,
    [SUMS+'.asc']:fixtures.checksumsSig,
    [WINDOWS_BUNDLE]:Buffer.from('tampered-expert-bundle'),
    [WINDOWS_BUNDLE+'.asc']:fixtures.checksumsSig,
   }),
  }),/Checksum mismatch for tor-expert-bundle-windows-x86_64-15\.0\.24\.tar\.gz/);
 });
 assert.deepEqual(urls,[SUMS,SUMS+'.asc',WINDOWS_BUNDLE,WINDOWS_BUNDLE+'.asc']);
});

test('a bundle with a valid sha256 but the wrong .asc signature is rejected',async()=>{
 const {publicKey,sign}=await throwawaySigner();
 const archive=Buffer.from('synthetic-tor-expert-bundle');
 const checksums=Buffer.from(`${createHash('sha256').update(archive).digest('hex')}  ${WINDOWS_NAME}\n`);
 const checksumsSig=await sign(checksums);
 const wrongAsc=await sign(checksums);
 await verifySignature(checksums,checksumsSig,publicKey);
 await assert.rejects(verifySignature(archive,wrongAsc,publicKey),/Signed digest did not match/);
});

test('downloadTor ignores a caller-supplied signing key and keeps the pinned Tor Browser key',async()=>{
 const urls=[];
 const fixtures=await fixtureBytes();
 let injected=false;
 await withRoot(async root=>{
  await assert.rejects(downloadTor({
   argv:['node','download-tor.mjs','--platform=windows'],
   root,
   loadKey:async()=>{injected=true;throw new Error('injected key must not be used');},
   browserFingerprint:'00'.repeat(20),
   download:mockDownload(urls,{
    [SUMS]:fixtures.checksums,
    [SUMS+'.asc']:fixtures.checksumsSig,
    [WINDOWS_BUNDLE]:Buffer.from('tampered-expert-bundle'),
    [WINDOWS_BUNDLE+'.asc']:fixtures.checksumsSig,
   }),
  }),/Checksum mismatch for tor-expert-bundle-windows-x86_64-15\.0\.24\.tar\.gz/);
 });
 assert.equal(injected,false);
 assert.deepEqual(urls,[SUMS,SUMS+'.asc',WINDOWS_BUNDLE,WINDOWS_BUNDLE+'.asc']);
});

test('a source checksum signed by the wrong key is rejected',async()=>{
 const urls=[];
 const fixtures=await fixtureBytes();
 await withRoot(async root=>{
  await assert.rejects(downloadTor({
   argv:['node','download-tor.mjs','--sources-only'],
   root,
   download:mockDownload(urls,{
    [SUMS]:fixtures.checksums,
    [SUMS+'.asc']:fixtures.checksumsSig,
    [SOURCE]:Buffer.from('not-the-pinned-tor-source'),
    [SOURCE+'.sha256sum']:fixtures.sourceSum,
    [SOURCE+'.sha256sum.asc']:fixtures.checksumsSig,
   }),
  }),/Could not find signing key/);
 });
 assert.deepEqual(urls,[SUMS,SUMS+'.asc',SOURCE,SOURCE+'.sha256sum',SOURCE+'.sha256sum.asc']);
});
