import * as openpgp from 'openpgp';

/** Verify a detached OpenPGP signature with a caller-supplied key. Production code in downloadTor always passes the pinned Tor Browser or dgoulet key. */
export async function verifySignature(data,signature,verificationKey){
 const result=await openpgp.verify({message:await openpgp.createMessage({binary:data}),signature:await openpgp.readSignature({armoredSignature:new TextDecoder().decode(signature)}),verificationKeys:verificationKey});
 if(!result.signatures.length)throw new Error('No detached signature was found.');
 await result.signatures[0].verified;
}
