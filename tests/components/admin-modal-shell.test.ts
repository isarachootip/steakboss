import { describe, expect, it, vi } from "vitest";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { AdminModalShell } from "@/components/admin/AdminModalShell";

type ElementWithRecordProps = ReactElement<Record<string, unknown>>;

function findElement(
  node: ReactNode,
  predicate: (el: ElementWithRecordProps) => boolean
): ElementWithRecordProps | null {
  if (!isValidElement<Record<string, unknown>>(node)) {
    return null;
  }
  if (predicate(node)) {
    return node;
  }
  const children = node.props.children;
  if (Array.isArray(children)) {
    for (const child of children) {
      const found = findElement(child as ReactNode, predicate);
      if (found) return found;
    }
    return null;
  }
  return findElement(children as ReactNode, predicate);
}

describe("AdminModalShell", () => {
  it("renders a dialog overlay without a backdrop onClick handler", () => {
    const onClose = vi.fn();
    const tree = AdminModalShell({
      title: "แก้ไขบัญชีพนักงาน & สิทธิ์",
      onClose,
      children: "form-body",
    });

    expect(isValidElement<Record<string, unknown>>(tree)).toBe(true);
    if (!isValidElement<Record<string, unknown>>(tree)) return;

    expect(tree.props.role).toBe("dialog");
    expect(tree.props["aria-modal"]).toBe("true");
    expect(tree.props["aria-label"]).toBe("แก้ไขบัญชีพนักงาน & สิทธิ์");
    expect(tree.props.onClick).toBeUndefined();
  });

  it("closes via the X button when disableClose is false", () => {
    const onClose = vi.fn();
    const tree = AdminModalShell({
      title: "แก้ไขบัญชีพนักงาน & สิทธิ์",
      onClose,
      disableClose: false,
      children: "form-body",
    });

    const closeBtn = findElement(
      tree,
      (el) => el.type === "button" && el.props["aria-label"] === "ปิดหน้าต่าง"
    );
    expect(closeBtn).not.toBeNull();
    expect(closeBtn?.props.disabled).toBe(false);
    expect(typeof closeBtn?.props.onClick).toBe("function");

    const handleClick = closeBtn?.props.onClick as (() => void) | undefined;
    handleClick?.();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("disables and locks the X button while saving (disableClose=true)", () => {
    const onClose = vi.fn();
    const tree = AdminModalShell({
      title: "แก้ไขสไลด์ Hero",
      onClose,
      disableClose: true,
      panelClassName: "max-w-2xl space-y-5",
      children: "form-body",
    });

    const closeBtn = findElement(
      tree,
      (el) => el.type === "button" && el.props["aria-label"] === "ปิดหน้าต่าง"
    );
    expect(closeBtn).not.toBeNull();
    expect(closeBtn?.props.disabled).toBe(true);
    expect(closeBtn?.props.onClick).toBeUndefined();

    const panel = findElement(
      tree,
      (el) =>
        el.type === "div" &&
        typeof el.props.className === "string" &&
        el.props.className.includes("max-w-2xl space-y-5")
    );
    expect(panel).not.toBeNull();
    expect(panel?.props.onClick).toBeUndefined();
  });
});
