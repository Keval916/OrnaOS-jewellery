import { guardPage } from "@/lib/access";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await guardPage("sales.invoices.view", "sales.returns.view");
  return children;
}
