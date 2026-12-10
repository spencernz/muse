import type { Album, Facet, Tile } from "./types";

/** Tiles the Home editor can add; each may be on Home only once. */
export const BUILT_IN_TILE_KINDS = [
  "favourites",
  "shuffle",
  "playlists",
  "added",
  "collection",
  "recent",
] as const;
export type BuiltInTileKind = (typeof BUILT_IN_TILE_KINDS)[number];

/**
 * What makes a tile the same tile: built-in kinds by kind, pinned albums and
 * artists by their target. Untargeted album tiles are suggestion slots that
 * each show a different recent album, so they keep their own identity.
 */
export function tileKey(tile: Tile) {
  if (tile.kind === "album" || tile.kind === "artist")
    return tile.target === null
      ? `slot:${tile.id}`
      : `${tile.kind}:${tile.target}`;
  return tile.kind;
}

/** Drops repeated tiles (and repeated ids), keeping the first occurrence. */
export function uniqueTiles(tiles: Tile[]) {
  const keys = new Set<string>(),
    ids = new Set<string>();
  return tiles.filter((tile) => {
    const key = tileKey(tile);
    if (keys.has(key) || ids.has(tile.id)) return false;
    keys.add(key);
    ids.add(tile.id);
    return true;
  });
}

/** Built-in tiles not yet on Home, in the editor's order. */
export function addableTileKinds(tiles: Tile[]) {
  const present = new Set(tiles.map((tile) => tile.kind));
  return BUILT_IN_TILE_KINDS.filter((kind) => !present.has(kind));
}

/** Moves the tile at `from` to `to`, shifting the tiles in between. */
export function moveTile(tiles: Tile[], from: number, to: number) {
  const next = [...tiles];
  const [tile] = next.splice(from, 1);
  next.splice(to, 0, tile);
  return next;
}

/** The album an art tile shows: its pinned album, or a recent-album slot. */
export function tileAlbum(
  tile: Tile,
  index: number,
  albums: Album[],
  recent: Album[],
) {
  if (tile.kind !== "recent" && tile.kind !== "album") return undefined;
  if (tile.target) return albums.find((a) => a.id === tile.target);
  return recent[tile.kind === "recent" ? 0 : index === 2 ? 1 : 2] ?? recent[0];
}

/** How many of the newest added albums the recently added tile cycles through. */
export const RECENTLY_ADDED_COVERS = 12;

/**
 * The cover each tile is drawn from, by tile id. Album and artist tiles use
 * their own art; the others borrow a different album cover each while the
 * library has enough (recently added takes the newest added album first).
 * `turn` counts rotation steps: on each step one borrowing tile moves on to
 * its next cover, the tiles taking turns in kind order.
 */
export function tileCovers(
  tiles: Tile[],
  albums: Album[],
  artists: Facet[],
  recent: Album[],
  turn = 0,
) {
  const covers = new Map<string, string>(),
    used = new Set<string>();
  const take = (id: string, cover: string | null | undefined) => {
    if (!cover) return;
    covers.set(id, cover);
    used.add(cover);
  };
  tiles.forEach((tile, index) => {
    take(tile.id, tileAlbum(tile, index, albums, recent)?.cover);
    if (tile.kind === "artist")
      take(tile.id, artists.find((a) => a.name === tile.target)?.cover);
  });
  const byRecent = recent.filter((a) => a.cover),
    byAdded = [...byRecent].sort((a, b) => b.addedAt - a.addedAt);
  // Pick by kind, not position, so moving a tile keeps its colour.
  const order: Tile["kind"][] = ["added", ...BUILT_IN_TILE_KINDS];
  const rank = (tile: Tile) =>
    order.includes(tile.kind) ? order.indexOf(tile.kind) : order.length;
  const rest = tiles
    .filter((tile) => !covers.has(tile.id))
    .sort((a, b) => rank(a) - rank(b));
  rest.forEach((tile, slot) => {
    // This tile has moved on once for every step that was its turn.
    const own = Math.floor((turn + rest.length - 1 - slot) / rest.length);
    const list =
      tile.kind === "added"
        ? byAdded.slice(0, RECENTLY_ADDED_COVERS)
        : byRecent;
    if (!list.length) return;
    const start = tile.kind === "added" ? own : slot + own * rest.length;
    const ordered = list.map((_, i) => list[(start + i) % list.length]);
    take(
      tile.id,
      (ordered.find((a) => a.cover && !used.has(a.cover)) ?? ordered[0]).cover,
    );
  });
  return covers;
}

/** Pinned albums and artists: shown in Home's Pinned row, not the tile grid. */
export function isPinnedTile(tile: Tile) {
  return (tile.kind === "album" || tile.kind === "artist") && !!tile.target;
}
