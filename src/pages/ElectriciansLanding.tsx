import { Zap } from "lucide-react";
import TradeLanding from "@/components/landing/TradeLanding";

export default function ElectriciansLanding() {
  return (
    <TradeLanding
      trade="electrician"
      Icon={Zap}
      audience="electricians"
      headline="Electrical quotes, done proper."
      intro="Build a quote from your own prices, email it with a PDF, and let your customer accept online. It works on your phone, so you can do it on site."
      points={[
        "Starts with example electrical prices. Change them to yours.",
        "PDF quotes with your business name and logo",
        "See when a quote is opened, accepted or declined",
      ]}
    />
  );
}
