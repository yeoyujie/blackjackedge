import type { Rules } from "@/engine/rules";

/** The rules printed on the felt, the way a real table shows them. Updates live with the settings. */
export function FeltPrint({ rules }: { rules: Rules }) {
  const pays = rules.blackjackPayout === 1.5 ? "BLACKJACK PAYS 3 TO 2" : rules.blackjackPayout === 1.2 ? "BLACKJACK PAYS 6 TO 5" : "BLACKJACK PAYS EVEN MONEY";
  const dealer = rules.dealerHitsSoft17 ? "Dealer must hit soft 17" : "Dealer must stand on all 17s";
  const ins = rules.insurance ? "Insurance pays 2 to 1" : "No insurance";
  return (
    <div className="pointer-events-none select-none" aria-label={`${pays}. ${dealer}. ${ins}.`}>
      <svg viewBox="0 0 600 150" className="w-full max-w-[640px] mx-auto block" aria-hidden>
        <defs>
          <path id="arc-outer" d="M 50 24 Q 300 140 550 24" />
          <path id="arc-inner" d="M 110 68 Q 300 160 490 68" />
        </defs>
        <path d="M 20 78 Q 300 205 580 78" fill="none" stroke="var(--color-chalk)" strokeOpacity="0.28" strokeWidth="1.2" />
        <text className="felt-print" fontSize="24" fill="currentColor" textAnchor="middle">
          <textPath href="#arc-outer" startOffset="50%">
            {pays}
          </textPath>
        </text>
        <text className="felt-print" fontSize="14" fontStyle="italic" fill="currentColor" textAnchor="middle">
          <textPath href="#arc-inner" startOffset="50%">
            {dealer}. {ins}.
          </textPath>
        </text>
      </svg>
    </div>
  );
}
