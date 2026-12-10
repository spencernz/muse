import { describe, expect, it } from "vitest";
import { addableTileKinds, moveTile, tileCovers, uniqueTiles } from "./tiles";
import type { Album, Tile } from "./types";

const tile = (
  id: string,
  kind: Tile["kind"],
  target: string | null = null,
): Tile => ({ id, kind, size: "small", target });

describe("uniqueTiles", () => {
  it("keeps the first of each built-in tile", () => {
    const tiles = [
      tile("a", "recent"),
      tile("b", "favourites"),
      tile("c", "recent"),
      tile("d", "recent"),
      tile("e", "favourites"),
    ];
    expect(uniqueTiles(tiles).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("keeps one tile per pinned album or artist", () => {
    const tiles = [
      tile("a", "album", "album-1"),
      tile("b", "album", "album-1"),
      tile("c", "album", "album-2"),
      tile("d", "artist", "Sample Artist"),
      tile("e", "artist", "Sample Artist"),
    ];
    expect(uniqueTiles(tiles).map((t) => t.id)).toEqual(["a", "c", "d"]);
  });

  it("keeps untargeted album slots, which show different albums", () => {
    const tiles = [tile("a", "album"), tile("b", "album")];
    expect(uniqueTiles(tiles)).toEqual(tiles);
  });

  it("drops a repeated id", () => {
    const tiles = [tile("a", "album"), tile("a", "album")];
    expect(uniqueTiles(tiles).map((t) => t.id)).toEqual(["a"]);
  });
});

describe("addableTileKinds", () => {
  it("lists only built-in tiles not yet on Home", () => {
    expect(
      addableTileKinds([
        tile("a", "recent"),
        tile("b", "favourites"),
        tile("c", "album", "album-1"),
      ]),
    ).toEqual(["shuffle", "playlists", "added", "collection"]);
  });

  it("is empty when every built-in tile is on Home", () => {
    expect(
      addableTileKinds(
        (
          [
            "favourites",
            "shuffle",
            "playlists",
            "added",
            "collection",
            "recent",
          ] as const
        ).map((kind) => tile(kind, kind)),
      ),
    ).toEqual([]);
  });
});

describe("moveTile", () => {
  it("moves a tile later or earlier, shifting the rest", () => {
    const tiles = ["a", "b", "c", "d"].map((id) => tile(id, "album"));
    expect(moveTile(tiles, 0, 2).map((t) => t.id)).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
    expect(moveTile(tiles, 3, 1).map((t) => t.id)).toEqual([
      "a",
      "d",
      "b",
      "c",
    ]);
  });
});

describe("tileCovers", () => {
  const album = (id: string, addedAt: number, lastPlayed = 0): Album => ({
    id,
    title: id,
    artist: "Sample Artist",
    year: 2026,
    genre: "Ambient",
    cover: `/covers/${id}.jpg`,
    duration: 1,
    tracks: 1,
    addedAt,
    lastPlayed,
  });
  // Played most recently first: c, b, a. Added most recently first: a, b, c.
  const albums = [album("a", 3, 1), album("b", 2, 2), album("c", 1, 3)];
  const recent = [albums[2], albums[1], albums[0]];

  it("gives each built-in tile a different cover, newest added first for recently added", () => {
    const covers = tileCovers(
      [tile("r", "recent"), tile("f", "favourites"), tile("n", "added")],
      albums,
      [],
      recent,
    );
    expect(covers.get("r")).toBe("/covers/c.jpg");
    expect(covers.get("n")).toBe("/covers/a.jpg");
    expect(covers.get("f")).toBe("/covers/b.jpg");
  });

  it("keeps each tile's cover when tiles are reordered", () => {
    const tiles = [tile("f", "favourites"), tile("s", "shuffle")];
    const before = tileCovers(tiles, albums, [], recent),
      after = tileCovers(moveTile(tiles, 0, 1), albums, [], recent);
    expect(after.get("f")).toBe(before.get("f"));
    expect(after.get("s")).toBe(before.get("s"));
  });

  it("moves one borrowing tile on per turn, tiles taking turns", () => {
    const many = Array.from({ length: 8 }, (_, i) => album(`m${i}`, i, 8 - i));
    const tiles = [
      tile("f", "favourites"),
      tile("s", "shuffle"),
      tile("c", "collection"),
    ];
    const at = (turn: number) => tileCovers(tiles, many, [], many, turn);
    const changed = (a: Map<string, string>, b: Map<string, string>) =>
      tiles.filter((t) => a.get(t.id) !== b.get(t.id)).map((t) => t.id);
    expect(changed(at(0), at(1))).toEqual(["f"]);
    expect(changed(at(1), at(2))).toEqual(["s"]);
    expect(changed(at(2), at(3))).toEqual(["c"]);
    expect(changed(at(3), at(4))).toEqual(["f"]);
    for (let turn = 0; turn < 12; turn++)
      expect(new Set(at(turn).values()).size).toBe(3);
  });

  it("cycles recently added through the newest added albums only", () => {
    const many = Array.from({ length: 20 }, (_, i) => album(`m${i}`, i));
    const seen = new Set(
      Array.from({ length: 40 }, (_, turn) =>
        tileCovers([tile("n", "added")], many, [], many, turn).get("n"),
      ),
    );
    expect(seen.size).toBe(12);
    expect(seen.has("/covers/m19.jpg")).toBe(true);
    expect(seen.has("/covers/m0.jpg")).toBe(false);
  });

  it("keeps album and artist tiles on their own art at every turn", () => {
    const many = Array.from({ length: 8 }, (_, i) => album(`m${i}`, i, 8 - i));
    const tiles = [tile("p", "album", "m5"), tile("f", "favourites")];
    for (let turn = 0; turn < 6; turn++)
      expect(tileCovers(tiles, many, [], many, turn).get("p")).toBe(
        "/covers/m5.jpg",
      );
  });

  it("reuses covers when the library is small and gives none without albums", () => {
    const tiles = [tile("f", "favourites"), tile("s", "shuffle")];
    expect(tileCovers(tiles, [albums[0]], [], [albums[0]]).get("s")).toBe(
      "/covers/a.jpg",
    );
    expect(tileCovers(tiles, [], [], []).size).toBe(0);
  });

  it("uses an artist's own cover", () => {
    const covers = tileCovers(
      [tile("x", "artist", "Sample Artist")],
      albums,
      [{ name: "Sample Artist", tracks: 3, cover: "/covers/artist.jpg" }],
      recent,
    );
    expect(covers.get("x")).toBe("/covers/artist.jpg");
  });
});
