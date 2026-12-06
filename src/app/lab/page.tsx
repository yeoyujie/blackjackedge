import { Suspense } from "react";
import { ScenarioLab } from "@/components/scenario-lab";

export const metadata = { title: "Scenario Lab · Blackjack Edge" };

export default function Page() {
  return (
    <Suspense>
      <ScenarioLab />
    </Suspense>
  );
}
