// Twitch refuses to post the same message twice in a row, so its chat clients append an invisible
// character to a repeated message (U+E0000, often after a space). Some clients and extensions add
// zero-width characters too. A player who types !boosters twice must be read as typing !boosters,
// not "!boosters <something>": every chat message goes through cleanChatMessage before parsing.
const invisible = /[\u{E0000}-\u{E007F}͏ᅟᅠ᠎​-‏⁠-⁤ㅤ﻿ﾠ]/gu

export function cleanChatMessage(message) {
  return String(message ?? '').replace(invisible, '').trim()
}
