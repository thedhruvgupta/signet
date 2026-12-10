# Run a Signet workspace

Run Signet on a computer you control. The workspace serves the web app and its API at one local address. Use Node.js 22.18 or later.

1. From the Signet folder, build the web app.

   ```sh
   npm --prefix web ci
   npm --prefix web run build
   ```

2. Start the workspace from the same folder. Use the second command in place of the first when you want to submit encrypted arithmetic to Fog. [Fog setup](../fog/README.md)

   ```sh
   SIGNET_SERVE_WEB=1 npm start
   ```

   ```sh
   SIGNET_SERVE_WEB=1 SIGNET_COMPUTE=fog npm start
   ```

   Add `SIGNET_PREVIEW_PORT=8790` to either command to enable the album listener. [Album preview setup](album-previews.md)

3. Open the address printed by Signet, which defaults to `http://[::1]:8787/`. Set `SIGNET_HOST=127.0.0.1` to use IPv4, or set `SIGNET_PORT` to use another free port. Leave the terminal running while you work.

## Who can see the inputs

The app and API run on your computer. The local Signet process and the person operating it can read the inputs submitted for a check and see the decrypted intermediate values. Fog receives encrypted arithmetic inputs, instruction and size information, and evaluation keys as needed. The decryption key stays on your machine. [Threat model](threat-model.md)

Use this setup for yourself or for one trusted team operating a machine. Keep Signet on the local address and use your computer’s account controls to restrict who uses it. Hosting behind a public proxy or tunnel would expose a service that has no user accounts or customer isolation.
