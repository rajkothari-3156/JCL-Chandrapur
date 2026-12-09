#!/bin/bash
# NOTE: public/audio/intro now holds the ElevenLabs take (scripts/voice-source/elevenlabs-take.mp3, cut at the pauses).
# Running this script overwrites it with the macOS voice.
# Renders the auction-intro announcer lines with macOS `say` into public/audio/intro/*.m4a.
# The bass/reverb treatment is applied live in the browser (lib/auctionIntro.ts), so these
# files should stay dry. To try a better voice, install one in System Settings →
# Accessibility → Spoken Content → System Voice → Manage Voices, then run e.g. (Indian English: Aman, Rishi):
#   VOICE="Rishi" ./scripts/generate-intro-voice.sh
set -euo pipefail
VOICE="${VOICE:-Aman}"
RATE="${RATE:-195}"
OUT="$(cd "$(dirname "$0")/.." && pwd)/public/audio/intro"
TMP="$(mktemp -d)"
mkdir -p "$OUT"

line() { # id, text
  say -v "$VOICE" -r "$RATE" -o "$TMP/$1.aiff" "$2"
  afconvert -f m4af -d aac "$TMP/$1.aiff" "$OUT/$1.m4a"
  echo "$1: $(afinfo "$OUT/$1.m4a" | awk '/estimated duration/ {print $3}')s — $2"
}

# Written for energy: exclamations, no trailing pauses. "Chandrapur" is spelled phonetically
# so the voice says Chun-dra-poor (not "Chandra-purr").
line 01-ladies   "Gentlemen!"
line 02-welcome  "Welcome, to the Jain Cricket League, Chun-dra-poor!"
line 03-season   "Season, twenty twenty-six!"
line 04-teams    "The teams are ready! The wallets are loaded!"
line 05-legends  "Tonight, legends will be bought!"
line 06-let      "Let the auction"
line 07-begin    "BEGIN!"
rm -rf "$TMP"
