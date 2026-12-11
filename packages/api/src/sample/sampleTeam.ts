import type { PlayerRecord } from "../data-access/repositories/PlayerRepository/PlayerRepository.ts";

/** The sample team from docs/sample-data.md. */
export const SAMPLE_TEAM_NAME = "District 5";

export const SAMPLE_PLAYERS: PlayerRecord[] = [
  {
    name: "Greg Goldberg",
    nicknames: ["Goldie"],
    position: "G",
    phone: "+17605550101",
  },
  {
    name: "Fulton Reed",
    nicknames: ["Fult"],
    position: "D",
    phone: "+17605550102",
  },
  {
    name: "Dean Portman",
    nicknames: ["Port"],
    position: "D",
    phone: "+17605550103",
  },
  {
    name: "Russ Tyler",
    nicknames: ["Knucklepuck"],
    position: "D",
    phone: "+17605550104",
  },
  {
    name: "Connie Moreau",
    nicknames: [],
    position: "D",
    phone: "+17605550105",
  },
  {
    name: "Charlie Conway",
    nicknames: [],
    position: "F",
    phone: "+17605550106",
  },
  {
    name: "Adam Banks",
    nicknames: ["Banksie", "Cake-Eater"],
    position: "F",
    phone: "+17605550107",
  },
  {
    name: "Lester Averman",
    nicknames: ["Avs"],
    position: "F",
    phone: "+17605550108",
  },
  { name: "Guy Germaine", nicknames: [], position: "F", phone: "+17605550109" },
  { name: "Jesse Hall", nicknames: [], position: "F", phone: "+17605550110" },
  { name: "Luis Mendoza", nicknames: [], position: "F", phone: "+17605550111" },
  {
    name: "Ken Wu",
    nicknames: ["Kenny"],
    position: "F",
    phone: "+17605550112",
  },
];

/**
 * The sample players not on the roster yet. A sample player is "already there"
 * when someone on the roster texts from their number: the phone is what
 * identifies a player.
 */
export const missingSamplePlayers = (
  roster: { phone: string | null }[],
): PlayerRecord[] => {
  const phones = new Set(roster.map((player) => player.phone));
  return SAMPLE_PLAYERS.filter((player) => !phones.has(player.phone));
};
