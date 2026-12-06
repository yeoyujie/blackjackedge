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
        <path className="felt-arc" d="M 20 78 Q 300 205 580 78" fill="none" strokeWidth="1.2" />
        {/* Only drawn in the Orbit theme, where the line becomes an orbit. */}
        <circle className="felt-planet" cx="479" cy="115.5" r="5" />
        <text className="felt-print" fontSize="24" fill="currentColor" textAnchor="middle">
          <textPath href="#arc-outer" startOffset="50%">
            {pays}
          </textPath>
        </text>
        <text className="felt-print display-italic" fontSize="14" fill="currentColor" textAnchor="middle">
          <textPath href="#arc-inner" startOffset="50%">
            {dealer}. {ins}.
          </textPath>
        </text>
      </svg>
    </div>
  );
}
