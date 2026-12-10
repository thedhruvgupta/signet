import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Alert, Button, Input, Label, Link, Spinner } from "@heroui/react";
import { Copy, RefreshCw } from "lucide-react";
import "./preview.css";

type Track = { id: string; title: string };
type Invite = { id: string; recipient: string; limit: number; remaining: number; expiresAt: number; revoked: boolean };
type Album = { id: string; title: string; artist: string; tracks: Track[]; invites: Invite[] };
type Workspace = { albums: Album[]; remote: boolean };
type PendingTrack = { file: File; title: string };
type RunAction = (action: () => Promise<void>) => Promise<void>;

const localHosts = new Set(["127.0.0.1", "[::1]", "localhost"]);
const localWorkspace = "Open Album previews from the local Signet workspace.";

class PreviewRequestError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

async function previewRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!localHosts.has(window.location.hostname)) throw new PreviewRequestError(localWorkspace);
  const timeout = AbortSignal.timeout(options.body instanceof File ? 190_000 : 10_000);
  const response = await fetch(`/api/previews/${path}`, {
    ...options,
    cache: "no-store",
    redirect: "error",
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
  }).catch(() => { throw new PreviewRequestError("Couldn’t reach the local preview workspace."); });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = response.status === 404 && path === "list" ? localWorkspace
      : data?.error ?? `The preview workspace returned HTTP ${response.status}.`;
    throw new PreviewRequestError(message, response.status);
  }
  if (!data || typeof data !== "object") throw new PreviewRequestError(localWorkspace);
  return data as T;
}

async function listPreviews(signal?: AbortSignal) {
  const result = await previewRequest<Workspace>("list", { signal });
  if (!Array.isArray(result.albums) || typeof result.remote !== "boolean") throw new PreviewRequestError(localWorkspace);
  return result;
}

