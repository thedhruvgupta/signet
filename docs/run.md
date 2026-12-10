# Run Signet locally

Use Node.js 22.18 or newer, and npm. Run the commands from the Signet repository. The server uses Node’s built-in TypeScript support and has no package dependencies. The web app needs its packages installed once.

## Start the workspace

```sh
npm --prefix web ci
npm --prefix web run build
SIGNET_SERVE_WEB=1 npm start
```

Open the loopback address printed in the terminal. For a practice run, choose the recording check, open **Try a sample**, then press **Check upload**. The sample returns the version 2 mix. Choose **Your data** to compare files from your computer.

For live encrypted arithmetic, follow the [Fog runbook](../fog/README.md) to build the helpers and start the API in Fog mode. Successful Fog runs show the job ID and elapsed time in the Answer panel.

## Check the API

The API listens at `http://[::1]:8787` by default. `[::1]` is this computer’s IPv6 loopback address. List the jobs and their example inputs from any terminal.

```sh
curl -gfsS 'http://[::1]:8787/api/jobs'
```

Send the sealed-offer sample.

```sh
curl -gfsS 'http://[::1]:8787/api/jobs/sealed-offer' \
  -H 'Content-Type: application/json' \
  -d '{"artistMinimum":1275.33,"labelMaximum":1450.61}'
```

Expect `"deal"` in both `plaintext` and `sealed` and `true` in `match`. The `keptSecret` field names the inputs withheld from the answer. The API still received the prices in the request. Each job uses `POST /api/jobs/<id>` with its [example JSON body](jobs.md). Use the sample feature arrays and IDs for audio jobs. Marks use `POST /api/marks`.

## Verify a change

Run `npm test` from the repository root to check the API. The suite exercises both paths on each job with the example input and a changed input that changes the answer. To check the web app’s types and build, run `npm run build` from `web` after installing its packages.

If the web app cannot reach the API, try the job-list command above and check the first terminal for startup errors. Use the IPv6 address as written. A different local service can listen on the IPv4 loopback at the same port. If you set `VITE_API_BASE` for a different API address, restart Vite to pick it up.
