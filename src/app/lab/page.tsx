import { Suspense } from "react";
import { ScenarioLab } from "@/components/scenario-lab";

export const metadata = { title: "Scenario Lab · Hole Card" };

export default function Page() {
  return (
    <Suspense>
      <ScenarioLab />
    </Suspense>
  );
}
