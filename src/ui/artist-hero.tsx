import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { api, artwork, type ArtistInfo } from "../native";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");

/** Artist page header: photo, name, description and a short bio, with a credit link to the source. */
export function ArtistHero({ name, actions }: { name: string; actions?: ReactNode }) {
  const [loaded, setLoaded] = useState<{ name: string; info: ArtistInfo | null }>();
  const [expanded, setExpanded] = useState(false);
  const [broken, setBroken] = useState<string>();
  const bioId = useId();
  const hero = useRef<HTMLElement>(null);
  // Extend the hero up under the page's top bar (back, breadcrumb, search, import): measure the bar,
  // which wraps to two rows in small windows, and pull the hero up by exactly that much.
  useLayoutEffect(() => {
    const element = hero.current;
    const content = element?.closest(".content");
    const nav = content?.querySelector<HTMLElement>(".content-navigation");
    if (!element || !content || !nav || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const offset = nav.getBoundingClientRect().bottom - content.getBoundingClientRect().top + content.scrollTop + (Number.parseFloat(getComputedStyle(nav).marginBottom) || 0);
      element.style.setProperty("--artist-nav-offset", `${Math.max(0, Math.round(offset))}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let active = true;
    setExpanded(false);
    api
      .artistInfo(name)
      .then((info) => {
        if (active) setLoaded({ name, info: info ?? null });
      })
      .catch(() => {
        if (active) setLoaded({ name, info: null });
      });
    return () => {
      active = false;
    };
  }, [name]);
  const loading = loaded?.name !== name;
  const info = loading ? null : loaded.info;
  const image = info?.image && broken !== info.image ? artwork(info.image) : undefined;
  return (
    <header ref={hero} className={`artist-hero ${image ? "artist-hero--photo" : ""}`} aria-busy={loading}>
      {image && <img className="artist-hero-backdrop" src={image} alt="" aria-hidden="true" />}
      <div className="artist-hero-inner">
        <div className="artist-hero-portrait">
          {image ? (
            <img src={image} alt={`Photo of ${name}`} onError={() => setBroken(info?.image ?? undefined)} />
          ) : (
            <span aria-hidden="true">{initials(name)}</span>
          )}
        </div>
        <div className="artist-hero-text">
          <div className="eyebrow">ARTIST</div>
          <h1 className="heading">{name}</h1>
          {info?.description && <p className="artist-hero-description">{info.description}</p>}
          {info?.bio && (
            <>
              <p id={bioId} className={`artist-hero-bio ${expanded ? "artist-hero-bio--open" : ""}`}>
                {info.bio}
              </p>
              <button className="text-link artist-hero-more" aria-expanded={expanded} aria-controls={bioId} onClick={() => setExpanded((value) => !value)}>
                {expanded ? "Less" : "More"}
              </button>
            </>
          )}
          {loading && (
            <p className="artist-hero-description" role="status">
              Finding artist info…
            </p>
          )}
          <div className="artist-hero-meta">
            {info?.hasSource && (
              <button className="text-link artist-hero-credit" onClick={() => void api.openArtistSource(name).catch(() => {})}>
                From Wikipedia
              </button>
            )}
            {info?.imageSource === "deezer" && <span className="artist-hero-credit">Photo: Deezer</span>}
            {actions}
          </div>
        </div>
      </div>
    </header>
  );
}
