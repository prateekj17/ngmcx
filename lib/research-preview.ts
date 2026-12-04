export const previewHome="/integrated-research";
export const previewRoutes=[previewHome,"/navigator","/scientific-readiness","/risk"];

// Vercel's Git integration can build this branch automatically with shared preview settings.
export function isSyntheticPreview(){
  return process.env.FALCON_SYNTHETIC_PREVIEW==="1"||
    (process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="falcon-v2-pe-integrated-001");
}
