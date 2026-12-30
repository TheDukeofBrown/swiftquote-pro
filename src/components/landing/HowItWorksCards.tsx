import { ListChecks, FileEdit, Send } from "lucide-react";

const steps = [
  {
    icon: ListChecks,
    title: "Save your prices",
    description: "Pick your trade and start from a list of example prices. Change them to yours.",
  },
  {
    icon: FileEdit,
    title: "Build the quote",
    description: "Add items from your price list, set quantities and choose the payment terms.",
  },
  {
    icon: Send,
    title: "Send it",
    description: "Your customer gets an email with a PDF and a link to accept or decline.",
  },
];

export default function HowItWorksCards() {
  return (
    <section className="py-16">
      <div className="container">
        <h2 className="headline text-2xl md:text-3xl text-center mb-12">How it works</h2>
        <ol className="grid md:grid-cols-3 gap-6 max-w-4xl mx-auto">
          {steps.map((step, index) => (
            <li key={step.title} className="bg-card border border-border rounded-lg p-6">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-8 h-8 rounded-md bg-primary text-primary-foreground font-bold flex items-center justify-center">
                  {index + 1}
                </span>
                <step.icon className="w-5 h-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <h3 className="font-semibold text-lg mb-2">{step.title}</h3>
              <p className="text-sm text-muted-foreground">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
