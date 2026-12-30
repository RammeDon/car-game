/** `Music.drive` as it stands before anybody has touched it. */
export const DRIVE = 1.25;
/** What is stored about the music before anybody has chosen anything. On its own, so that saves can be put together without loading the player. */
export const START = { volume: 0.8, drive: DRIVE, inDrive: true, on: true, style: 'mix', off: [] as string[] } as const;
