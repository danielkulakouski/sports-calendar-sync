# Sports Calendar Sync

[![Sports Calendar Sync walkthrough with sample fixtures](docs/demo.gif)](https://raw.githubusercontent.com/danielkulakouski/sports-calendar-sync/main/docs/demo.mp4)

[Watch the 50-second demo with sound](https://raw.githubusercontent.com/danielkulakouski/sports-calendar-sync/main/docs/demo.mp4) · The web app uses a sample profile. FullCalendar displays sample fixtures from the feed generator. The subscription and reminder screens are illustrative.

Subscribe to the sports you follow as a self-updating calendar feed. Sign in, pick leagues, teams, fighters or weight classes, subscribe once in Apple or Google Calendar, and new fixtures and schedule changes show up on their own.

Built with React, TypeScript and Tailwind CSS, served by a Cloudflare Worker with Workers KV and protected by Cloudflare Access. It runs on the free plans and needs no database or server of your own.

## Features

- 24 leagues and sports: UFC, PFL, boxing, six soccer leagues plus the Champions League, NHL, NBA, WNBA, NFL, MLB, NCAA basketball and football, F1, NASCAR, IndyCar, PGA, LPGA, ATP and WTA.
- Searchable pickers for teams (team sports), fighters (UFC, boxing) and weight classes (boxing), plus quick picks such as numbered UFC cards, Stanley Cup playoffs, golf majors and tennis Grand Slams.
- Accounts: sign in with Cloudflare Access and your picks are saved to your profile, with a private calendar link that never changes.
- Responsive, dark-mode-aware UI that works on phones and desktops.
- Graceful failure: if one source is down, the rest of the calendar still loads and a "Could not load ..." entry shows what failed.

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS v4 |
| Build and dev | Vite with the Cloudflare Vite plugin (one dev server runs both the UI and the Worker) |
| Backend | Cloudflare Worker (TypeScript), Workers KV for profiles |
| Auth | Cloudflare Access (sign in with a Cloudflare account); the Worker verifies the Access token |
| Tests | Vitest |

## How it works

```
Browser (React app) --> Cloudflare Access (sign in) --> Worker
    /api/profile  : load and save the signed-in user's picks (Workers KV)
    /api/options  : team and fighter lists (ESPN / boxing feed)

Calendar app --subscribe--> /calendar.ics?t=<secret token>   (public path: calendar apps cannot sign in)
                              |-- looks up the profile for the token
                              |-- fetches schedules (ESPN month by month, boxing feed)
                              |-- filters events by the saved teams / fighters / patterns
                              `-- returns an iCalendar (.ics) feed
```

Each user has one profile, stored under a hash of their email. Their calendar link contains a random 128-bit token, which acts as the secret for that feed, because calendar apps cannot sign in.

Filters are substrings matched case-insensitively against an event's name, notes and competitors. A filter starting with `re:` is a regular expression, which is how quick picks such as "numbered UFC events" work.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/` | React app: `App.tsx`, `components/`, `api.ts` (calls the Worker), `presets.ts` (quick picks) |
| `src/shared/sports.ts` | List of supported sports, shared by the UI and the Worker |
| `worker/index.ts` | Worker entry: routing, profiles, fetching schedules |
| `worker/auth.ts` | Verifies the Cloudflare Access token, plus hashing and token helpers |
| `worker/lib.ts` | Pure helpers (iCalendar formatting, filter matching, validation) |
| `worker/*.test.ts` | Unit tests |
| `wrangler.toml` | Worker configuration, KV binding and Access settings |

## Develop

```sh
npm install
echo 'DEV_EMAIL=you@example.com' > .dev.vars   # stands in for the signed-in user on localhost
npm run dev        # UI and Worker together, with a local KV
npm test           # unit tests
npm run typecheck
```

## Deploy your own

1. Create a free Cloudflare account and a KV namespace (Storage & Databases > KV).
2. Put the namespace ID in `wrangler.toml` under `[[kv_namespaces]]`, and pick your own `name`.
3. Deploy with `npm run deploy`, or connect this repo under Workers & Pages with build command `npm run build` and deploy command `npx wrangler deploy`.
4. In Cloudflare Zero Trust, create two self-hosted Access applications for your `*.workers.dev` address: one for the whole site (a policy that allows the users you want, for example everyone using the Cloudflare login method), and one for the path `/calendar.ics` with a Bypass policy.
5. Copy the first application's audience tag (AUD) and your Zero Trust team domain into `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` in `wrangler.toml`, then redeploy.

## Limitations

- **Unofficial data sources.** Schedules come from ESPN's undocumented public endpoints, which can change or disappear without notice. Boxing comes from a community feed built on The Ring Magazine's schedule ([mhmdmstf/boxing-schedule](https://github.com/mhmdmstf/boxing-schedule)), which lists each card by its main event only.
- **Calendar links are secret URLs.** Anyone who has a person's link can see their picks' events, but cannot change them.
- **Reminders** are set in your calendar app. Google and Apple ignore alerts embedded in subscribed calendars.
- **Look-ahead** is about four months (fewer with many sports selected) to stay inside Cloudflare's free-plan request limits.
- Google Calendar can take hours to refresh a subscribed feed.

## License

[MIT](LICENSE)
