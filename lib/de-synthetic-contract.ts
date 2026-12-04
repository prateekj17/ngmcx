export const deRoute="/api/research/synthetic-adapter";
export const fields=["price","volume","oi","depth"] as const;
export type DeContract={id:string;product:"NATURALGAS"|"NATGASMINI";maturity:string;size_class:"STANDARD"|"MINI";venue:string};
export type DeField={state:"AVAILABLE"|"STALE"|"UNAVAILABLE"|"INVALID"|"UNRESOLVED";value:string|null;source_ms:number|null};
export type DeEvent={
  kind:"SNAPSHOT"|"CANDLE_1M";contract:string;batch:number;store_epoch:string;source:string;
  capture_id:string;raw_sha256:string; event_ms:number;availability_ms:number;receipt_ms:number;committed_ms:number;
  fields:Record<string,DeField>;
};
export type DeCursor=unknown;
export type DePage={
  schema_version:"0.1.0";mode:"SYNTHETIC";contract_id:string;cutoff_ms:number;
  watermark:{epoch:string;batch:number};snapshot:DeEvent|{state:"UNAVAILABLE";fields:Record<string,DeField>};
  changes:DeEvent[];has_more:boolean;cursor:DeCursor;action:null;
};
export type DeCatalog={schema_version:"0.1.0";mode:"SYNTHETIC";digest:string;contracts:DeContract[];
  cutoffs:number[];transport:"REPLAY"|"PYTHON"};
export const pageLimit=48;
export const maxPages=8;