function postJson<T>(path: string, data: Record<string, string | number>) {
  return previewRequest<T>(path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Couldn’t finish the preview action.";
}

function trackTitle(file: File) {
  return file.name.replace(/\.[^.]+$/, "").trim().slice(0, 120).replace(/[\uD800-\uDBFF]$/, "").trim() || "Untitled track";
}

function inviteDate(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(timestamp);
}

function AlbumDetails({ album, busy, remote, run, refresh, update, remove }: {
  album: Album;
  busy: boolean;
  remote: boolean;
  run: RunAction;
  refresh: () => Promise<void>;
  update: (change: (current: Album) => Album) => void;
  remove: () => void;
}) {
  const id = useId();
  const linkInput = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<PendingTrack[]>([]);
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState<{ message: string; uncertain: boolean }>();
  const [issued, setIssued] = useState<Invite & { url: string }>();
  const [copied, setCopied] = useState("");
  const [trackEdit, setTrackEdit] = useState<{ before: Track[]; tracks: Track[] }>();
  const [trackStatus, setTrackStatus] = useState("");
  const albumPath = `albums/${encodeURIComponent(album.id)}`;
  const sealed = album.invites.length > 0;
  const tracksPending = !sealed && queue.length > 0;

  function changeTracks(change: (tracks: Track[]) => Track[]) {
    setTrackEdit(current => current && { ...current, tracks: change(current.tracks) });
  }

  function moveTrack(index: number, direction: -1 | 1) {
    changeTracks(tracks => {
      if (!tracks[index] || !tracks[index + direction]) return tracks;
      const reordered = [...tracks];
      [reordered[index], reordered[index + direction]] = [reordered[index + direction], reordered[index]];
      return reordered;
    });
  }

  function saveTracks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trackEdit) return;
    void run(async () => {
      try {
        const result = await previewRequest<{ tracks: Track[]; cleanupPending: boolean }>(`${albumPath}/tracks`, {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(trackEdit),
        });
        update(current => ({ ...current, tracks: result.tracks }));
        setTrackEdit(undefined);
        setTrackStatus(result.cleanupPending ? "Track list saved. Removed files are queued for cleanup." : "Track list saved.");
      } catch (error) {
        if (error instanceof PreviewRequestError && error.status === 409) {
          await refresh().catch(() => undefined);
          setTrackEdit(undefined);
        }
        throw error;
      }
    });
  }

  function uploadTracks() {
    void run(async () => {
      setUploading(true);
      setFailed(undefined);
      try {
        for (const [index, { file, title }] of queue.entries()) {
          try {
            const track = await previewRequest<Track>(`${albumPath}/tracks`, {
              method: "POST", headers: { "Content-Type": "application/octet-stream", "X-Track-Title": encodeURIComponent(title) },
              body: file,
            });
            if (typeof track.id !== "string" || typeof track.title !== "string") throw new Error("Couldn’t confirm the upload response.");
            update(current => ({ ...current, tracks: [...current.tracks, track] }));
            setQueue(queue.slice(index + 1));
          } catch (error) {
            const uncertain = !(error instanceof PreviewRequestError && error.status && error.status < 500);
            setFailed({ message: errorMessage(error), uncertain });
            // If the response was lost, show the server’s current track list before a manual retry.
            if (uncertain || (error instanceof PreviewRequestError && error.status === 409)) {
              await refresh().catch(() => undefined);
            }
            break;
          }
        }
      } finally {
        setUploading(false);
      }
    });
  }

  function issueInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (trackEdit) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      const { url, ...invite } = await postJson<Invite & { url: string }>(`${albumPath}/invites`, {
        recipient: String(fields.get("recipient") ?? "").trim(),
        limit: Number(fields.get("limit")), expiresInDays: Number(fields.get("expiry")),
      });
      update(current => ({ ...current, invites: [...current.invites, invite] }));
      setIssued({ ...invite, url });
      setCopied("");
      form.reset();
      requestAnimationFrame(() => linkInput.current?.focus());
    });
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("Link copied.");
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      setCopied("Copy the selected link using your browser’s copy command.");
    }
  }

  function revoke(inviteId: string) {
    void run(async () => {
      await previewRequest(`invites/${encodeURIComponent(inviteId)}`, { method: "DELETE" });
      update(current => ({ ...current, invites: current.invites.map(invite => invite.id === inviteId ? { ...invite, revoked: true } : invite) }));
      if (issued?.id === inviteId) setIssued(undefined);
    });
  }

  return (
    <article className="preview-album" aria-labelledby={`${id}-album`}>
      <header className="preview-row preview-album-heading">
        <div><h2 id={`${id}-album`}>{album.title}</h2><p className="quiet">{album.artist}</p></div>
        <Button variant="ghost" size="sm" isDisabled={busy || !!trackEdit} onPress={remove}>Delete album</Button>
      </header>
      <section className="preview-section" aria-labelledby={`${id}-tracks`}>
        <div className="preview-row">
          <h3 id={`${id}-tracks`}>Track list</h3>
          {!sealed && !trackEdit && album.tracks.length > 0 && <Button variant="secondary" size="sm"
            isDisabled={busy || tracksPending} onPress={() => {
              setTrackStatus("");
              setTrackEdit({ before: album.tracks, tracks: album.tracks });
            }}>Edit track list</Button>}
        </div>
        {sealed && <p className="quiet">The track list is locked after the first link is created.</p>}
        {!album.tracks.length && !queue.length && <p className="quiet">Add tracks in listening order.</p>}
        {trackStatus && <p className="quiet" role="status">{trackStatus}</p>}
        {trackEdit ? <form className="preview-section" onSubmit={saveTracks}>
          {trackEdit.tracks.length ? <ol className="preview-tracks">
            {trackEdit.tracks.map(({ id: trackId, title }, index) => <li key={trackId}>
              <div className="preview-section">
                <div className="field">
                  <Label htmlFor={`${id}-${trackId}`}>Track {index + 1} title</Label>
                  <Input id={`${id}-${trackId}`} required maxLength={120} value={title} disabled={busy}
                    onChange={event => {
                      const title = event.target.value;
                      changeTracks(tracks => tracks.map(track => track.id === trackId ? { ...track, title } : track));
                    }} />
                </div>
                <div className="preview-actions">
                  <Button variant="ghost" size="sm" type="button" isDisabled={busy || index === 0}
                    aria-label={`Move track ${index + 1} up`} onPress={() => moveTrack(index, -1)}>Move up</Button>
                  <Button variant="ghost" size="sm" type="button" isDisabled={busy || index === trackEdit.tracks.length - 1}
                    aria-label={`Move track ${index + 1} down`} onPress={() => moveTrack(index, 1)}>Move down</Button>
                  <Button variant="ghost" size="sm" type="button" isDisabled={busy}
                    aria-label={`Remove track ${index + 1}`} onPress={() => changeTracks(tracks => tracks.filter(track => track.id !== trackId))}>Remove</Button>
                </div>
              </div>
            </li>)}
          </ol> : null}
          {trackEdit.tracks.length < trackEdit.before.length && <p className="quiet">Saving removes the tracks you took off this list.</p>}
          <div className="preview-actions">
            <Button type="submit" isDisabled={busy}>Save track list</Button>
            <Button variant="ghost" type="button" isDisabled={busy} onPress={() => setTrackEdit(undefined)}>Cancel</Button>
          </div>
        </form> : (album.tracks.length > 0 || queue.length > 0) && <ol className="preview-tracks" aria-live="polite">
          {album.tracks.map(track => <li key={track.id}><div className="preview-row"><span>{track.title}</span><span className="quiet">Ready</span></div></li>)}
          {!sealed && queue.map(({ title }, index) => <li key={`queued-${index}`}>
            <div className="preview-row">
              <span>{title}</span>
              <span className="quiet">{index === 0 && uploading ? "Preparing…" : index === 0 && failed ? "Paused" : "Waiting"}</span>
            </div>
          </li>)}
        </ol>}
        {!sealed && !trackEdit && <>
          <div className="field preview-upload">
            <Label htmlFor={`${id}-audio`}>Choose audio files</Label>
            <input id={`${id}-audio`} type="file" multiple accept=".wav,.mp3,.flac,.ogg,.aif,.aiff,.m4a"
              disabled={busy || queue.length > 0 || album.tracks.length >= 50} aria-describedby={`${id}-formats`}
              onChange={event => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                setFailed(undefined);
                if (album.tracks.length + files.length > 50) {
                  setFailed({ message: "An album can hold up to 50 tracks. Choose fewer files.", uncertain: false });
                  return;
                }
                setQueue(files.map(file => ({ file, title: trackTitle(file) })));
              }} />
            <p className="quiet" id={`${id}-formats`}>WAV, MP3, FLAC, Ogg, AIFF or M4A. Each file must be under 160 MB.</p>
          </div>
          {failed && <p className="field-error" role="alert">{failed.message}{failed.uncertain &&
            " The upload may have finished. Check the track list before retrying. Skip the file if it already appears."}</p>}
          {queue.length > 0 && <div className="preview-actions">
            <Button isDisabled={busy} onPress={uploadTracks}>
              {uploading ? "Preparing tracks…" : failed ? "Retry upload" : `Upload ${queue.length} ${queue.length === 1 ? "track" : "tracks"}`}
            </Button>
            {failed && <Button variant="secondary" isDisabled={busy}
              onPress={() => { setQueue(queue.slice(1)); setFailed(undefined); }}>Skip this file</Button>}
            <Button variant="ghost" isDisabled={busy}
              onPress={() => { setQueue([]); setFailed(undefined); }}>Clear selection</Button>
          </div>}
        </>}
      </section>
      <section className="preview-section" aria-labelledby={`${id}-invites`}>
        <h3 id={`${id}-invites`}>Listening links</h3>
        <p className="quiet" id={`${id}-rules`}>One session gives a listener up to two hours with the album. Anyone with the link can use it. One browser can listen at a time, and listeners can record playback.</p>
        <p className="quiet">{remote ? "Your links use the HTTPS address you configured. Test a link from another network before sending it."
          : "Your links work on this computer. Set up a public HTTPS listener before sending a link to someone else."}</p>
        {album.tracks.length === 0 ? <p className="quiet">Upload a track to create a link.</p>
          : <form className="preview-section" onSubmit={issueInvite} aria-describedby={`${id}-rules`}>
              <fieldset className="preview-fields" disabled={busy || tracksPending || !!trackEdit}>
                <div className="field"><Label htmlFor={`${id}-recipient`}>Recipient name for your records</Label>
                  <Input id={`${id}-recipient`} name="recipient" required maxLength={120} autoComplete="off" /></div>
                <div className="field"><Label htmlFor={`${id}-limit`}>Listening sessions</Label>
                  <Input id={`${id}-limit`} name="limit" type="number" required defaultValue="3" min={1} max={100} /></div>
                <div className="field"><Label htmlFor={`${id}-expiry`}>Expires after (days)</Label>
                  <Input id={`${id}-expiry`} name="expiry" type="number" required defaultValue="7" min={1} max={30} /></div>
              </fieldset>
              <Button type="submit" isDisabled={busy || tracksPending || !!trackEdit}>Create link</Button>
            </form>}
        {issued && <div className="preview-link">
          <div className="field">
            <Label htmlFor={`${id}-link`}>Link for {issued.recipient}</Label>
            <Input id={`${id}-link`} ref={linkInput} readOnly value={issued.url} autoComplete="off" aria-describedby={`${id}-link-note`} />
            <p id={`${id}-link-note`} className="quiet">Copy this link now. Signet shows the address only when it creates the link.</p>
          </div>
          <div className="preview-actions">
            <Button onPress={() => void copyLink(issued.url)}><Copy size={16} aria-hidden="true" /> Copy link</Button>
            <Button variant="ghost" onPress={() => setIssued(undefined)}>Dismiss</Button>
          </div>
          <p role="status" className="quiet">{copied}</p>
        </div>}
        {album.invites.length > 0 && <ul className="preview-invites">
          {album.invites.map(invite => <li key={invite.id} className="preview-row">
            <div>
              <strong>{invite.recipient}</strong>
              <p className="quiet">{invite.revoked ? "Revoked" : invite.expiresAt <= Date.now() ? "Expired"
                : <>{invite.remaining} of {invite.limit} sessions left. Expires <time dateTime={new Date(invite.expiresAt).toISOString()}>{inviteDate(invite.expiresAt)}</time>.</>}</p>
            </div>
            {!invite.revoked && invite.expiresAt > Date.now() && <Button size="sm" variant="ghost" isDisabled={busy}
              aria-label={`Revoke link for ${invite.recipient}`} onPress={() => revoke(invite.id)}>Revoke</Button>}
          </li>)}
        </ul>}
      </section>
    </article>
  );
}

