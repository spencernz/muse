# Scan progress and page stability

## Steps

- [x] Identify the moving element in the recording and compare the Muse and MiMu implementations.
- [x] Measure heading movement during a synthetic scan using the rendered Home screen.
- [x] Update the shared indicator and add coverage for short and sustained scans.
- [x] Verify desktop and narrow layouts, keyboard access and test results.
- [x] Apply the verified fix to the MiMu source, test, bundle, replace the installed app, and verify its relaunch.

## Validation

Replay scan progress on Home and compare element positions and identity before, during and after scanning. Use fake timers for progress timing and exercise the folder link in the browser. Check the presentation with a long filename at normal and minimum window widths.

## Progress and decisions

The single-frame banner matches the start event in the native folder scanner. The scanner wakes on requests and file changes, and after a 30-second timeout.

The shell now mounts the indicator outside the scrollable page while scanning. Finishing the scan cancels the one-second display timer. Progress events update the indicator without restarting it. “View folders” opens the Library tab in Settings.

The user requested rebuilding and replacing the installed app. The running executable in `/Applications/MiMu.app` matched the SHA-256 of the MiMu worktree release binary before rebuilding.

## Results

- The recording shows a banner at 33.700 seconds, gone by 33.717. A local headless Chromium replay of the real Home component moved the same heading down 46.5 CSS pixels at both 1188 and 620 pixels wide. Scroll position stayed at zero.
- After the fix, the same replay measured zero movement during short and sustained scans at both widths. Checked a long filename in light and dark appearances and activated “View folders” with Enter.
- `npm test -- src/ui/app.test.tsx -t 'keeps brief scans' --reporter=dot` failed on the original immediate banner. An intermediate app suite run caught test interference from the remembered Settings category. Keyboard navigation was verified in the isolated browser replay instead.
- `npm test -- --reporter=dot --silent` passed all 147 tests. `npm run build`, `make typecheck`, `make lint`, and `git diff --check` passed. A read-only `git apply --check` verified the source and test changes also apply to the MiMu worktree.
- In the MiMu worktree, `npm test -- --reporter=dot --silent` passed all 147 tests. `git diff --check`, `make lint` and `npm run bundle -- --bundles app` passed. The compiled executable contains the new frontend asset names. The installed bundle matched the build in a recursive comparison. MiMu reopened from `/Applications/MiMu.app` and displayed the library and playback controls.
