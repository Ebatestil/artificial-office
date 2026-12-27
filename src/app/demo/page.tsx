import type { Metadata } from "next";
import DemoOffice from "@/components/demo/DemoOffice";

export const metadata: Metadata = {
  title: "Try Artificial Office | Flower shop demo",
  description: "Meet Rudeus and watch a virtual team plan, build, and review a flower shop page. Interactive scripted demo with no AI calls or tokens.",
};

export default function DemoPage() {
  return <DemoOffice />;
}
