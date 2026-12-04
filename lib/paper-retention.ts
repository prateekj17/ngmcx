import {replayPaper,type PaperEvent} from "./paper-journal";

const format="falcon-paper-journal";
export const paperStorageKey="falcon-paper-journal-durable-v1";
export const legacyPaperKey="falcon-paper-journal-v1";

async function checksum(payload:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,"0")).join("");
}

export async function exportPaper(events:PaperEvent[]){
  const payload=JSON.stringify({format,version:1,events:replayPaper(events).events});
  return JSON.stringify({payload,sha256:await checksum(payload)});
}

export async function restorePaper(text:string){
  const archive=JSON.parse(text);
  if(typeof archive?.payload!=="string"||typeof archive.sha256!=="string"||
    await checksum(archive.payload)!==archive.sha256)throw Error("Paper archive integrity check failed");
  const contents=JSON.parse(archive.payload);
  if(contents?.format!==format||contents.version!==1)throw Error("Unsupported paper archive version");
  return replayPaper(contents.events).events;
}

export function mergePaperHistory(current:PaperEvent[], incoming:PaperEvent[]){
  // A restore can extend or match history. Stale and divergent copies cannot overwrite it.
  if(current.length>incoming.length||
    current.some((event,i)=>JSON.stringify(event)!==JSON.stringify(incoming[i])))
    throw Error("Archive does not contain the existing journal history");
  return replayPaper(incoming).events;
}

export async function updateLocalPaper(update:(events:PaperEvent[])=>PaperEvent[]){
  return navigator.locks.request(paperStorageKey,async()=>{
    const durable=localStorage.getItem(paperStorageKey);
    const legacy=sessionStorage.getItem(legacyPaperKey);
    let current=durable===null?[]:await restorePaper(durable);
    if(legacy!==null){
      const original=replayPaper(JSON.parse(legacy)).events;
      current=original.length<=current.length?mergePaperHistory(original,current):mergePaperHistory(current,original);
    }
    const next=update(current);
    if(next.length||durable!==null)localStorage.setItem(paperStorageKey,await exportPaper(next));
    if(legacy!==null)sessionStorage.removeItem(legacyPaperKey);
    return next;
  });
}
