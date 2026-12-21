import { guardPage } from "@/lib/access";

export default async function RatesLayout({ children }: { children: React.ReactNode }) {
  await guardPage("rates.board.view");
  return children;
}
