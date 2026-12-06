# Scan progress and page stability

## Status

Complete.

## Problem and outcome

At 33.70 seconds in the supplied recording, Home moves down for a frame as “Indexing · 0 checked” appears. It moves back as soon as the scan finishes. Reading and browsing should feel continuous during automatic scans.

## Scope

Change the shared scan indicator in the desktop shell. Preserve live progress and access to folders for longer scans. Keep the existing scanner schedule.

## Acceptance criteria

- A brief scan starts and finishes without displaying a banner or moving the page.
- A sustained scan displays the latest count and filename, links to folder settings, and clears on completion. Its appearance, updates, and removal preserve the position of the page.
- The indicator fits at the minimum desktop width with a long filename, including during keyboard use.
- The installed MiMu app launches from its existing path with the verified fix.

## Decisions and open questions

Use a one-second delay for the shared indicator and place it outside the scrolling page. For the requested rebuild, apply the fix to the MiMu worktree that produced the installed binary.
