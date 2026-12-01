# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The Pulse look now covers every screen: the plan selector and builder, the music library, mood and genre pickers, favorites, search, song cards, the update prompt and the scrollbars. The old neon glows, glowing text, gradients and purple and pink accents are gone.
- Genre and mood tags are now flat Pulse cards instead of red and teal hexagons. Each genre keeps its own icon colour.
- The Quick Start plan card and the plan builder's Add Segment button use the Pulse surfaces and sentence case.

### Fixed

- The local Netlify CLI state folder is no longer picked up by git.

### Removed

- Unused background animations from the old theme (floating orbs, grid drift, light sweeps, scanlines).

## [1.1.0] - 2026-12-01

### Security

- The admin dashboard password is now checked on the server, against the `ADMIN_DASHBOARD_KEY` setting in Netlify. The old password built into the page no longer works.
- The analytics service behind the admin dashboard now refuses requests without the admin password and can no longer be called from other websites, so visitors can't read the analytics data.

### Changed

- New "Pulse" look: a calm dark design with one teal accent for work and periwinkle for rest, replacing the neon cyberpunk theme (grid, scanlines and floating orbs are gone).
- Setup is now one simple screen: total workout time, one-tap presets (30/10, Tabata, HIIT 40/20, EMOM, Circuit), and large +/- buttons for work, rest, rounds and countdown beeps. No keyboard pops up; holding a button keeps counting.
- The running workout shows a large countdown inside a progress ring, the current phase, and what comes next. The screen tint follows the phase.
- While a workout runs there is one big Pause/Resume button. Ending a workout now needs a press and hold, so it can't happen by accident.
- All music controls (search, paste a link, moods, genres, library, now playing) live in one Music panel that slides up from the bottom, opened from the header or during a workout.
- The app uses the phone's system font and no longer downloads web fonts.
- You can pinch to zoom again.
- The YouTube search service limits results per request and rejects overly long queries.

### Removed

- The "Clear all" button during a workout. Pause, the music panel and hold-to-end cover what it did.

### Fixed

- Quick Start with 3 rounds now runs 3 rounds. The rounds were being repeated again on top of themselves (3 rounds became 15 intervals).
- Pausing right after starting no longer leaves the screen kept awake.
- Pausing during the end-of-interval bell and resuming now continues to the next interval instead of restarting the whole workout.
- Starting a new timer while a bell was still playing no longer skips the first interval or leaves a hidden timer loop running.
- Tapping Pause during the final "workout over" bells no longer interrupts the finish.
- Pausing and resuming a built-in or custom plan with smart repetition no longer jumps back to the first segment.
- The countdown beep length set for built-in and custom plans is now used (it was ignored).
- Empty, negative or too-large timer settings are corrected to the allowed range instead of breaking the timer.
- Quick Start now uses a changed rest time even when Start is tapped right after changing it.
- Saved plans with a missing or zero segment duration no longer freeze or skip the timer.
- After the screen was locked, the timer now catches up across every segment that passed, not just one.
- On iPhone, the round bell, rest whistle and workout-over sounds now play, without a 5-second pause between intervals.
- On iPhone, a repeated sound can no longer get stuck and freeze the timer at 0.
- Countdown beeps recover after the phone interrupts audio, and starting the timer unlocks audio on mobile.
- On iPhone the screen can sleep again after pausing.
- Clearing a settings field no longer leaves it empty after a reload.
- Space and R can be typed in text fields again, Ctrl+R / Cmd+R reloads the page again, and holding Space no longer keeps toggling the timer.
- Changing repetitions or smart repetition for a built-in or custom plan no longer resets repetitions to 3.
- Selecting a built-in plan no longer changes the Quick Start work duration, and a Quick Start rest time of 0 is kept.
- Deleting the active custom plan switches back to Quick Start instead of still running the deleted plan.
- Reordering segments in the plan builder now saves the order shown, and edit/delete act on the right segment after a drag.
- Segment durations in the plan builder are limited to 60 minutes, and the button reads "Add" again after editing a segment.
- The install banner no longer pops up on phones that can't install the app from it (such as iPhones).
- After choosing a plan, the plan list marks the new plan as Active (the badge used to stay on the old one).
- The "Delete plan?" dialog closes when you tap outside it.
- Plan cards can be reached and chosen with the keyboard (Tab, then Enter or Space).
- Copying a built-in plan no longer lets edits to the copy change the original.
- The app no longer shows the update screen for an older version, never gets stuck in an update loop, and waits until a workout finishes before updating.
- Updating the app no longer resets your analytics opt-out.
- Video titles containing quotes can no longer break or inject markup into the library, favorites, search results or song info.
- YouTube Shorts, embed, live, YouTube Music and mobile links now load, and invalid links are rejected cleanly.
- Picking two songs quickly no longer ends up playing the earlier one.
- Pausing and resuming a workout no longer increases a song's play count.
- Video errors now show a notification instead of a blocking popup that froze the timer.
- When a video can't be embedded, the app tries at most 3 alternatives, never repeats a failed song, and no longer replaces a song you picked meanwhile.
- The favorite button no longer sometimes does nothing after the music player first loads.
- Corrupt saved favorites no longer break the favorites feature, and a full storage shows a clear message.
- Search results from an older query no longer replace newer results.
- Song durations no longer show as "NaN:NaN".
- Blocked browser storage no longer prevents the app from starting.
- YouTube search results show special characters (such as & and ') correctly.

## [1.0.54] - 2026-10-15

### Changed

- The app moved to workout-timer.esekpo.co.il. The old netlify.app address redirects there.

### Added

- Shayach accessibility button, which visitors can drag anywhere on the page.

## 2025-11-04

### Added

- Sound cues for workout plans: alerts, round bells, rest-end whistle and a final completion sound.
- Automated test suite (Playwright) for the timer, plans, music, favorites and PWA behaviour.

## 2025-10-19

### Added

- Admin dashboard with usage analytics.
- Seeking within the playing song, and a favorites ("like") system for songs.

### Fixed

- Several favorites and song-history issues.

## 2025-10-15

### Added

- Workout plans: built-in presets, a plan builder for your own plans with warm-up, work, rest and cool-down blocks, and smart repetition.

### Changed

- Styling moved to Tailwind CSS.

## 2025-10-13

### Added

- First public version: interval timer with work, rest and repetitions, YouTube music with mood and genre picks, song history, installable offline app, saved settings and automatic version updates.

