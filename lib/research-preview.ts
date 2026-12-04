import {deRoute} from "./de-synthetic-contract";
export const previewHome="/integrated-research";
export const previewApi=deRoute;
export const previewRoutes=[previewHome,previewHome+"/sprint-001","/navigator","/scientific-readiness","/risk"];

// Vercel's Git integration can build this branch automatically with shared preview settings.
export function isSyntheticPreview(){
  return process.env.FALCON_SYNTHETIC_PREVIEW==="1"||
    (process.env.VERCEL_ENV==="preview"&&["falcon-v2-pe-integrated-001","falcon-v2-pe-integrated-002"].includes(process.env.VERCEL_GIT_COMMIT_REF??""));
}
