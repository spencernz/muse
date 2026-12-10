import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock3,
  Heart,
  Library,
  Music2,
  Pin,
  PinOff,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  ListMusic,
} from "lucide-react";
import { AiDjSuggestions } from "./ai-playlist";
import { useMuse } from "../store";
import { api, artwork } from "../native";
import { useAlbumAtmosphere } from "../use-album-atmosphere";
import {
  addableTileKinds,
  isPinnedTile,
  moveTile,
  tileAlbum,
  tileCovers,
} from "../tiles";
import type { Tile, TileSize } from "../types";
import { AlbumCard, Cover, Heading } from "./shared";

const TILE_SIZES: {
  size: TileSize;
  label: string;
  box: { x: number; y: number; width: number; height: number };
}[] = [
  {
    size: "small",
    label: "Small · 1×1",
    box: { x: 5, y: 5, width: 6, height: 6 },
  },
  {
    size: "wide",
    label: "Wide · 2×1",
    box: { x: 1.5, y: 5, width: 13, height: 6 },
  },
  {
    size: "medium",
    label: "Big · 2×2",
    box: { x: 2, y: 2, width: 12, height: 12 },
  },
];

type TileDrag = {
  id: string;
  x: number;
  y: number;
  over: number;
  moved: boolean;
};

/** A tile drawn from a cover: the cover's colour fills what the art does not. */
function TileButton({
  cover,
  className,
  label,
  onClick,
  children,
}: {
  cover?: string;
  className: string;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  const theme = useAlbumAtmosphere(cover ? artwork(cover) : undefined);
  return (
    <button
      className={className}
      onClick={onClick}
      aria-label={label}
      style={
        cover ? ({ "--wash-tone": theme.accent } as CSSProperties) : undefined
      }
    >
      {children}
    </button>
  );
}

/** Seconds between cover changes; one borrowing tile changes per step. */
export const COVER_STEP_MS = 6000;

/** Counts rotation steps while the Home tiles are on show and may move. */
function useCoverTurn(active: boolean) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (
      !active ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const timer = setInterval(() => {
      if (!document.hidden) setTurn((t) => t + 1);
    }, COVER_STEP_MS);
    return () => clearInterval(timer);
  }, [active]);
  return turn;
}

const PUSHES = ["up", "down", "left", "right"] as const;
type Push = (typeof PUSHES)[number];

/**
 * The cover behind a wash tile. Once a new cover has loaded it pushes the old
 * one out of the tile, each time in a different direction.
 */
function WashArt({ cover }: { cover: string }) {
  const [view, setView] = useState<{
    current: string;
    previous: string | null;
    push: Push;
    step: number;
  }>({ current: cover, previous: null, push: "up", step: 0 });
  const shown = view.current;
  useEffect(() => {
    if (cover === shown) return;
    let live = true;
    const next = new Image();
    next.src = artwork(cover) ?? "";
    void (next.decode?.() ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        if (!live) return;
        setView((v) => ({
          current: cover,
          previous: v.current,
          // Any direction but the last one.
          push: PUSHES[
            (PUSHES.indexOf(v.push) + 1 + Math.floor(Math.random() * 3)) % 4
          ],
          step: v.step + 1,
        }));
      });
    return () => {
      live = false;
    };
  }, [cover, shown]);
  return (
    <span className={`wash-art push-${view.push}`} aria-hidden="true">
      {view.previous && (
        <img
          key={`out-${view.step}`}
          className="push-out"
          src={artwork(view.previous)}
          alt=""
          draggable={false}
        />
      )}
      <img
        key={`in-${view.step}`}
        className={view.step ? "push-in" : undefined}
        data-cover={view.current}
        src={artwork(view.current)}
        alt=""
        draggable={false}
      />
    </span>
  );
}

/**
 * An artist pin's portrait: the artist photo saved for the artist page when
 * artist info is on, else an album cover of theirs.
 */
function ArtistPinCover({
  name,
  fallback,
}: {
  name: string;
  fallback?: string | null;
}) {
  const [photo, setPhoto] = useState<{ name: string; image: string | null }>();
  useEffect(() => {
    let active = true;
    void Promise.resolve()
      .then(() => api.artistInfo(name))
      .then(
        (info) => active && setPhoto({ name, image: info?.image ?? null }),
        () => active && setPhoto({ name, image: null }),
      );
    return () => {
      active = false;
    };
  }, [name]);
  const path = (photo?.name === name && photo.image) || fallback;
  return <Cover key={path} path={path} title={name} artist="Artist" />;
}

