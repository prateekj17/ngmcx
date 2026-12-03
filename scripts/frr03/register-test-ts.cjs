const fs=require("node:fs"), ts=require("typescript"), Module=require("node:module"), path=require("node:path");
const originalResolve=Module._resolveFilename;
Module._resolveFilename=function(name,...args){
  return originalResolve.call(this,name.startsWith("@/")?path.resolve(name.slice(2)):name,...args);
};
require.extensions[".ts"]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText,f);
