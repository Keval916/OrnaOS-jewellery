import { guardPage } from "@/lib/access";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await guardPage("workshop.job_cards.view");
  return children;
}
