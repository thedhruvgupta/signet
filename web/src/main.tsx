import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight, AudioLines, BookText, Disc3, Fingerprint, LayoutGrid, Search, X, type LucideIcon } from "lucide-react";
import { Alert, Button, Input, Link, Spinner } from "@heroui/react";
import "./studio.css";
import "./theme.css";
import "./work/work.css";
import signetLogo from "./assets/signet-wordmark.png";
import { listJobs, type Job, type MarkTarget } from "./api";
import { groups, jobDetails } from "./catalog";
import { DocsScreen } from "./DocsScreen";
import { JobScreen } from "./JobScreen";
import { MarksScreen } from "./MarksScreen";
import { CheckCard } from "./ui/DirectoryCards";
import { ThemeToggle } from "./theme";
import { useRequest } from "./useRequest";
import { PreviewScreen } from "./work/PreviewScreen";

function routeFromLocation() {
  return window.location.hash.slice(1).replace(/^\//, "");
}

function IndexHeading({ featured }: { featured?: boolean }) {
  return (
    <header className="index-heading">
      <div className="page-heading">
        <h1 id="page-title" tabIndex={-1}>Rights desk</h1>
        <p>Get answers about your music without handing over the music. Signet encrypts your recordings,
          rates, and catalogs on this machine. Niobium Fog does the math on the locked data. You get the answer.</p>
        <ul className="value-strip" aria-label="How Signet works">
          <li><strong>Locked</strong><span>Files and numbers are encrypted before they leave</span></li>
          <li><strong>Computed on Fog</strong><span>The other side’s server never sees them</span></li>
          <li><strong>Checked</strong><span>Every answer matches the plain math</span></li>
        </ul>
      </div>
      {featured && (
        <a href="#/jobs/takedown" className="featured-check">
          <AudioLines size={28} strokeWidth={1.5} aria-hidden="true" />
          <span>
            <strong>Is this upload mine?</strong>
            <span>Compare an audio clip with your reference recording.</span>
          </span>
          <ArrowRight size={19} aria-hidden="true" />
        </a>
      )}
    </header>
  );
}

function JobsGrid({ jobs }: { jobs: Job[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const search = query.trim().toLowerCase();
  const matching = jobs.filter((job) => {
    const details = jobDetails.get(job.id);
    return (!category || details?.group === category)
      && [job.id, job.title, details?.name, details?.group, details?.description]
        .some((value) => value?.toLowerCase().includes(search));
  });
  const byId = new Map(matching.map((job) => [job.id, job]));
  const banks: { title: string; icon: LucideIcon; jobs: Job[] }[] = groups.map((group) => ({
    title: group.title,
    icon: group.icon,
    jobs: group.jobs.flatMap(([id]) => {
      const job = byId.get(id);
      return job ? [job] : [];
    }),
  })).filter((group) => group.jobs.length > 0);
  const additional = matching.filter((job) => !jobDetails.has(job.id));
  if (additional.length) banks.push({ title: "Other checks", icon: LayoutGrid, jobs: additional });

  return (
    <>
      <IndexHeading featured={jobs.some(({ id }) => id === "takedown")} />
      <div className="directory-toolbar">
        <div className="category-filters" role="group" aria-label="Filter checks by category">
          <Button variant="ghost" size="sm" aria-pressed={category === null}
            onPress={() => setCategory(null)}>All</Button>
          {groups.map(({ title }) => (
            <Button key={title} variant="ghost" size="sm" aria-pressed={category === title}
              onPress={() => setCategory(title)}>{title}</Button>
          ))}
        </div>
        <div className="search">
          <Search size={17} aria-hidden="true" />
          <Input type="search" aria-label="Search checks" placeholder="Search checks"
            value={query} onChange={(event) => setQuery(event.target.value)} />
          {query && <Button type="button" aria-label="Clear search" variant="ghost" isIconOnly
            onPress={() => setQuery("")}><X size={16} aria-hidden="true" /></Button>}
        </div>
      </div>
      <p className="search-count" aria-live="polite">{(search || category)
        && `${matching.length} of ${jobs.length} checks`}</p>
      {matching.length > 0
        ? banks.map(({ title, icon: Icon, jobs: bankJobs }) => (
            <section key={title} className="desk-section" aria-label={title}>
              <h2><Icon size={16} strokeWidth={1.75} aria-hidden="true" />{title}</h2>
              <div className="tool-grid">
                {bankJobs.map((job) => {
                  const details = jobDetails.get(job.id);
                  return <CheckCard key={job.id} id={job.id} question={details?.name ?? job.title}
                    description={details?.description} />;
                })}
              </div>
            </section>
          ))
        : <div className="catalog-state">
            <h2>No checks found</h2>
            <Button variant="secondary" onPress={() => { setCategory(null); setQuery(""); }}>Reset filters</Button>
          </div>}
    </>
  );
}

function App() {
  const [route, setRoute] = useState(routeFromLocation);
  const [marksByTarget, setMarksByTarget] = useState<Partial<Record<MarkTarget, string>>>({});
  const lastFocusedRoute = useRef(route);
  const { load, run } = useRequest<Job[]>();
  const docs = route === "docs";
  const marks = route === "marks";
  const previews = route === "previews";
  const checks = !docs && !marks && !previews;
  const home = route === "";
  const jobs = load.status === "ready" ? load.value : [];
  const sample = route.endsWith("/sample");
  const checkRoute = sample ? route.slice(0, -7) : route;
  const job = jobs.find((candidate) => checkRoute === `jobs/${encodeURIComponent(candidate.id)}`);

  useEffect(() => {
    void run(listJobs);
    const updateRoute = () => setRoute(routeFromLocation());
    window.addEventListener("hashchange", updateRoute);
    return () => window.removeEventListener("hashchange", updateRoute);
  }, [run]);

  useEffect(() => {
    if (lastFocusedRoute.current === route) return;
    const heading = document.getElementById("page-title");
    if (!heading) return;
    lastFocusedRoute.current = route;
    window.scrollTo(0, 0);
    heading.focus({ preventScroll: true });
  }, [route, job]);

  return (
    <div className="app-frame">
      <header className="site-header">
        <div className="site-nav">
          <Link className="wordmark" href="#/" aria-label="Signet home">
            <img src={signetLogo} width="120" height="40" alt="" />
          </Link>
          <nav aria-label="Main">
            <Link href="#/" aria-current={checks ? (home ? "page" : "location") : undefined}>
              <LayoutGrid size={16} aria-hidden="true" /> All checks
            </Link>
            <Link href="#/marks" aria-current={marks ? "page" : undefined}>
              <Fingerprint size={16} aria-hidden="true" /> Copy marks
            </Link>
            <Link href="#/previews" aria-current={previews ? "page" : undefined}>
              <Disc3 size={16} aria-hidden="true" /> Album previews
            </Link>
            <Link href="#/docs" aria-current={docs ? "page" : undefined}>
              <BookText size={16} aria-hidden="true" /> Docs
            </Link>
          </nav>
          <ThemeToggle />
        </div>
      </header>
      <main className={`workspace studio-main${checks && !home || marks ? " workspace--check" : ""}`} aria-labelledby="page-title">
        {docs && <DocsScreen />}
        {previews && <PreviewScreen />}
        {marks && <MarksScreen marks={marksByTarget}
          onMark={(target, id) => setMarksByTarget((previous) => ({ ...previous, [target]: id }))} />}
        {checks && !home && (
          <Link href="#/" className="back-link"><ArrowLeft size={16} aria-hidden="true" /> All checks</Link>
        )}
        {home && (load.status !== "ready" || jobs.length === 0) && <IndexHeading />}
        {checks && (load.status === "loading" || load.status === "idle") && (
          <div className="catalog-state" role="status" aria-busy="true">
            {!home && <h1 id="page-title" tabIndex={-1}>Loading check</h1>}
            <p className="answer-loading"><Spinner size="sm" aria-hidden="true" /> Loading checks…</p>
          </div>
        )}
        {checks && load.status === "error" && (
          <div className="catalog-state">
            {!home && <h1 id="page-title" tabIndex={-1}>Check unavailable</h1>}
            <Alert status="danger" className="desk-alert" role="alert">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Couldn’t load checks</Alert.Title>
                <Alert.Description>Try again in a moment.</Alert.Description>
              </Alert.Content>
            </Alert>
            <Button variant="secondary" onPress={() => void run(listJobs)}>Try again</Button>
          </div>
        )}
        {checks && load.status === "ready" && (home
          ? jobs.length > 0
            ? <JobsGrid jobs={jobs} />
            : <div className="catalog-state"><h2>No checks available</h2>
                <Button variant="secondary" onPress={() => void run(listJobs)}>Reload checks</Button>
              </div>
          : job
            ? <JobScreen key={route} job={job} sample={sample} />
            : <div className="catalog-state"><h1 id="page-title" tabIndex={-1}>Check unavailable</h1>
                <p>Choose a check from the All checks page.</p></div>
        )}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
