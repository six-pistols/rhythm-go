// Rhythm GO (the friend's gym-only app). The client ID is the same app registration as Rhythm's (not a secret: it only names
// the app; the data still needs the friend's own Microsoft sign-in). The redirect URI https://six-pistols.github.io/rhythm-go/
// is added to that registration under "Single-page application".
const CONFIG = {
  clientId: "b2365411-85a5-424d-a7ef-8f7e05525fd1",
  folder: "Rhythm GO",      // OneDrive folder: gym.json + coach.json (the only place this app reads or writes)
  prefix: "rgym.",           // localStorage prefix, so it never touches Rhythm's "chores." keys on the same origin
  edition: "gym",
  // Rhythm's own data server (Cloudflare Worker). Empty = not deployed yet: the app keeps using OneDrive and Microsoft sign-in.
  // deploy_rhythm_data.ps1 fills the address in. When it is set, Rhythm GO signs in with a passkey and keeps its data there.
  data: { url: "https://rhythm-data.rhythm-gym.workers.dev" },
  push: { url: "https://rhythm-rest.rhythm-gym.workers.dev", key: "BM1KS4kFrdGoT0GWI759tdKht9gERDCqouFJmCqs6G_O4wtbFoxa6XjJzUK_sIFzMnN2FG76HJSQ49L3VyBeBLQ" },   // rest-over ping server (push-worker/), public values
};
