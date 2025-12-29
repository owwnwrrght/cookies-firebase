# cookies-firebase

Central Firebase repo for cookies-c6de0 (rules, tests, hosting deploy).

Local workflow:
1) Copy `../cookies-website/firebase-config.example.js` to `../cookies-website/public/firebase-config.js`
2) Build website: `(cd ../cookies-website && npm run build)`
3) Sync hosting assets: `./scripts/sync-hosting.sh`
4) Install functions deps: `(cd firebase/functions && npm install)`
5) Run rules tests: `(cd tests && npm test)`
6) Deploy: `firebase --config firebase/firebase.json --project cookies-c6de0 deploy`
