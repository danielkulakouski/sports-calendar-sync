# Sports Calendar Sync

Subscribe to the sports you follow as a self-updating calendar feed. Pick leagues, teams, fighters or weight classes on a small web app, subscribe once in Apple or Google Calendar, and new fixtures and schedule changes show up on their own.

Built with React, TypeScript and Tailwind CSS, served by a Cloudflare Worker with Workers KV. It runs on the free plans and needs no database or server of your own.

## Features

- 24 leagues and sports: UFC, PFL, boxing, six soccer leagues plus the Champions League, NHL, NBA, WNBA, NFL, MLB, NCAA basketball and football, F1, NASCAR, IndyCar, PGA, LPGA, ATP and WTA.
- Searchable pickers for teams (team sports), fighters (UFC, boxing) and weight classes (boxing), plus quick picks such as numbered UFC cards, Stanley Cup playoffs, golf majors and tennis Grand Slams.
- Named profiles: save a profile under a name and get a permanent calendar link that updates when you change your picks.
- Responsive, dark-mode-aware UI that works on phones and desktops.
- Graceful failure: if one source is down, the rest of the calendar still loads and a "Could not load ..." entry shows what failed.

## Stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS v4 |
| Build and dev | Vite with the Cloudflare Vite plugin (one dev server runs both the UI and the Worker) |
| Backend | Cloudflare Worker (TypeScript), Workers KV for saved profiles |
| Tests | Vitest |

## How it works

```
Browser (React app) --save/load--> /api/config?u=name  --> Workers KV
                    --pickers----> /api/options?sport= --> ESPN / boxing feed

Calendar app --subscribe--> /calendar.ics?u=name
                              |-- reads the saved profile from KV
                              |-- fetches schedules (ESPN month by month, boxing feed)
                              |-- filters events by the saved teams / fighters / patterns
                              `-- returns an iCalendar (.ics) feed
```

Filters are substrings matched case-insensitively against an event's name, notes and competitors. A filter starting with `re:` is a regular expression, which is how quick picks such as "numbered UFC events" work.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/` | React app: `App.tsx`, `components/`, `api.ts` (calls the Worker), `presets.ts` (quick picks) |
| `src/shared/sports.ts` | List of supported sports, shared by the UI and the Worker |
| `worker/index.ts` | Worker entry: routing, KV access, fetching schedules |
| `worker/lib.ts` | Pure helpers (iCalendar formatting, filter matching, validation) |
| `worker/lib.test.ts` | Unit tests |
| `wrangler.toml` | Worker configuration and KV binding |

## Develop

```sh
npm install
npm run dev        # UI and Worker together, with a local KV
npm test           # unit tests
npm run typecheck
```

## Deploy your own

1. Create a free Cloudflare account and a KV namespace (Storage & Databases > KV).
2. Put the namespace ID in `wrangler.toml` under `[[kv_namespaces]]`, and pick your own `name`.
3. Run `npm run deploy`, or connect this repo under Workers & Pages with build command `npm run build` and deploy command `npx wrangler deploy`.
4. Open your `*.workers.dev` address, choose a name, pick sports and tap Save, then Subscribe.

## Limitations

- **Unofficial data sources.** Schedules come from ESPN's undocumented public endpoints, which can change or disappear without notice. Boxing comes from a community feed built on The Ring Magazine's schedule ([mhmdmstf/boxing-schedule](https://github.com/mhmdmstf/boxing-schedule)), which lists each card by its main event only.
- **No accounts.** A profile name works like an unguessable link rather than a login: anyone who knows a name can read and change that profile, so choose long, random names.
- **Reminders** are set in your calendar app. Google and Apple ignore alerts embedded in subscribed calendars.
- **Look-ahead** is about four months (fewer with many sports selected) to stay inside Cloudflare's free-plan request limits.
- Google Calendar can take hours to refresh a subscribed feed.

## License

[MIT](LICENSE)