export function PreviewScreen() {
  const [workspace, setWorkspace] = useState<Workspace>();
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const album = workspace?.albums.find(item => item.id === selected) ?? workspace?.albums[0];

  useEffect(() => {
    const controller = new AbortController();
    void listPreviews(controller.signal).then(setWorkspace, error => {
      if (!controller.signal.aborted) setError(errorMessage(error));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const run: RunAction = async action => {
    if (busy) return;
    setError("");
    setBusy(true);
    try { await action(); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  };

  async function refresh() { setWorkspace(await listPreviews()); }

  function updateAlbums(change: (albums: Album[]) => Album[]) {
    setWorkspace(current => current && { ...current, albums: change(current.albums) });
  }

  function createAlbum(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void run(async () => {
      const created = await postJson<Omit<Album, "tracks" | "invites">>("albums", {
        title: String(fields.get("title") ?? "").trim(), artist: String(fields.get("artist") ?? "").trim(),
      });
      updateAlbums(albums => [...albums, { ...created, tracks: [], invites: [] }]);
      setSelected(created.id);
      form.reset();
    });
  }

  function deleteAlbum(album: Album) {
    if (!window.confirm(`Delete ${album.title}? This removes its preview tracks and ends access through all its links.`)) return;
    void run(async () => {
      await previewRequest(`albums/${encodeURIComponent(album.id)}`, { method: "DELETE" });
      updateAlbums(albums => albums.filter(item => item.id !== album.id));
      setSelected("");
    });
  }

  return (
    <>
      <header className="page-heading">
        <h1 id="page-title" tabIndex={-1}>Album previews</h1>
        <p>Share unreleased tracks through listening links you can limit, expire, or revoke.</p>
      </header>
      {loading && <p className="answer-loading" role="status"><Spinner size="sm" aria-hidden="true" /> Loading albums…</p>}
      {error && <Alert status="danger" className="desk-alert" role="alert">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>{workspace ? "Preview action failed" : "Preview workspace unavailable"}</Alert.Title>
          <Alert.Description>{error}</Alert.Description>
        </Alert.Content>
      </Alert>}
      {!loading && !workspace && <div className="preview-section preview-setup">
        <p>Start the local workspace with <code>SIGNET_SERVE_WEB=1 SIGNET_PREVIEW_PORT=8790 npm start</code>.</p>
        <div className="preview-actions">
          <Link href="#/docs">Open Signet docs</Link>
          {localHosts.has(window.location.hostname) && <Button variant="secondary" isDisabled={busy}
            onPress={() => void run(refresh)}>Try again</Button>}
        </div>
      </div>}
      {workspace && <div className="preview-layout">
        <section className="preview-section" aria-labelledby="preview-albums">
          <div className="preview-row">
            <h2 id="preview-albums">Albums</h2>
            <Button variant="ghost" size="sm" aria-label="Refresh albums" isIconOnly isDisabled={busy}
              onPress={() => void run(refresh)}><RefreshCw size={17} aria-hidden="true" /></Button>
          </div>
          {workspace.albums.length > 0 && <ul className="preview-albums">
            {workspace.albums.map(item => <li key={item.id}>
              <Button variant="ghost" aria-pressed={album?.id === item.id} isDisabled={busy} onPress={() => setSelected(item.id)}>
                <span>{item.title}</span><span className="quiet">{item.artist}</span>
              </Button>
            </li>)}
          </ul>}
          <form className="preview-section preview-create" onSubmit={createAlbum} aria-label="Create an album">
            <div className="field"><Label htmlFor="preview-title">Album title</Label>
              <Input id="preview-title" name="title" maxLength={120} required disabled={busy} autoComplete="off" /></div>
            <div className="field"><Label htmlFor="preview-artist">Artist</Label>
              <Input id="preview-artist" name="artist" maxLength={120} required disabled={busy} autoComplete="off" /></div>
            <Button type="submit" isDisabled={busy}>Create album</Button>
          </form>
        </section>
        {album ? <AlbumDetails key={album.id} album={album} busy={busy} remote={workspace.remote} run={run} refresh={refresh}
          update={change => updateAlbums(albums => albums.map(item => item.id === album.id ? change(item) : item))}
          remove={() => deleteAlbum(album)} />
          : <p className="preview-empty quiet">Create an album to add tracks and issue listening links.</p>}
      </div>}
    </>
  );
}
