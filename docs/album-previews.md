# Album previews

Give each reviewer a listening link for your unreleased album. You choose how many sessions the link allows and when it expires.

## Try a link on your computer

1. Install Node.js 22.18 or later and a current FFmpeg build with the `fd` protocol and `libmp3lame` encoder. Put `ffmpeg` on your PATH or set `SIGNET_FFMPEG` to its executable path. [FFmpeg downloads](https://ffmpeg.org/download.html)
2. Build the web app with `npm --prefix web ci` and `npm --prefix web run build`. From the same folder, start Signet.

   ```sh
   SIGNET_SERVE_WEB=1 SIGNET_PREVIEW_PORT=8790 npm start
   ```

3. Open `http://[::1]:8787/` and choose **Album previews**. Enter the album title and artist. Add up to 50 tracks. Choose **Edit track list** to rename, move, or remove tracks, then save the order listeners should hear. Use WAV, MP3, FLAC, Ogg, AIFF, or M4A files up to 160 MiB each.
4. In **Listening links**, enter a recipient label, a limit of 1 to 100 listens, and a lifetime of 1 to 30 days. Press **Create link** and copy the full address while it is visible. The first link locks the album’s track list.
5. Open the link in a browser with first-party cookies enabled and press **Start listen**. Use a test link so you don’t spend a reviewer’s listen.

Opening the link shows the track list. **Start listen** uses one session for the whole album. It lasts up to two hours or until the link expires, whichever comes first. Only one browser can play on a link at a time. Press **End listen** to finish early. Playback of the last track also ends the session. Use **Revoke** in the album workspace to block further playback requests on that link.

## Share with someone off your computer

Use an HTTPS hostname you control, such as `listen.example.com`. Start Signet with your own address.

```sh
SIGNET_SERVE_WEB=1 SIGNET_PREVIEW_PORT=8790 \
  SIGNET_PREVIEW_ORIGIN=https://listen.example.com npm start
```

Point the hostname at your HTTPS proxy and forward it only to the listener on `127.0.0.1:8790`. Keep the artist workspace at `[::1]:8787` private. Preserve the public hostname in the forwarded `Host` header.

For Caddy on the same machine, point the hostname’s DNS at that machine and let public traffic reach Caddy on ports 80 and 443. Put your hostname in the Caddyfile and start Caddy with it. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) · [Reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy)

```caddyfile
listen.example.com {
    reverse_proxy 127.0.0.1:8790
}
```

Run `caddy run --config ./Caddyfile` from the folder with that file. Keep Signet and Caddy running while recipients listen. Test a fresh link from a different network before sending it. The public host should open the listening page. The album editor stays on your computer.

## What reaches the listener

Signet opens a temporary file and removes its name before writing the raw upload. FFmpeg reads the open file and saves a 128 kbps MP3 preview with source tags and artwork stripped. Signet discards the raw upload when it closes the temporary file. It keeps the preview audio and invite records in `~/.signet/previews` by default. Set `SIGNET_PREVIEW_DIR` to store them elsewhere.

The part of the link after `#` holds the secret. The browser sends it to Signet when it opens the invite, and a first-party cookie identifies the browser for playback. Share the complete link only with your intended recipient. Anyone who gets the link can use the remaining sessions, and listeners can record audio they hear.
