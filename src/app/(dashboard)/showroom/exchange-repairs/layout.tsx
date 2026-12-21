import { guardPage } from "@/lib/access";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await guardPage("showroom.exchange_repairs.view");
  return children;
}
