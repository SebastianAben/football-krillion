import type { Metadata } from "next";
import { AnimationLabView } from "@/prototypes/animation-lab/AnimationLabView";
import { ProductionClipInspector } from "@/prototypes/animation-lab/ProductionClipInspector";

export const metadata: Metadata = {
  title: "Animation Lab — Football Krillion",
};

export default function AnimationLabPage() {
  return (
    <div className="h-dvh overflow-y-auto overscroll-contain">
      <AnimationLabView />
      <div className="px-[max(0.75rem,env(safe-area-inset-left))] pb-6">
        <ProductionClipInspector />
      </div>
    </div>
  );
}
