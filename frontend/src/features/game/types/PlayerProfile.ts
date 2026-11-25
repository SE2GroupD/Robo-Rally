/** What a player shows about themselves. Every field is optional and empty until they fill it in. */
export interface PlayerProfile {
  favouriteRobot: number | null;
  avatarId: number | null;
  bio: string | null;
}

export const EMPTY_PROFILE: PlayerProfile = { favouriteRobot: null, avatarId: null, bio: null };

export const MAX_BIO_LENGTH = 200;
/** The robots in the game, numbered 1 to 6 like the lobby's robot choice. */
export const ROBOT_COUNT = 6;
/** The preset avatar pictures, numbered 1 to 8. Uploading a picture is not supported. */
export const AVATAR_COUNT = 8;
