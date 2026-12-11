import { model, Schema } from "mongoose";

/** One team per captain: `ownerUserId` is the Clerk user who created it. */
const teamSchema = new Schema(
  {
    ownerUserId: { type: String, required: true, unique: true },
    // Empty until the captain names the team or loads the sample.
    name: { type: String, default: "", trim: true },
    timeZone: { type: String, required: true },
    webhookSecret: { type: String, required: true },
  },
  { timestamps: true },
);

export const TeamModel = model("Team", teamSchema);
