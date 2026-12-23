/** The month over a big day number that starts every game row, on the team's clock. */
export const DateBlock = ({
  startsAt,
  timeZone,
  size = "lg",
}: {
  startsAt: string;
  timeZone: string;
  size?: "lg" | "md";
}) => {
  const dateIn = (options: Intl.DateTimeFormatOptions) =>
    new Date(startsAt).toLocaleDateString("en-US", { timeZone, ...options });

  return (
    <div className="w-[52px] flex-none text-center max-sm:w-10">
      <div className="display-title text-[13px] text-muted">
        {dateIn({ month: "short" })}
      </div>
      <div
        className={`display-title leading-none tabular-nums ${size === "lg" ? "text-[30px]" : "text-2xl"}`}
      >
        {dateIn({ day: "numeric" })}
      </div>
    </div>
  );
};
