import type { Metadata } from "next";
import { AnimationLabView } from "@/prototypes/animation-lab/AnimationLabView";

export const metadata: Metadata = {
  title: "Animation Lab — Football Krillion",
};

export default function AnimationLabPage() {
  return <AnimationLabView />;
}
