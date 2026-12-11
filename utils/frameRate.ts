/**
 * The shortest time between two frames drawn by an animated scene of the site (the Labyrinth, the
 * Altar's seal, the Temple's orbits): 60 to 75 frames a second on any screen. The browser asks for a
 * frame at the screen's own rate, and on a 144 or 240 Hz screen, common among players, the scenes
 * drew two to four times as much for nothing anyone sees (measured December 10, 2026).
 */
export const FRAME_MS = 13

/** Whether a loop that last drew at `last` may draw at `now`. */
export const frameDue = (now: number, last: number) => !last || now - last >= FRAME_MS
