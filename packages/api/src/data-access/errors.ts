const MONGO_DUPLICATE_KEY = 11000;

/**
 * A write hit a unique index. Repositories raise it so services can answer
 * CONFLICT from the index itself, which also holds under concurrent writes,
 * without knowing Mongo's error codes.
 */
export class DuplicateKeyError extends Error {
  constructor() {
    super("Duplicate key");
    this.name = "DuplicateKeyError";
  }
}

export const rethrowDuplicateKey = (error: unknown): never => {
  if ((error as { code?: unknown })?.code === MONGO_DUPLICATE_KEY) {
    throw new DuplicateKeyError();
  }
  throw error;
};
