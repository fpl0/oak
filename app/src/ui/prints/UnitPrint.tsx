import first from "./first.webp";
import firstTurn from "./first-turn.webp";
import second from "./second.webp";
import third from "./third.webp";

const advanced = ["J1", "J2", "J3", "J4", "J5", "R1", "R2", "R3", "A1", "A2"];

// One small print per musical unit. Trim the edge of each tile to keep adjoining inks out.
export function UnitPrint({ unit, className }: { unit: string; className?: string }) {
  if (unit === "U00") {
    return (
      <span aria-hidden className={className}>
        <img src={firstTurn} alt="" width={960} height={640} className="block h-auto w-full" />
      </span>
    );
  }
  const number = /^U(0[1-9]|1[0-7])$/.test(unit)
    ? Number(unit.slice(1))
    : advanced.includes(unit)
      ? 18 + advanced.indexOf(unit)
      : 0;
  if (!number) return null;
  const i = (number - 1) % 9;
  const sheet = number <= 9 ? first : number <= 18 ? second : third;
  return (
    <span aria-hidden className={className}>
      <span className="relative block aspect-[1.5] w-full overflow-hidden">
        <span
          className="absolute -inset-[2%] bg-no-repeat"
          style={{
            backgroundImage: `url("${sheet}")`,
            backgroundSize: "300% 300%",
            backgroundPosition: `${(i % 3) * 50}% ${Math.floor(i / 3) * 50}%`,
          }}
        />
      </span>
    </span>
  );
}
