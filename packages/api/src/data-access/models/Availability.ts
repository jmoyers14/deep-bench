import { model, Schema } from "mongoose";

/**
 * A player's status for one game. No row means no response. `setAt` is when
 * the status was said (a message's receipt time), which is what ordering
 * compares, not when the row was written.
 */
const availabilitySchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, required: true },
    gameId: { type: Schema.Types.ObjectId, required: true },
    playerId: { type: Schema.Types.ObjectId, required: true },
    status: { type: String, enum: ["in", "out", "maybe"], required: true },
    source: { type: String, enum: ["manual", "sms", "mcp"], required: true },
    messageId: { type: Schema.Types.ObjectId, default: null },
    setAt: { type: Date, required: true },
  },
  { timestamps: true },
);

availabilitySchema.index({ gameId: 1, playerId: 1 }, { unique: true });
availabilitySchema.index({ teamId: 1, gameId: 1 });

export const AvailabilityModel = model("Availability", availabilitySchema);
