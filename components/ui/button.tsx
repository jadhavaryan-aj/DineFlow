import { Slot } from "radix-ui";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
const styles = cva("btn", {
  variants: {
    variant: { default: "primary", outline: "outlineBtn", ghost: "ghost" },
  },
  defaultVariants: { variant: "default" },
});
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "ghost";
}) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={styles({ variant, className })} {...props} />;
}
