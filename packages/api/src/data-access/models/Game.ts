import { model, Schema } from "mongoose";

/** How a played game ended. Both scores are null when only the outcome is known. */
const gameResultSchema = new Schema(
  {
    outcome: { type: String, enum: ["win", "loss", "tie"], required: true },
    ourScore: { type: Number, default: null },
    theirScore: { type: Number, default: null },
    source: { type: String, enum: ["manual", "sms"], required: true },
    messageId: { type: Schema.Types.ObjectId, default: null },
  },
  { _id: false },
);

/** A scheduled game. `startsAt` is UTC; the team's time zone turns it into a wall-clock time. */
const gameSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, required: true },
    startsAt: { type: Date, required: true },
    opponent: { type: String, required: true, trim: true },
    rink: { type: String, default: "", trim: true },
    // Absent on games saved before results existed, which reads as no result.
    result: { type: gameResultSchema, default: null },
  },
  { timestamps: true },
);

gameSchema.index({ teamId: 1, startsAt: 1 }, { unique: true });

export const GameModel = model("Game", gameSchema);