/** Pinned albums (square covers) and artists (round portraits), newest first. */
function PinnedRow({
  pins,
  editing,
  onUnpin,
}: {
  pins: Tile[];
  editing: boolean;
  onUnpin: (id: string) => void;
}) {
  const library = useMuse((s) => s.library),
    navigate = useMuse((s) => s.navigate);
  const items = pins.flatMap((pin) => {
    const target = pin.target ?? "";
    if (pin.kind === "album") {
      const album = library.albums.find((a) => a.id === target);
      return album
        ? [
            {
              pin,
              artist: false,
              title: album.title,
              sub: album.artist,
              cover: album.cover,
              open: () => navigate("album", album.id),
            },
          ]
        : [];
    }
    const cover =
      library.artists.find((a) => a.name === target)?.cover ??
      library.albums.find((a) => a.artist === target && a.cover)?.cover;
    return [
      {
        pin,
        artist: true,
        title: target,
        sub: "Artist",
        cover,
        open: () => navigate("artist", target),
      },
    ];
  });
  if (!items.length) return null;
  return (
    <section className="pinned-row" aria-labelledby="pinned-heading">
      <h2 className="section-title" id="pinned-heading">
        <Pin size={14} aria-hidden="true" />
        Pinned
      </h2>
      <div className="pinned-scroll">
        {items.map((item) => (
          <div
            className={`pinned-card ${item.artist ? "artist" : ""}`}
            key={item.pin.id}
          >
            <button
              className="pinned-open"
              onClick={item.open}
              aria-label={
                item.artist
                  ? `${item.title}, artist`
                  : `${item.title} by ${item.sub}`
              }
            >
              <div className="cover">
                {item.artist ? (
                  <ArtistPinCover name={item.title} fallback={item.cover} />
                ) : (
                  <Cover
                    path={item.cover}
                    title={item.title}
                    artist={item.sub}
                  />
                )}
              </div>
              <span className="pinned-title">{item.title}</span>
              <span className="pinned-sub">{item.sub}</span>
            </button>
            {editing && (
              <button
                className="iconbtn pinned-unpin"
                aria-label={`Unpin ${item.title}`}
                title={`Unpin ${item.title}`}
                onClick={() => onUnpin(item.pin.id)}
              >
                <PinOff size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

export function HomeScreen() {
  const library = useMuse((s) => s.library),
    saveTiles = useMuse((s) => s.saveTiles),
    navigate = useMuse((s) => s.navigate);
  const [editing, setEditing] = useState(false),
    [drag, setDrag] = useState<TileDrag | null>(null),
    editor = useRef<HTMLDivElement>(null);
  // Pinned albums and artists get their own row; the grid holds the rest.
  const pins = useMemo(
      () => library.tiles.filter(isPinnedTile),
      [library.tiles],
    ),
    tiles = useMemo(
      () => library.tiles.filter((t) => !isPinnedTile(t)),
      [library.tiles],
    ),
    saveGrid = useCallback(
      (next: Tile[]) => saveTiles([...pins, ...next]),
      [pins, saveTiles],
    ),
    addable = addableTileKinds(tiles),
    dragFrom = drag ? tiles.findIndex((t) => t.id === drag.id) : -1,
    // While a tile is dragged, show it at the spot it would drop into.
    shown =
      drag?.moved && dragFrom >= 0
        ? moveTile(tiles, dragFrom, drag.over)
        : tiles;
  const recent = [...library.albums].sort(
    (a, b) => b.lastPlayed - a.lastPlayed || b.addedAt - a.addedAt,
  );
  const turn = useCoverTurn(!editing),
    covers = tileCovers(tiles, library.albums, library.artists, recent, turn);
  useEffect(() => {
    if (!drag) return;
    const from = tiles.findIndex((t) => t.id === drag.id);
    const onMove = (e: PointerEvent) => {
      const moved =
        drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
      const cell = document
        .elementFromPoint?.(e.clientX, e.clientY)
        ?.closest<HTMLElement>(".tile-cell");
      const over =
        cell?.dataset.index && cell.dataset.tileId !== drag.id
          ? Number(cell.dataset.index)
          : drag.over;
      if (moved !== drag.moved || over !== drag.over)
        setDrag({ ...drag, moved, over });
    };
    const onUp = () => {
      if (drag.moved && from >= 0 && from !== drag.over)
        void saveGrid(moveTile(tiles, from, drag.over));
      setDrag(null);
    };
    const onCancel = () => setDrag(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [drag, tiles, saveGrid]);
  const hour = new Date().getHours(),
    greeting =
      hour < 12
        ? "Good morning."
        : hour < 18
          ? "Good afternoon."
          : "Good evening.";
  function move(from: number, to: number) {
    if (to < 0 || to >= tiles.length || from === to) return;
    void saveGrid(moveTile(tiles, from, to));
  }
  async function add(kind: (typeof addable)[number], index: number) {
    await saveGrid([
      ...tiles,
      {
        id: crypto.randomUUID(),
        kind,
        size: kind === "collection" ? "wide" : "small",
        target: null,
      },
    ]);
    // The used button disappears; keep keyboard focus in the editor.
    requestAnimationFrame(() => {
      const chips = editor.current?.querySelectorAll("button");
      const next = chips?.[Math.min(index, chips.length - 1)];
      (next ?? editor.current)?.focus();
    });
  }
  function resize(id: string, size: TileSize) {
    void saveGrid(tiles.map((t) => (t.id === id ? { ...t, size } : t)));
  }
  function activate(tile: Tile, index: number) {
    if (tile.kind === "recent" || tile.kind === "album") {
      const album = tileAlbum(tile, index, library.albums, recent);
      if (album) navigate("album", album.id);
      else void useMuse.getState().importFolders();
    } else if (tile.kind === "artist" && tile.target)
      navigate("artist", tile.target);
    else if (tile.kind === "favourites") navigate("favourites");
    else if (tile.kind === "shuffle")
      void useMuse
        .getState()
        .control({ action: "play", query: {}, mode: "shuffle" });
    else if (tile.kind === "playlists") navigate("playlists");
    else if (tile.kind === "added") navigate("songs", "recently-added");
    else navigate("library");
  }
  return (
    <>
      <Heading
        overline="YOUR PERSONAL MUSIC SPACE"
        title={greeting}
        actions={
          <button
            className={`secondary ${editing ? "active" : ""}`}
            onClick={() => setEditing(!editing)}
          >
            <SlidersHorizontal size={14} />
            {editing ? "Done editing" : "Edit tiles"}
          </button>
        }
      >
        Everything you love, all in one place.
      </Heading>
      {editing && (
        <div className="tile-editor notice" ref={editor} tabIndex={-1}>
          <p>
            Drag tiles to rearrange, or use the arrow buttons. Pin albums and
            artists from their library pages.
          </p>
          {addable.length ? (
            <div className="actions compact">
              {addable.map((kind, index) => (
                <button
                  className="secondary"
                  key={kind}
                  onClick={() => void add(kind, index)}
                >
                  + {kind === "added" ? "recently added" : kind}
                </button>
              ))}
            </div>
          ) : (
            <p className="sub">Every tile is on Home.</p>
          )}
        </div>
      )}
      <PinnedRow
        pins={pins}
        editing={editing}
        onUnpin={(id) =>
          void saveTiles(library.tiles.filter((t) => t.id !== id))
        }
      />
      <div className="tile-layout">
        <div className="tiles">
          {shown.map((tile, index) => {
            // Album slots follow the saved order, so a drag preview keeps its art.
            const savedIndex = tiles.indexOf(tile),
              album = tileAlbum(tile, savedIndex, library.albums, recent),
              cover = covers.get(tile.id);
            const isArt = tile.kind === "album" || tile.kind === "recent",
              artist =
                tile.kind === "artist"
                  ? library.artists.find((a) => a.name === tile.target)
                  : null;
            const labels = {
              favourites: "favourites",
              shuffle: "shuffle all",
              playlists: "playlists",
              added: "recently added",
              collection: "your collection",
              artist: tile.target ?? "artist",
              album: album?.title ?? "import your music",
              recent: album?.title ?? "Your music starts here.",
            };
            const Icon =
              tile.kind === "favourites"
                ? Heart
                : tile.kind === "shuffle"
                  ? Shuffle
                  : tile.kind === "playlists"
                    ? ListMusic
                    : tile.kind === "added"
                      ? Clock3
                      : tile.kind === "artist"
                        ? Music2
                        : Library;
            const color =
              tile.kind === "favourites"
                ? "purple"
                : tile.kind === "shuffle"
                  ? "teal"
                  : tile.kind === "playlists"
                    ? "rose"
                    : tile.kind === "added"
                      ? "amber"
                      : tile.kind === "artist"
                        ? "blue"
                        : "lilac";
            return (
              <article
                className={`tile-cell ${tile.size} ${editing ? "editing" : ""} ${drag?.moved && drag.id === tile.id ? "dragging" : ""}`}
                key={tile.id}
                data-index={index}
                data-tile-id={tile.id}
                onDragStart={(e) => editing && e.preventDefault()}
                onPointerDown={(e) => {
                  if (
                    !editing ||
                    e.button !== 0 ||
                    (e.target as Element).closest(".tile-edit-controls")
                  )
                    return;
                  setDrag({
                    id: tile.id,
                    x: e.clientX,
                    y: e.clientY,
                    over: index,
                    moved: false,
                  });
                }}
              >
                <TileButton
                  cover={cover}
                  className={`tile ${isArt ? "art" : cover ? "wash" : color}`}
                  onClick={() => !editing && activate(tile, savedIndex)}
                  label={labels[tile.kind]}
                >
                  {isArt ? (
                    <>
                      <Cover
                        key={album?.cover ?? album?.id}
                        path={album?.cover}
                        title={album?.title ?? "Your music starts here."}
                        artist={album?.artist ?? "Import a folder to begin"}
                      />
                      <div className="tile-caption">
                        {album
                          ? `${album.title} · ${album.artist}`
                          : "Import your music"}
                        {tile.kind === "recent" && album && (
                          <small>
                            {album.lastPlayed
                              ? "Recently played"
                              : "Recently added"}
                          </small>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      {cover && <WashArt cover={cover} />}
                      <span className="symbol">
                        <Icon />
                      </span>
                      <span
                        className={`tile-label ${tile.kind === "collection" ? "collection-label" : ""}`}
                      >
                        {labels[tile.kind]}
                        {tile.kind === "collection" && (
                          <small>Albums · Artists · Songs</small>
                        )}
                        {artist && <small>{artist.tracks} tracks</small>}
                      </span>
                    </>
                  )}
                </TileButton>
                {editing && (
                  <div className="tile-edit-controls">
                    <div
                      className="tile-sizes"
                      role="group"
                      aria-label={`Size of ${labels[tile.kind]}`}
                    >
                      {TILE_SIZES.map(({ size, label, box }) => (
                        <button
                          key={size}
                          className="iconbtn"
                          aria-label={label}
                          title={label}
                          aria-pressed={tile.size === size}
                          onClick={() => resize(tile.id, size)}
                        >
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <rect {...box} rx="1.5" />
                          </svg>
                        </button>
                      ))}
                    </div>
                    <div>
                      <button
                        className="iconbtn"
                        aria-label={`Move ${labels[tile.kind]} earlier`}
                        disabled={!index}
                        onClick={() => move(index, index - 1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        className="iconbtn"
                        aria-label={`Move ${labels[tile.kind]} later`}
                        disabled={index === tiles.length - 1}
                        onClick={() => move(index, index + 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                      <button
                        className="iconbtn"
                        aria-label={`Unpin ${labels[tile.kind]}`}
                        onClick={() =>
                          void saveGrid(tiles.filter((t) => t.id !== tile.id))
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
      <AiDjSuggestions />
      <h2 className="section-title">Made for your library</h2>
      {library.albums.length ? (
        <div className="albums">
          {recent.slice(0, 10).map((album) => (
            <AlbumCard album={album} key={album.id} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <Music2 size={24} />
          <p>Your albums, artwork and favourites will appear here.</p>
          <button
            className="primary"
            onClick={() => void useMuse.getState().importFolders()}
          >
            Import your first folder
          </button>
        </div>
      )}
    </>
  );
}
