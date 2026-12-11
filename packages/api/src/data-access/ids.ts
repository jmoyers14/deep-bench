import { isValidObjectId, type Types } from "mongoose";

/** An ObjectId as the plain string the domain layer speaks. */
export const toId = (value: Types.ObjectId): string => value.toHexString();

/**
 * Lets a repository answer "not found" for a malformed id instead of letting
 * Mongoose throw a CastError, so a bad id reads the same as another team's id.
 */
export const isObjectId = (value: string): boolean => isValidObjectId(value);
