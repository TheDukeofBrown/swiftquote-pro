import { Droplets } from "lucide-react";
import TradeLanding from "@/components/landing/TradeLanding";

export default function PlumbersLanding() {
  return (
    <TradeLanding
      trade="plumber"
      Icon={Droplets}
      audience="plumbers"
      headline="Plumbing quotes, done proper."
      intro="Build a quote from your own prices, email it with a PDF, and let your customer accept online. It works on your phone, so you can do it on site."
      points={[
        "Starts with example plumbing prices. Change them to yours.",
        "PDF quotes with your business name and logo",
        "See when a quote is opened, accepted or declined",
      ]}
    />
  );
}
