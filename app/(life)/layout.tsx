import { LifeShell } from "@/components/life-shell";

export default function LifeLayout({ children }: LayoutProps<"/">) {
  return <LifeShell>{children}</LifeShell>;
}