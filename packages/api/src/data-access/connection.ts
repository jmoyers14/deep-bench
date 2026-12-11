import mongoose from "mongoose";

/**
 * Opens the single shared Mongoose connection for the process. The server entry
 * is the only caller; everything else reaches the database through a repository.
 */
export const connectDatabase = async (uri: string): Promise<void> => {
  await mongoose.connect(uri);
};

export const disconnectDatabase = async (): Promise<void> => {
  await mongoose.disconnect();
};
