import { guardPage } from "@/lib/access";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await guardPage("showroom.purchases.view");
  return children;
}
