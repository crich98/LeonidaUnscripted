# Leonida Unscripted v0.6.0 — GitHub/Cloudflare deployment

Application source from the tested release commit `7d014ea98707d84ae3896a4ee008a87b9e651dac`. The only changes are deployment configuration, ignore rules and this document. ChatGPT hosting metadata is excluded. No credentials are included.

## Verify locally (Node.js 20+)

```sh
npm test
npm run build:web
```

## GitHub

This project belongs at https://github.com/crich98/LeonidaUnscripted. If the repository is still empty, extract this ZIP, open a terminal in the folder containing package.json, authenticate to GitHub normally, then run:

```sh
git init -b main
git add .
git commit -m "Release Leonida Unscripted v0.6.0"
git remote add origin https://github.com/crich98/LeonidaUnscripted.git
git push -u origin main
```

If the repository already contains commits, clone it and review/merge changes instead. Do not force push.

## Cloudflare Workers Builds

Use the existing Worker `plain-art-b89c` (which serves `leonidaunscripted.com`), not a new application. In Settings > Builds, connect this repo if it is not already linked. Set production branch `main`, root `/`, build command `npm test && npm run build:web`, deploy command `npx wrangler deploy`. The Wrangler config matches the current Worker name, custom domain and workers.dev route and points to the validated `dist` output. No account IDs or API tokens are needed in GitHub source. Verify the first production build succeeds and the footer/header reads v0.6.0. If a deployment fails, retain or roll back to the earlier deployment using Cloudflare's Deployments tab. This package has not yet been deployed by Cloudflare.

Official docs: https://developers.cloudflare.com/workers/ci-cd/builds/configuration/ and https://developers.cloudflare.com/workers/static-assets/

Player progress remains browser-local; no profile/leaderboard server is included. Road geometry is approximate and unnamed. Existing collector IDs and local storage keys are unchanged.
