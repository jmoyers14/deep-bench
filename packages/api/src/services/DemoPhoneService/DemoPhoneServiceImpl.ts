import { randomUUID } from "node:crypto";
import { inject, injectable } from "tsyringe";
import type { AvailabilityRepository } from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type {
  Game,
  GameRepository,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type {
  Message,
  MessageRepository,
} from "../../data-access/repositories/MessageRepository/MessageRepository.ts";
import type {
  Player,
  PlayerRepository,
} from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type {
  Team,
  TeamRepository,
} from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  AVAILABILITY_REPOSITORY_TOKEN,
  GAME_REPOSITORY_TOKEN,
  MESSAGE_REPOSITORY_TOKEN,
  PLAYER_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import type { SmsWebhookClient } from "../../integrations/sms/SmsWebhookClient.ts";
import { SMS_WEBHOOK_CLIENT_TOKEN } from "../../integrations/tokens.ts";
import { GROUP_CHAT } from "../../sample/groupChat.ts";
import { ServiceError } from "../errors.ts";
import type { GameService } from "../GameService/GameService.ts";
import { scorelineFrom } from "../gameResult.ts";
import { reviewReasonFor } from "../reviewReason.ts";
import type { TeamService } from "../TeamService/TeamService.ts";
import { GAME_SERVICE_TOKEN, TEAM_SERVICE_TOKEN } from "../tokens.ts";
import { webhookSignatureFor } from "../webhookSignature.ts";
import {
  DEMO_PHONE_CONFIG_TOKEN,
  type DemoPhoneConfig,
  type DemoPhoneService,
  type DemoText,
  type ThreadMessage,
  type ThreadTag,
  UNKNOWN_SENDER,
} from "./DemoPhoneService.ts";

/** The number the team texts, shown at the top of the demo phone. */
const TEAM_LINE = "+17605550100";
/** "Texting as" a stranger: a number on no roster (docs/ux.md). */
const UNKNOWN_NUMBER = "+17605550199";
const MAX_BODY_LENGTH = 480;

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));

@injectable()
export class DemoPhoneServiceImpl implements DemoPhoneService {
  constructor(
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
    @inject(GAME_REPOSITORY_TOKEN)
    private readonly gameRepository: GameRepository,
    @inject(MESSAGE_REPOSITORY_TOKEN)
    private readonly messageRepository: MessageRepository,
    @inject(AVAILABILITY_REPOSITORY_TOKEN)
    private readonly availabilityRepository: AvailabilityRepository,
    @inject(TEAM_SERVICE_TOKEN)
    private readonly teamService: TeamService,
    @inject(GAME_SERVICE_TOKEN)
    private readonly gameService: GameService,
    @inject(SMS_WEBHOOK_CLIENT_TOKEN)
    private readonly smsWebhookClient: SmsWebhookClient,
    @inject(DEMO_PHONE_CONFIG_TOKEN)
    private readonly config: DemoPhoneConfig,
  ) {}

  async listThread(teamId: string): Promise<ThreadMessage[]> {
    const [messages, players, games] = await Promise.all([
      this.messageRepository.listForTeam(teamId),
      this.playerRepository.list(teamId),
      this.gameRepository.list(teamId),
    ]);
    const nameOf = new Map(players.map((player) => [player.id, player.name]));
    return messages.map((message) => ({
      id: message.id,
      senderName: message.playerId
        ? (nameOf.get(message.playerId) ?? null)
        : null,
      from: message.from,
      body: message.body,
      receivedAt: message.receivedAt,
      tag: this.tagFor(message, games),
    }));
  }

  async send(teamId: string, text: DemoText): Promise<void> {
    const body = text.body.trim();
    if (body === "") {
      throw new ServiceError("BAD_REQUEST", "Type a message first.");
    }
    if (body.length > MAX_BODY_LENGTH) {
      throw new ServiceError("BAD_REQUEST", "That text is too long.");
    }
    const from = await this.phoneOf(teamId, text.senderId);
    await this.deliver(teamId, from, body);
  }

  async playGroupChat(teamId: string): Promise<void> {
    await this.ensureSampleLoaded(teamId);
    for (const [index, text] of GROUP_CHAT.entries()) {
      const startedAt = Date.now();
      await this.deliver(teamId, text.from, text.body);
      if (index < GROUP_CHAT.length - 1) {
        // Start to start, so a slow classification doesn't stretch the replay.
        await pause(this.config.replayGapMs - (Date.now() - startedAt));
      }
    }
  }

  async reset(teamId: string): Promise<void> {
    await Promise.all([
      this.messageRepository.removeAllForTeam(teamId),
      this.availabilityRepository.removeAllForTeam(teamId),
      this.gameRepository.clearResultsFromTexts(teamId),
    ]);
  }

  private tagFor(message: Message, schedule: Game[]): ThreadTag {
    if (message.outcome === "review") {
      return {
        outcome: "review",
        reason: reviewReasonFor(message, schedule),
        opponent: message.opponent,
        isResolved: message.resolvedAt !== null,
      };
    }
    const { classification, outcome } = message;
    const game = schedule.find(({ id }) => id === message.gameId);
    const opponent = game?.opponent ?? null;
    if (classification?.intent === "game_result") {
      const result = scorelineFrom(classification);
      // Ignored means it repeated what was saved.
      return outcome === "applied" && result
        ? { outcome: "result_saved", result, opponent }
        : { outcome: "result_unchanged", opponent };
    }
    if (classification?.intent !== "availability") {
      return { outcome: "ignored" }; // wasn't about a game
    }
    // A clear availability text is only ignored when a newer one already stands.
    return outcome === "ignored"
      ? { outcome: "superseded" }
      : { outcome: "applied", status: classification.status, opponent };
  }

  private async phoneOf(teamId: string, senderId: string): Promise<string> {
    if (senderId === UNKNOWN_SENDER) {
      return UNKNOWN_NUMBER;
    }
    const player: Player | null = await this.playerRepository.findById(
      teamId,
      senderId,
    );
    if (!player) {
      throw new ServiceError("NOT_FOUND", "Teammate not found.");
    }
    if (!player.phone) {
      throw new ServiceError(
        "BAD_REQUEST",
        `${player.name} has no phone number to text from.`,
      );
    }
    return player.phone;
  }

  private async ensureSampleLoaded(teamId: string): Promise<void> {
    const [roster, schedule] = await Promise.all([
      this.teamService.fetchRoster(teamId),
      this.gameService.list(teamId),
    ]);
    if (!roster.isSampleLoaded || !schedule.isSampleLoaded) {
      throw new ServiceError(
        "BAD_REQUEST",
        "The group chat replay needs the sample team and schedule.",
      );
    }
  }

  /** Signs a Twilio-shaped body with the team's secret and hands it to the webhook. */
  private async deliver(teamId: string, from: string, body: string) {
    const team = await this.fetchTeam(teamId);
    const rawBody = JSON.stringify({
      From: from,
      To: TEAM_LINE,
      Body: body,
      MessageSid: `SMdemo${randomUUID().replaceAll("-", "")}`,
    });
    await this.smsWebhookClient.deliver(teamId, {
      rawBody,
      signature: webhookSignatureFor(team.webhookSecret, rawBody),
    });
  }

  private async fetchTeam(teamId: string): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }
}
