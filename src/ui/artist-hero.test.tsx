import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "../native";
import { ArtistHero } from "./artist-hero";

vi.mock("../native", () => ({
  artwork: (path: string) => `asset://${path}`,
  api: { artistInfo: vi.fn(), openArtistSource: vi.fn(async () => {}) },
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const adele = { name: "Adele", description: "English singer-songwriter", bio: "Adele Laurie Blue Adkins is an English singer-songwriter.", image: "/data/artwork/artists/a.jpg", imageSource: "wikipedia" as const, hasSource: true };

it("shows the photo, description, a clamped bio with More, and a Wikipedia credit that opens the saved source", async () => {
  vi.mocked(api.artistInfo).mockResolvedValue(adele);
  const user = userEvent.setup();
  render(<ArtistHero name="Adele" actions={<button>Pin artist</button>} />);
  expect(screen.getByRole("status")).toHaveTextContent("Finding artist info");
  expect(await screen.findByRole("img", { name: "Photo of Adele" })).toHaveAttribute("src", "asset:///data/artwork/artists/a.jpg");
  expect(screen.getByRole("heading", { level: 1, name: "Adele" })).toBeVisible();
  expect(screen.getByText("English singer-songwriter")).toBeVisible();
  const more = screen.getByRole("button", { name: "More" });
  expect(more).toHaveAttribute("aria-expanded", "false");
  await user.click(more);
  expect(screen.getByRole("button", { name: "Less" })).toHaveAttribute("aria-expanded", "true");
  await user.click(screen.getByRole("button", { name: "From Wikipedia" }));
  expect(api.openArtistSource).toHaveBeenCalledWith("Adele");
  expect(screen.getByRole("button", { name: "Pin artist" })).toBeVisible();
  expect(screen.queryByText("Photo: Deezer")).not.toBeInTheDocument();
});

it("credits Deezer for a fallback photo", async () => {
  vi.mocked(api.artistInfo).mockResolvedValue({ ...adele, imageSource: "deezer" });
  render(<ArtistHero name="Adele" />);
  expect(await screen.findByText("Photo: Deezer")).toBeVisible();
});

it("falls back to the name with initials when nothing is found or the lookup fails", async () => {
  vi.mocked(api.artistInfo).mockResolvedValueOnce(null);
  render(<ArtistHero name="Lesser Known Band" />);
  expect(await screen.findByRole("heading", { name: "Lesser Known Band" })).toBeVisible();
  await vi.waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByText("LK")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "From Wikipedia" })).not.toBeInTheDocument();
  cleanup();
  vi.mocked(api.artistInfo).mockRejectedValueOnce("offline");
  render(<ArtistHero name="Adele" />);
  await vi.waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  expect(screen.getByRole("heading", { name: "Adele" })).toBeVisible();
});
