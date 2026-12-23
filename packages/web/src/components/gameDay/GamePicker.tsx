/** A game a review item can go to, labeled for the picker. */
export interface GameOption {
  id: string;
  label: string;
}

export const GamePicker = ({
  senderName,
  gameOptions,
  gameId,
  onPick,
}: {
  senderName: string | null;
  gameOptions: GameOption[];
  gameId: string;
  onPick: (gameId: string) => void;
}) => (
  <select
    aria-label={`Game for ${senderName ?? "this text"}`}
    className="h-9 max-w-[220px] rounded-lg border border-gray-300 bg-card px-2 text-sm text-heading tabular-nums focus-ring max-sm:h-11 max-sm:max-w-full max-sm:basis-full max-sm:text-base"
    value={gameId}
    onChange={(event) => onPick(event.target.value)}
  >
    {gameOptions.map((option) => (
      <option key={option.id} value={option.id}>
        {option.label}
      </option>
    ))}
  </select>
);
